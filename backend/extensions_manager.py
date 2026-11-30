import json
import time
from pathlib import Path
from typing import Any, Dict, List

DATA_DIR = Path(__file__).resolve().parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
EXT_FILE = DATA_DIR / "extensions.json"
MEM_FILE = DATA_DIR / "memory_profiles.json"

DEFAULT_EXTENSIONS: Dict[str, Any] = {
    "mcp_servers": [
        {"id": "mcp-fs", "name": "Filesystem MCP", "transport": "stdio", "endpoint": "npx -y @modelcontextprotocol/server-filesystem C:\\Users", "enabled": True},
        {"id": "mcp-github", "name": "GitHub MCP", "transport": "stdio", "endpoint": "npx -y @modelcontextprotocol/server-github", "enabled": False},
    ],
    "plugins": [
        {"id": "plug-os", "name": "Windows PowerShell & UAC", "description": "Execution de commandes systeme et gestion processus", "category": "Systeme", "enabled": True},
        {"id": "plug-vision", "name": "Webcam & Screen Recorder", "description": "Capture webcam OpenCV et enregistrement ecran MP4", "category": "Media", "enabled": True},
        {"id": "plug-bt", "name": "Bluetooth RFCOMM Failover", "description": "Appels et commandes hors Wi-Fi", "category": "Mobile", "enabled": True},
    ],
    "skills": [
        {"id": "skill-brief", "name": "Synthese vocale concise", "description": "Reponses courtes adaptees a la lecture SAPI5", "trigger": "vocal", "instructions": "Limite les reponses a 2 ou 3 phrases claires.", "enabled": True},
    ],
    "services": [
        {"id": "svc-opencode", "name": "OpenCode CLI Bridge", "endpoint": "local://opencode", "token_configured": True, "enabled": True},
        {"id": "svc-webhook", "name": "Webhook / Home Assistant", "endpoint": "http://localhost:8123/api/webhook", "token_configured": False, "enabled": False},
    ],
}


def load_extensions() -> Dict[str, Any]:
    if not EXT_FILE.exists():
        EXT_FILE.write_text(json.dumps(DEFAULT_EXTENSIONS, indent=2), encoding="utf-8")
        return DEFAULT_EXTENSIONS
    try:
        return json.loads(EXT_FILE.read_text(encoding="utf-8"))
    except Exception:
        return DEFAULT_EXTENSIONS


def save_extensions(data: Dict[str, Any]) -> Dict[str, Any]:
    EXT_FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    return data


def load_memories() -> List[Dict[str, Any]]:
    if not MEM_FILE.exists():
        return []
    try:
        return json.loads(MEM_FILE.read_text(encoding="utf-8"))
    except Exception:
        return []


def import_memory(source_name: str, raw_content: str) -> List[Dict[str, Any]]:
    memories = load_memories()
    compact = " ".join(raw_content.split())[:700]
    memories.insert(0, {
        "id": f"mem-{int(time.time())}",
        "sourceName": source_name,
        "importedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "summary": compact,
    })
    MEM_FILE.write_text(json.dumps(memories[:30], indent=2, ensure_ascii=False), encoding="utf-8")
    return memories
