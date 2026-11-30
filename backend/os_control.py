import base64
import io
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import mss
import psutil
from PIL import Image

CAPTURES_DIR = Path(__file__).resolve().parent / "captures"
CAPTURES_DIR.mkdir(parents=True, exist_ok=True)

DESTRUCTIVE_KEYWORDS = ("rm ", "del ", "format ", "shutdown", "restart-computer", "stop-computer", "remove-item")


class ScreenRecorder:
    def __init__(self):
        self.process: Optional[subprocess.Popen] = None
        self.output_path: Optional[Path] = None
        self.started_at: float = 0.0

    def start(self, fmt: str = "mp4", fps: int = 30) -> Dict[str, Any]:
        if self.process and self.process.poll() is None:
            return {"recording": True, "path": str(self.output_path)}
        ts = time.strftime("%Y%m%d_%H%M%S")
        ext = "mkv" if fmt == "mkv" else "mp4"
        self.output_path = CAPTURES_DIR / f"copernic_screen_{ts}.{ext}"
        ffmpeg_bin = shutil.which("ffmpeg") or "ffmpeg"
        if sys.platform == "win32":
            cmd = [
                ffmpeg_bin, "-y", "-f", "gdigrab", "-framerate", str(fps),
                "-i", "desktop", "-vcodec", "libx264", "-preset", "ultrafast",
                "-pix_fmt", "yuv420p", str(self.output_path),
            ]
        else:
            cmd = [
                ffmpeg_bin, "-y", "-f", "x11grab", "-framerate", str(fps),
                "-i", ":0.0", "-vcodec", "libx264", "-preset", "ultrafast",
                str(self.output_path),
            ]
        self.process = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.started_at = time.time()
        return {"recording": True, "path": str(self.output_path), "started_at": self.started_at}

    def stop(self) -> Dict[str, Any]:
        if not self.process or self.process.poll() is not None:
            return {"recording": False, "path": str(self.output_path) if self.output_path else None}
        try:
            if self.process.stdin:
                self.process.stdin.write(b"q\n")
                self.process.stdin.flush()
            self.process.wait(timeout=5)
        except Exception:
            self.process.terminate()
        duration = round(time.time() - self.started_at, 1)
        return {
            "recording": False,
            "path": str(self.output_path),
            "filename": self.output_path.name if self.output_path else None,
            "duration_sec": duration,
        }


screen_recorder = ScreenRecorder()


def execute_shell(command: str, shell_type: str = "powershell", confirmed: bool = False) -> Dict[str, Any]:
    lower = command.lower()
    if not confirmed and any(tok in lower for tok in DESTRUCTIVE_KEYWORDS):
        return {
            "requires_confirmation": True,
            "command": command,
            "message": "Action potentiellement destructrice detectee. Confirmez l'execution.",
        }
    if shell_type == "powershell" and sys.platform == "win32":
        args = ["powershell", "-NoProfile", "-Command", command]
    elif shell_type == "cmd" and sys.platform == "win32":
        args = ["cmd", "/c", command]
    else:
        args = ["bash", "-lc", command]
    proc = subprocess.run(args, capture_output=True, text=True, timeout=60)
    return {
        "requires_confirmation": False,
        "returncode": proc.returncode,
        "stdout": proc.stdout,
        "stderr": proc.stderr,
    }


def list_directory(path: str = ".") -> Dict[str, Any]:
    target = Path(path).expanduser().resolve()
    if not target.exists():
        return {"error": "Chemin introuvable", "path": str(target)}
    entries: List[Dict[str, Any]] = []
    for item in sorted(target.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))[:200]:
        try:
            stat = item.stat()
            entries.append({
                "name": item.name,
                "path": str(item),
                "is_dir": item.is_dir(),
                "size_bytes": 0 if item.is_dir() else stat.st_size,
                "modified": stat.st_mtime,
            })
        except Exception:
            continue
    return {"path": str(target), "entries": entries}


