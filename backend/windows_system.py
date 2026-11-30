import base64
import ctypes
import json
import os
import socket
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Any, Dict

from cryptography.fernet import Fernet

BASE_DIR = Path(__file__).resolve().parent.parent
VAULT_KEY_PATH = Path(__file__).resolve().parent / ".copernic.key"
VAULT_DATA_PATH = Path(__file__).resolve().parent / ".copernic.vault"


def _get_or_create_fernet() -> Fernet:
    if VAULT_KEY_PATH.exists():
        key = VAULT_KEY_PATH.read_bytes().strip()
    else:
        key = Fernet.generate_key()
        VAULT_KEY_PATH.write_bytes(key)
    return Fernet(key)


def save_encrypted_keys(keys: Dict[str, str]) -> None:
    fernet = _get_or_create_fernet()
    existing = load_encrypted_keys()
    for k, v in keys.items():
        if v is not None:
            existing[k] = v
            os.environ[k] = v
    payload = json.dumps(existing).encode("utf-8")
    VAULT_DATA_PATH.write_bytes(fernet.encrypt(payload))


def load_encrypted_keys() -> Dict[str, str]:
    if not VAULT_DATA_PATH.exists():
        return {}
    try:
        fernet = _get_or_create_fernet()
        raw = fernet.decrypt(VAULT_DATA_PATH.read_bytes())
        data = json.loads(raw.decode("utf-8"))
        for k, v in data.items():
            if v and not os.environ.get(k):
                os.environ[k] = v
        return data
    except Exception:
        return {}


def is_admin() -> bool:
    if sys.platform != "win32":
        return os.geteuid() == 0 if hasattr(os, "geteuid") else False
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def request_uac_elevation() -> Dict[str, Any]:
    if sys.platform != "win32":
        return {"elevated": is_admin(), "platform": sys.platform, "message": "Non-Windows host"}
    if is_admin():
        return {"elevated": True, "message": "Deja execute en mode Administrateur"}
    try:
        params = " ".join([f'"{arg}"' for arg in sys.argv])
        ctypes.windll.shell32.ShellExecuteW(None, "runas", sys.executable, params, None, 1)
        return {"elevated": False, "relaunched": True, "message": "Demande UAC envoyee"}
    except Exception as exc:
        return {"elevated": False, "error": str(exc)}


def get_windows_startup_enabled(app_name: str = "CopernicAI") -> bool:
    if sys.platform != "win32":
        return False
    try:
        import winreg

        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Run",
            0,
            winreg.KEY_READ,
        ) as key:
            winreg.QueryValueEx(key, app_name)
            return True
    except FileNotFoundError:
        return False
    except Exception:
        return False


def set_windows_startup(enabled: bool, target_cmd: str | None = None, app_name: str = "CopernicAI") -> Dict[str, Any]:
    if sys.platform != "win32":
        return {"supported": False, "enabled": enabled, "message": "Registre Windows uniquement disponible sous Windows"}
    try:
        import winreg

        reg_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, reg_path, 0, winreg.KEY_SET_VALUE) as key:
            if enabled:
                cmd = target_cmd or f'"{BASE_DIR / "start-copernic.bat"}"'
                winreg.SetValueEx(key, app_name, 0, winreg.REG_SZ, cmd)
            else:
                try:
                    winreg.DeleteValue(key, app_name)
                except FileNotFoundError:
                    pass
        return {"supported": True, "enabled": enabled}
    except Exception as exc:
        return {"supported": True, "enabled": False, "error": str(exc)}


def configure_firewall_ports(ports: list[int] | None = None) -> Dict[str, Any]:
    ports = ports or [8765, 8766, 8767]
    if sys.platform != "win32":
        return {"configured": False, "platform": sys.platform, "ports": ports}
    results = []
    for port in ports:
        rule_name = f"CopernicAI_Port_{port}"
        cmd = [
            "netsh",
            "advfirewall",
            "firewall",
            "add",
            "rule",
            f"name={rule_name}",
            "dir=in",
            "action=allow",
            "protocol=TCP",
            f"localport={port}",
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
            results.append({"port": port, "ok": proc.returncode == 0, "out": proc.stdout.strip() or proc.stderr.strip()})
        except Exception as exc:
            results.append({"port": port, "ok": False, "out": str(exc)})
    return {"configured": all(r["ok"] for r in results), "results": results}


def get_local_ip() -> str:
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
        sock.close()
        return ip
    except Exception:
        return "127.0.0.1"


def get_bluetooth_mac() -> str:
    node = uuid.getnode()
    mac = ":".join(f"{(node >> ele) & 0xFF:02X}" for ele in range(40, -1, -8))
    if sys.platform == "win32":
        try:
            ps = (
                "Get-NetAdapter -IncludeHidden | Where-Object { $_.InterfaceDescription -match 'Bluetooth' } "
                "| Select-Object -First 1 -ExpandProperty MacAddress"
            )
            proc = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, timeout=3)
            out = proc.stdout.strip().replace("-", ":")
            if out and len(out) >= 17:
                return out
        except Exception:
            pass
    return mac


def check_system_permissions() -> Dict[str, Any]:
    mic_ok = False
    cam_ok = False
    bt_ok = False
    try:
        import sounddevice as sd
        devices = sd.query_devices()
        mic_ok = any(d.get("max_input_channels", 0) > 0 for d in devices)
    except Exception:
        mic_ok = False

    try:
        import cv2
        cap = cv2.VideoCapture(0)
        cam_ok = cap.isOpened()
        cap.release()
    except Exception:
        cam_ok = False

    try:
        bt_ok = hasattr(socket, "AF_BLUETOOTH")
    except Exception:
        bt_ok = False

    return {
        "uac_admin": is_admin(),
        "microphone": mic_ok,
        "camera": cam_ok,
        "screen_capture": True,
        "bluetooth": bt_ok,
        "filesystem": os.access(str(BASE_DIR), os.W_OK),
        "startup_enabled": get_windows_startup_enabled(),
    }
