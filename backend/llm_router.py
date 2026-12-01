import asyncio
import json
import os
import subprocess
from pathlib import Path
from typing import Any, AsyncGenerator, Dict, Optional

import httpx
from google import genai
from google.genai import types

DATA_KEYS_FILE = Path(__file__).resolve().parent / "data" / "api_keys.json"

PROVIDERS = {
    "openai": {
        "label": "OpenAI",
        "env_key": "OPENAI_API_KEY",
        "base_url": "https://api.openai.com/v1",
        "models": ["gpt-4o", "gpt-4o-mini", "o1", "o3-mini"],
    },
    "anthropic": {
        "label": "Anthropic",
        "env_key": "ANTHROPIC_API_KEY",
        "base_url": "https://api.anthropic.com/v1",
        "models": ["claude-3-7-sonnet-20250219", "claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"],
    },
    "google": {
        "label": "Google Gemini",
        "env_key": "GEMINI_API_KEY",
        "base_url": "https://generativelanguage.googleapis.com",
        "models": ["gemini-4-hydrogen", "gemini-3.1-flash-lite"],
    },
    "openrouter": {
        "label": "OpenRouter",
        "env_key": "OPENROUTER_API_KEY",
        "base_url": "https://openrouter.ai/api/v1",
        "models": ["deepseek/deepseek-chat", "anthropic/claude-3.7-sonnet", "openai/gpt-4o", "deepseek/deepseek-r1"],
    },
    "opencode": {
        "label": "OpenCode Zen / CLI",
        "env_key": "OPENCODE_API_KEY",
        "base_url": os.getenv("OPENCODE_BASE_URL", "https://opencode.ai/zen/v1"),
        "models": ["opencode/claude-3.7-sonnet", "opencode/gpt-4o", "opencode/grok-code"],
    },
}