def list_processes(limit: int = 30) -> List[Dict[str, Any]]:
    procs = []
    for p in psutil.process_iter(["pid", "name", "cpu_percent", "memory_info"]):
        try:
            info = p.info
            procs.append({
                "pid": info["pid"],
                "name": info["name"],
                "cpu_percent": round(info.get("cpu_percent") or 0.0, 1),
                "ram_mb": round((info["memory_info"].rss if info.get("memory_info") else 0) / (1024 * 1024), 1),
            })
        except Exception:
            continue
    procs.sort(key=lambda x: x["ram_mb"], reverse=True)
    return procs[:limit]


def set_volume(level_0_to_100: int) -> Dict[str, Any]:
    level = max(0, min(100, int(level_0_to_100)))
    if sys.platform != "win32":
        return {"volume": level, "simulated": True}
    from ctypes import POINTER, cast
    from comtypes import CLSCTX_ALL
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume

    devices = AudioUtilities.GetSpeakers()
    interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
    volume = cast(interface, POINTER(IAudioEndpointVolume))
    volume.SetMasterVolumeLevelScalar(level / 100.0, None)
    return {"volume": level, "simulated": False}


def set_brightness(level_0_to_100: int) -> Dict[str, Any]:
    level = max(0, min(100, int(level_0_to_100)))
    if sys.platform != "win32":
        return {"brightness": level, "simulated": True}
    import screen_brightness_control as sbc
    sbc.set_brightness(level)
    return {"brightness": level, "simulated": False}


def power_action(action: str, confirmed: bool = False) -> Dict[str, Any]:
    if not confirmed:
        return {"requires_confirmation": True, "action": action, "message": f"Confirmer l'action systeme '{action}' ?"}
    if sys.platform != "win32":
        return {"action": action, "simulated": True}
    if action == "sleep":
        subprocess.run(["rundll32.exe", "powrprof.dll,SetSuspendState", "0,1,0"], check=False)
    elif action == "restart":
        subprocess.run(["shutdown", "/r", "/t", "5"], check=False)
    elif action == "shutdown":
        subprocess.run(["shutdown", "/s", "/t", "5"], check=False)
    return {"action": action, "executed": True}


def capture_screenshot_b64() -> Dict[str, Any]:
    with mss.mss() as sct:
        shot = sct.grab(sct.monitors[1])
        img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=82)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        out_file = CAPTURES_DIR / f"screen_{int(time.time())}.jpg"
        out_file.write_bytes(buf.getvalue())
        return {"image_base64": b64, "width": img.width, "height": img.height, "path": str(out_file)}


def capture_webcam_b64(camera_index: int = 0) -> Dict[str, Any]:
    cap = cv2.VideoCapture(camera_index)
    if not cap.isOpened():
        return {"error": "Webcam indisponible"}
    ok, frame = cap.read()
    cap.release()
    if not ok:
        return {"error": "Echec de capture webcam"}
    ok_enc, jpg = cv2.imencode(".jpg", frame)
    if not ok_enc:
        return {"error": "Echec encodage JPEG"}
    data = jpg.tobytes()
    out_file = CAPTURES_DIR / f"webcam_{int(time.time())}.jpg"
    out_file.write_bytes(data)
    return {"image_base64": base64.b64encode(data).decode("ascii"), "path": str(out_file)}


def automation_action(action: str, x: int = 0, y: int = 0, text: str = "") -> Dict[str, Any]:
    import pyautogui
    pyautogui.FAILSAFE = True
    if action == "move":
        pyautogui.moveTo(x, y, duration=0.2)
    elif action == "click":
        pyautogui.click(x, y)
    elif action == "type":
        pyautogui.write(text, interval=0.02)
    elif action == "hotkey" and text:
        pyautogui.hotkey(*text.split("+"))
    return {"ok": True, "action": action}
