import json
import re
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import yaml
from watchdog.events import FileSystemEventHandler
from watchdog.observers import Observer

AGENTS_DIR = Path(__file__).resolve().parent.parent / "agents"


def parse_markdown_agent(path: Path) -> Optional[Dict[str, Any]]:
    text = path.read_text(encoding="utf-8")
    match = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", text, re.DOTALL)
    if not match:
        return None
    meta = yaml.safe_load(match.group(1)) or {}
    body = match.group(2).strip()
    return {
        "id": path.stem,
        "filename": path.name,
        "format": "md",
        "name": meta.get("name", path.stem),
        "description": meta.get("description", ""),
        "model": meta.get("model", "gemini-4-hydrogen"),
        "provider": meta.get("provider", "google"),
        "tools": meta.get("tools", []),
        "priority": int(meta.get("priority", 50)),
        "system_prompt": meta.get("system_prompt") or body,
        "raw": text,
    }


def parse_json_agent(path: Path) -> Optional[Dict[str, Any]]:
    text = path.read_text(encoding="utf-8")
    data = json.loads(text)
    return {
        "id": path.stem,
        "filename": path.name,
        "format": "json",
        "name": data.get("name", path.stem),
        "description": data.get("description", ""),
        "model": data.get("model", "gemini-4-hydrogen"),
        "provider": data.get("provider", "google"),
        "tools": data.get("tools", []),
        "priority": int(data.get("priority", 50)),
        "system_prompt": data.get("system_prompt", ""),
        "raw": text,
    }


class AgentWatcherHandler(FileSystemEventHandler):
    def __init__(self, on_reload: Callable[[], None]):
        self.on_reload = on_reload

    def on_any_event(self, event):
        if not event.is_directory and (event.src_path.endswith(".md") or event.src_path.endswith(".json")):
            self.on_reload()


class AgentManager:
    def __init__(self, agents_dir: Path = AGENTS_DIR):
        self.agents_dir = agents_dir
        self.agents_dir.mkdir(parents=True, exist_ok=True)
        self.agents: Dict[str, Dict[str, Any]] = {}
        self.observer: Optional[Observer] = None
        self.reload()

    def reload(self) -> List[Dict[str, Any]]:
        loaded: Dict[str, Dict[str, Any]] = {}
        for file_path in sorted(self.agents_dir.iterdir()):
            if file_path.suffix.lower() == ".md":
                agent = parse_markdown_agent(file_path)
                if agent:
                    loaded[agent["id"]] = agent
            elif file_path.suffix.lower() == ".json":
                try:
                    agent = parse_json_agent(file_path)
                    if agent:
                        loaded[agent["id"]] = agent
                except Exception:
                    continue
        self.agents = loaded
        return list(self.agents.values())

    def start_watching(self, on_change: Optional[Callable[[List[Dict[str, Any]]], None]] = None) -> None:
        if self.observer is not None:
            return
        handler = AgentWatcherHandler(lambda: on_change(self.reload()) if on_change else self.reload())
        self.observer = Observer()
        self.observer.schedule(handler, str(self.agents_dir), recursive=False)
        self.observer.start()

    def stop_watching(self) -> None:
        if self.observer:
            self.observer.stop()
            self.observer.join(timeout=2)
            self.observer = None

    def import_agent(self, filename: str, content: str) -> Dict[str, Any]:
        safe_name = Path(filename).name
        if not (safe_name.endswith(".md") or safe_name.endswith(".json")):
            raise ValueError("Format supporte uniquement: .md ou .json")
        dest = self.agents_dir / safe_name
        dest.write_text(content, encoding="utf-8")
        self.reload()
        return self.agents[dest.stem]

    def delete_agent(self, agent_id: str) -> bool:
        agent = self.agents.get(agent_id)
        if not agent:
            return False
        target = self.agents_dir / agent["filename"]
        if target.exists():
            target.unlink()
        self.reload()
        return True

    def route_prompt(self, prompt: str, locked_agent_id: Optional[str] = None) -> Dict[str, Any]:
        if locked_agent_id and locked_agent_id in self.agents:
            return self.agents[locked_agent_id]
        text = prompt.lower()
        scores: List[tuple[int, Dict[str, Any]]] = []
        keywords_map = {
            "opencode": ["code", "refactor", "bug", "typescript", "python", "repo", "git", "opencode", "script"],
            "system": ["powershell", "processus", "ram", "cpu", "fichier", "dossier", "pare-feu", "redemarre", "windows"],
            "vision": ["ecran", "screen", "webcam", "camera", "photo", "enregistre", "video", "capture", "regarde"],
            "media": ["volume", "son", "luminosite", "musique", "bluetooth", "audio", "micro"],
        }
        for agent in self.agents.values():
            score = agent.get("priority", 50) // 10
            haystack = f"{agent['name']} {agent['description']} {' '.join(agent.get('tools', []))}".lower()
            for word in re.findall(r"\w{4,}", text):
                if word in haystack:
                    score += 15
            for bucket, kws in keywords_map.items():
                if bucket in agent["id"].lower() and any(k in text for k in kws):
                    score += 35
            scores.append((score, agent))
        scores.sort(key=lambda item: item[0], reverse=True)
        return scores[0][1] if scores else {"id": "default", "name": "Copernic Core", "provider": "google", "model": "gemini-4-hydrogen", "system_prompt": ""}
