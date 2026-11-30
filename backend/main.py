import asyncio
import io
import json
import os
import secrets
from pathlib import Path
from typing import Any, Dict, List, Optional

import qrcode
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from pydantic import BaseModel

from agent_manager import AgentManager
from bluetooth_rfcomm import BluetoothRFCOMMServer
from extensions_manager import import_memory, load_extensions, load_memories, save_extensions
from llm_router import MultiLLMRouter
from os_control import (
    automation_action,
    capture_screenshot_b64,
    capture_webcam_b64,
    execute_shell,
    list_directory,
    list_processes,
    power_action,
    screen_recorder,
    set_brightness,
    set_volume,
)
from telemetry import collect_telemetry
from voice_engine import VoiceEngine
from webrtc_stream import WebRTCManager
from windows_system import (
    check_system_permissions,
    configure_firewall_ports,
    get_bluetooth_mac,
    get_local_ip,
    load_encrypted_keys,
    request_uac_elevation,
    save_encrypted_keys,
    set_windows_startup,
)

load_dotenv()
load_encrypted_keys()

BASE_DIR = Path(__file__).resolve().parent
APK_PATH = BASE_DIR / "dist" / "copernic-companion.apk"
PAIRING_TOKEN = secrets.token_urlsafe(24)

app = FastAPI(title="Copernic AI Backend", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

router = MultiLLMRouter()
agents = AgentManager()
webrtc = WebRTCManager()
ws_clients: List[WebSocket] = []
orb_state: Dict[str, Any] = {"state": "idle", "amplitude": 0.0, "call_active": False}


async def broadcast_event(event_type: str, payload: Any) -> None:
    msg = json.dumps({"type": event_type, "payload": payload})
    dead = []
    for ws in list(ws_clients):
        try:
            await ws.send_text(msg)
        except Exception:
            dead.append(ws)
    for ws in dead:
        if ws in ws_clients:
            ws_clients.remove(ws)


def _on_voice_amp(amp: float, state: str) -> None:
    orb_state["amplitude"] = amp
    orb_state["state"] = state


voice = VoiceEngine(on_amplitude=_on_voice_amp)


def _handle_bt_command(payload: Dict[str, Any]) -> Dict[str, Any]:
    cmd_type = payload.get("type")
    if cmd_type == "telemetry":
        return {"type": "telemetry", "payload": collect_telemetry()}
    if cmd_type == "chat":
        prompt = payload.get("prompt", "")
        agent = agents.route_prompt(prompt)
        return {"type": "ack", "agent": agent["name"], "prompt": prompt}
    return {"type": "ok"}


bt_server = BluetoothRFCOMMServer(on_command=_handle_bt_command)


class ChatRequest(BaseModel):
    prompt: str
    provider: Optional[str] = None
    model: Optional[str] = None
    locked_agent_id: Optional[str] = None
    speak: bool = True


class KeysPayload(BaseModel):
    keys: Dict[str, str]
    active_provider: Optional[str] = None
    active_model: Optional[str] = None


class ShellPayload(BaseModel):
    command: str
    shell_type: str = "powershell"
    confirmed: bool = False


class WebRTCOffer(BaseModel):
    sdp: str
    type: str
    stream_mode: str = "webcam"


class MemoryImportPayload(BaseModel):
    source_name: str
    content: str


class CallInitiatePayload(BaseModel):
    transport: str = "wifi"
    target: str = "android"


class SttPayload(BaseModel):
    base64Data: str
    mimeType: str = "audio/webm"
    lang: str = "fr-FR"


@app.on_event("startup")
async def on_startup() -> None:
    agents.start_watching()
    bt_server.start()
    asyncio.create_task(_telemetry_loop())


@app.on_event("shutdown")
async def on_shutdown() -> None:
    agents.stop_watching()
    bt_server.stop()
    await webrtc.close_all()


async def _telemetry_loop() -> None:
    while True:
        if ws_clients:
            await broadcast_event("telemetry", collect_telemetry())
            await broadcast_event("orb", orb_state)
        await asyncio.sleep(1.5)


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    ws_clients.append(ws)
    try:
        await ws.send_text(json.dumps({"type": "init", "payload": {"agents": list(agents.agents.values()), "router": router.get_status()}}))
        while True:
            raw = await ws.receive_text()
            data = json.loads(raw)
            if data.get("type") == "call_state":
                orb_state["call_active"] = bool(data.get("active"))
                orb_state["state"] = "call" if orb_state["call_active"] else "idle"
                await broadcast_event("orb", orb_state)
    except WebSocketDisconnect:
        if ws in ws_clients:
            ws_clients.remove(ws)


@app.get("/api/telemetry")
def api_telemetry():
    return collect_telemetry()


@app.get("/api/permissions")
def api_permissions():
    return check_system_permissions()


@app.post("/api/permissions/uac")
def api_uac():
    return request_uac_elevation()


@app.post("/api/permissions/firewall")
def api_firewall():
    return configure_firewall_ports([8765, 8766, 8767])


@app.post("/api/system/startup")
def api_startup(enabled: bool):
    return set_windows_startup(enabled)


@app.get("/api/providers")
def api_providers():
    return router.get_status()


@app.post("/api/providers/keys")
def api_save_keys(payload: KeysPayload):
    save_encrypted_keys(payload.keys)
    if payload.active_provider:
        router.active_provider = payload.active_provider
    if payload.active_model:
        router.active_model = payload.active_model
    return router.get_status()


@app.post("/api/providers/test")
async def api_test_provider(provider: str, api_key: Optional[str] = None, base_url: Optional[str] = None):
    return await router.test_connection(provider, api_key, base_url)


@app.post("/api/chat")
async def api_chat(req: ChatRequest):
    orb_state["state"] = "thinking"
    await broadcast_event("orb", orb_state)
    selected_agent = agents.route_prompt(req.prompt, req.locked_agent_id)
    if selected_agent.get("provider") == "opencode" and req.prompt.lower().startswith("/opencode"):
        logs = []
        async for line in router.run_opencode_cli(req.prompt.replace("/opencode", "", 1).strip()):
            logs.append(line)
            await broadcast_event("opencode_log", line)
        text = "\n".join(logs) or "Tache OpenCode CLI terminee."
        result = {"provider": "opencode-cli", "model": "opencode", "text": text}
    else:
        result = await router.complete(
            prompt=req.prompt,
            system_prompt=selected_agent.get("system_prompt", ""),
            provider=req.provider or selected_agent.get("provider"),
            model=req.model or selected_agent.get("model"),
        )
    if req.speak and result.get("text"):
        voice.speak(result["text"])
    else:
        orb_state["state"] = "idle"
        await broadcast_event("orb", orb_state)
    return {"agent": selected_agent["name"], **result}


@app.get("/api/agents")
def api_list_agents():
    return list(agents.agents.values())


@app.post("/api/agents/import")
async def api_import_agent(file: UploadFile = File(...)):
    content = (await file.read()).decode("utf-8")
    agent = agents.import_agent(file.filename or "custom.md", content)
    await broadcast_event("agents", list(agents.agents.values()))
    return agent


@app.delete("/api/agents/{agent_id}")
async def api_delete_agent(agent_id: str):
    if not agents.delete_agent(agent_id):
        raise HTTPException(status_code=404, detail="Agent introuvable")
    await broadcast_event("agents", list(agents.agents.values()))
    return {"ok": True, "agents": list(agents.agents.values())}


@app.get("/api/extensions")
def api_get_extensions():
    return load_extensions()


@app.post("/api/extensions")
def api_save_extensions(payload: Dict[str, Any]):
    return save_extensions(payload)


@app.get("/api/memory")
def api_get_memory():
    return {"memories": load_memories()}


@app.post("/api/memory/import")
def api_import_memory(payload: MemoryImportPayload):
    return {"memories": import_memory(payload.source_name, payload.content)}


@app.post("/api/call/initiate")
async def api_initiate_call(payload: CallInitiatePayload):
    orb_state["call_active"] = True
    orb_state["state"] = "call"
    event_payload = {
        "direction": "pc_to_phone",
        "transport": payload.transport,
        "target": payload.target,
    }
    await broadcast_event("call_ring", event_payload)
    bt_sent = False
    if payload.transport == "bluetooth":
        bt_sent = bt_server.send_event({"type": "call_ring", "payload": event_payload})
    await broadcast_event("orb", orb_state)
    return {"ok": True, "transport": payload.transport, "bluetooth_pushed": bt_sent}


@app.get("/api/voices")
def api_list_voices():
    return {"system_voices": voice.list_voices(), "imported_voices": voice.list_imported_voices()}


@app.post("/api/voices/import")
async def api_import_voice(file: UploadFile = File(...)):
    raw = await file.read()
    entry = voice.import_voice(file.filename or "custom_voice.wav", raw)
    return {"voice": entry, "imported_voices": voice.list_imported_voices()}


@app.delete("/api/voices/{voice_id}")
def api_delete_voice(voice_id: str):
    if not voice.delete_imported_voice(voice_id):
        raise HTTPException(status_code=404, detail="Voix introuvable")
    return {"ok": True, "imported_voices": voice.list_imported_voices()}


@app.post("/api/stt")
def api_local_stt(payload: SttPayload):
    import base64

    try:
        raw = base64.b64decode(payload.base64Data)
        text = voice.transcribe_audio_bytes(raw, lang=payload.lang)
        return {"ok": True, "text": text, "engine": "faster-whisper"}
    except Exception as exc:
        return {"ok": False, "fallback": True, "error": str(exc)}


@app.post("/api/voice/listen/start")
def api_voice_listen_start():
    loop = asyncio.get_event_loop()

    def _on_transcript(text: str, wake_hit: bool):
        asyncio.run_coroutine_threadsafe(
            broadcast_event("voice_transcript", {"text": text, "wake_hit": wake_hit}),
            loop,
        )

    return voice.start_listening(_on_transcript)


@app.post("/api/voice/listen/stop")
def api_voice_listen_stop():
    return voice.stop_listening()


@app.post("/api/os/shell")
def api_shell(payload: ShellPayload):
    return execute_shell(payload.command, payload.shell_type, payload.confirmed)


@app.get("/api/os/files")
def api_files(path: str = "."):
    return list_directory(path)


@app.get("/api/os/processes")
def api_processes():
    return list_processes()


@app.post("/api/os/volume")
def api_volume(level: int):
    return set_volume(level)


@app.post("/api/os/brightness")
def api_brightness(level: int):
    return set_brightness(level)


@app.post("/api/os/power")
def api_power(action: str, confirmed: bool = False):
    return power_action(action, confirmed)


@app.get("/api/media/screenshot")
def api_screenshot():
    return capture_screenshot_b64()


@app.get("/api/media/webcam")
def api_webcam():
    return capture_webcam_b64()


@app.post("/api/media/record/start")
def api_record_start(fmt: str = "mp4"):
    return screen_recorder.start(fmt=fmt)


@app.post("/api/media/record/stop")
def api_record_stop():
    return screen_recorder.stop()


@app.post("/api/webrtc/offer")
async def api_webrtc_offer(offer: WebRTCOffer):
    return await webrtc.handle_offer(offer.sdp, offer.type, offer.stream_mode)


@app.get("/api/pairing/info")
def api_pairing_info():
    ip = get_local_ip()
    port = int(os.getenv("COPERNIC_PORT", "8765"))
    bt_mac = get_bluetooth_mac()
    pairing_payload = {
        "app": "copernic-android",
        "ip": ip,
        "port": port,
        "ws_url": f"ws://{ip}:{port}/ws",
        "bt_mac": bt_mac,
        "bt_channel": bt_server.channel,
        "token": PAIRING_TOKEN,
        "apk_url": f"http://{ip}:{port}/mobile-download",
    }
    return pairing_payload


@app.get("/api/pairing/qr.png")
def api_pairing_qr():
    info = api_pairing_info()
    qr = qrcode.QRCode(box_size=8, border=2)
    qr.add_data(json.dumps(info))
    qr.make(fit=True)
    img = qr.make_image(fill_color="white", back_color="black")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")


@app.get("/mobile-download")
def mobile_download_page():
    info = api_pairing_info()
    apk_exists = APK_PATH.exists()
    html = f"""
    <!doctype html>
    <html lang="fr">
    <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Copernic Android Companion</title>
    <style>body{{background:#000;color:#fff;font-family:sans-serif;padding:24px;text-align:center}}
    a.btn{{display:inline-block;margin-top:16px;padding:14px 24px;background:#fff;color:#000;text-decoration:none;border-radius:8px;font-weight:700}}
    pre{{text-align:left;background:#111;padding:12px;border-radius:8px;overflow:auto;font-size:12px}}</style></head>
    <body>
      <h1>Copernic Companion Android</h1>
      <p>Hote Windows: {info['ip']}:{info['port']} | Bluetooth: {info['bt_mac']}</p>
      {'<a class="btn" href="/api/mobile/copernic-companion.apk">Telecharger copernic-companion.apk</a>' if apk_exists else '<p>APK non compile. Lancez android-app/build-apk.ps1</p>'}
      <pre>{json.dumps(info, indent=2)}</pre>
    </body></html>
    """
    return HTMLResponse(html)


@app.get("/api/mobile/copernic-companion.apk")
def download_apk():
    if not APK_PATH.exists():
        raise HTTPException(status_code=404, detail="APK non compile. Executez android-app/build-apk.ps1.")
    return FileResponse(APK_PATH, filename="copernic-companion.apk", media_type="application/vnd.android.package-archive")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=os.getenv("COPERNIC_HOST", "0.0.0.0"), port=int(os.getenv("COPERNIC_PORT", "8765")), reload=False)