class MultiLLMRouter:
    def __init__(self):
        self.active_provider = os.getenv("COPERNIC_ACTIVE_PROVIDER", "google")
        self.active_model = os.getenv("COPERNIC_ACTIVE_MODEL", "gemini-4-hydrogen")

    def _resolve_key(self, env_key: str) -> str:
        val = os.getenv(env_key, "").strip().strip("'\"")
        if val:
            return val
        if DATA_KEYS_FILE.exists():
            try:
                saved = json.loads(DATA_KEYS_FILE.read_text(encoding="utf-8"))
                if isinstance(saved, dict) and isinstance(saved.get(env_key), str):
                    return saved[env_key].strip().strip("'\"")
            except Exception:
                pass
        return ""

    def get_status(self) -> Dict[str, Any]:
        status = {}
        for key, cfg in PROVIDERS.items():
            val = self._resolve_key(cfg["env_key"])
            status[key] = {
                "label": cfg["label"],
                "configured": bool(val.strip()),
                "models": cfg["models"],
                "base_url": cfg["base_url"],
            }
        return {
            "active_provider": self.active_provider,
            "active_model": self.active_model,
            "providers": status,
        }

    async def test_connection(self, provider: str, api_key: Optional[str] = None, base_url: Optional[str] = None) -> Dict[str, Any]:
        cfg = PROVIDERS.get(provider)
        if not cfg:
            return {"ok": False, "error": f"Fournisseur inconnu: {provider}"}
        token = (api_key or self._resolve_key(cfg["env_key"])).strip()
        if not token:
            return {"ok": False, "error": f"Cle manquante ({cfg['env_key']})"}
        try:
            if provider == "google":
                client = genai.Client(api_key=token)
                resp = client.models.generate_content(model="gemini-4-hydrogen", contents="Ping. Reponds juste OK.")
                return {"ok": True, "reply": (resp.text or "OK").strip()[:40]}
            if provider == "anthropic":
                async with httpx.AsyncClient(timeout=15) as client:
                    r = await client.post(
                        f"{cfg['base_url']}/messages",
                        headers={"x-api-key": token, "anthropic-version": "2023-06-01", "content-type": "application/json"},
                        json={"model": "claude-3-5-haiku-20241022", "max_tokens": 12, "messages": [{"role": "user", "content": "OK"}]},
                    )
                    return {"ok": r.status_code < 300, "status": r.status_code}
            url = (base_url or cfg["base_url"]).rstrip("/")
            async with httpx.AsyncClient(timeout=15) as client:
                r = await client.get(f"{url}/models", headers={"Authorization": f"Bearer {token}"})
                return {"ok": r.status_code < 300, "status": r.status_code}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    async def _complete_single(self, prov: str, mdl: str, token: str, prompt: str, system_prompt: str) -> Dict[str, Any]:
        cfg = PROVIDERS.get(prov, PROVIDERS["google"])
        if prov == "google":
            if token.startswith("AQ."):
                raise ValueError("Jeton AQ... non supporte pour Gemini API")
            client = genai.Client(api_key=token)
            resp = client.models.generate_content(
                model=mdl,
                contents=prompt,
                config=types.GenerateContentConfig(system_instruction=system_prompt or None),
            )
            return {"provider": prov, "model": mdl, "text": resp.text or "", "simulated": False}

        if prov == "anthropic":
            async with httpx.AsyncClient(timeout=60) as client:
                r = await client.post(
                    f"{cfg['base_url']}/messages",
                    headers={"x-api-key": token, "anthropic-version": "2023-06-01", "content-type": "application/json"},
                    json={
                        "model": mdl,
                        "max_tokens": 1024,
                        "system": system_prompt,
                        "messages": [{"role": "user", "content": prompt}],
                    },
                )
                r.raise_for_status()
                data = r.json()
                text = "".join(block.get("text", "") for block in data.get("content", []))
                return {"provider": prov, "model": mdl, "text": text, "simulated": False}

        base_url = cfg["base_url"].rstrip("/")
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        if prov == "openrouter":
            headers["HTTP-Referer"] = "https://copernic.local"
            headers["X-Title"] = "Copernic AI Desktop"
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        async with httpx.AsyncClient(timeout=60) as client:
            r = await client.post(
                f"{base_url}/chat/completions",
                headers=headers,
                json={"model": mdl, "max_tokens": 1024, "messages": messages, "temperature": 0.4},
            )
            r.raise_for_status()
            data = r.json()
            text = data["choices"][0]["message"]["content"]
            return {"provider": prov, "model": mdl, "text": text, "simulated": False}

    async def complete(
        self,
        prompt: str,
        system_prompt: str = "",
        provider: Optional[str] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        primary = provider or self.active_provider
        primary_mdl = model or self.active_model
        defaults = {
            "google": "gemini-4-hydrogen",
            "openrouter": "deepseek/deepseek-chat",
            "openai": "gpt-4o-mini",
            "anthropic": "claude-3-5-haiku-20241022",
            "opencode": "opencode/claude-3.7-sonnet",
        }
        candidates = [(primary, primary_mdl)] + [
            (p, defaults[p]) for p in ("google", "openrouter", "openai", "anthropic", "opencode") if p != primary
        ]
        for prov, mdl in candidates:
            cfg = PROVIDERS.get(prov)
            if not cfg:
                continue
            token = self._resolve_key(cfg["env_key"])
            if not token:
                continue
            try:
                res = await self._complete_single(prov, mdl, token, prompt, system_prompt)
                if res.get("text"):
                    return res
            except Exception:
                continue

        return {
            "provider": primary,
            "model": primary_mdl,
            "text": f"[Mode Local] Aucune cle API valide configuree. Commande recue: {prompt}",
            "simulated": True,
        }

    async def run_opencode_cli(self, task_prompt: str, cwd: Optional[str] = None) -> AsyncGenerator[str, None]:
        cli_bin = os.getenv("OPENCODE_CLI_PATH", "opencode")
        proc = await asyncio.create_subprocess_exec(
            cli_bin,
            "run",
            task_prompt,
            cwd=cwd or os.getcwd(),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
        )
        assert proc.stdout is not None
        while True:
            line = await proc.stdout.readline()
            if not line:
                break
            yield line.decode("utf-8", errors="replace").rstrip()
        await proc.wait()
