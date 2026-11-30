import json
import os
import socket
import threading
from typing import Any, Callable, Dict, Optional


class BluetoothRFCOMMServer:
    def __init__(self, on_command: Callable[[Dict[str, Any]], Dict[str, Any]]):
        self.on_command = on_command
        self.channel = int(os.getenv("COPERNIC_BT_CHANNEL", "4"))
        self.running = False
        self.connected_device: Optional[str] = None
        self._client_sock: Optional[socket.socket] = None
        self._thread: Optional[threading.Thread] = None
        self._server_sock: Optional[socket.socket] = None

    def send_event(self, event: Dict[str, Any]) -> bool:
        if not self._client_sock:
            return False
        try:
            self._client_sock.sendall((json.dumps(event) + "\n").encode("utf-8"))
            return True
        except Exception:
            return False

    def start(self) -> Dict[str, Any]:
        if not hasattr(socket, "AF_BLUETOOTH"):
            return {"started": False, "reason": "AF_BLUETOOTH indisponible sur cet OS"}
        if self.running:
            return {"started": True, "channel": self.channel}
        self.running = True
        self._thread = threading.Thread(target=self._serve, daemon=True)
        self._thread.start()
        return {"started": True, "channel": self.channel}

    def _serve(self) -> None:
        try:
            sock = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
            sock.bind(("00:00:00:00:00:00", self.channel))
            sock.listen(1)
            self._server_sock = sock
            while self.running:
                client_sock, client_addr = sock.accept()
                self.connected_device = str(client_addr)
                self._client_sock = client_sock
                try:
                    buffer = b""
                    while self.running:
                        chunk = client_sock.recv(4096)
                        if not chunk:
                            break
                        buffer += chunk
                        while b"\n" in buffer:
                            line, buffer = buffer.split(b"\n", 1)
                            payload = json.loads(line.decode("utf-8"))
                            reply = self.on_command(payload)
                            client_sock.sendall((json.dumps(reply) + "\n").encode("utf-8"))
                except Exception:
                    pass
                finally:
                    self.connected_device = None
                    self._client_sock = None
                    client_sock.close()
        except Exception:
            self.running = False

    def stop(self) -> None:
        self.running = False
        if self._server_sock:
            try:
                self._server_sock.close()
            except Exception:
                pass
