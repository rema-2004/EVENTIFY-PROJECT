from copy import deepcopy
import json
from typing import Optional
import httpx

from config import ENV_DEFAULTS, PROVIDERS_FILE

CURATED_MODELS = {
    "openai": [
        "gpt-4o",
        "gpt-4o-mini",
        "gpt-4.1",
        "gpt-4.1-mini",
        "gpt-4.1-nano",
        "o3-mini",
        "o4-mini",
        "gpt-4-turbo",
        "gpt-3.5-turbo",
    ],
    "gemini": [
        "gemini-flash-lite-latest",
        "gemini-3.5-flash-lite",
        "gemini-flash-latest",
        "gemini-pro-latest",
        "gemini-3.8-flash",
        "gemini-3.7-flash",
    ],
    "ollama": [
        "qwen2.5:0.5b",
        "qwen2.5:3b",
        "qwen2.5:7b",
        "llama3.1:8b",
        "llama3.2:3b",
        "llama3.2:1b",
        "mistral:7b",
        "gemma2:9b",
        "deepseek-r1:7b",
    ],
}

DEFAULT_PROVIDERS = [
    {
        "id": "openai",
        "name": "OpenAI",
        "on": bool(ENV_DEFAULTS["openai"]),
        "key": ENV_DEFAULTS["openai"],
        "saved": bool(ENV_DEFAULTS["openai"]),
        "model": "gpt-4o",
        "models": list(CURATED_MODELS["openai"]),
        "local": False,
    },
    {
        "id": "gemini",
        "name": "Google Gemini",
        "on": bool(ENV_DEFAULTS["gemini"]),
        "key": ENV_DEFAULTS["gemini"],
        "saved": bool(ENV_DEFAULTS["gemini"]),
        "model": "gemini-flash-lite-latest",
        "models": list(CURATED_MODELS["gemini"]),
        "local": False,
    },
    {
        "id": "ollama",
        "name": "Ollama",
        "on": True,
        "url": ENV_DEFAULTS["ollama"],
        "saved": True,
        "model": "qwen2.5:0.5b",
        "models": list(CURATED_MODELS["ollama"]),
        "local": True,
    },
]


class ProviderCallError(RuntimeError):
    """Raised when an upstream LLM provider rejects or fails a request."""


def _mask_secret(secret: str) -> str:
    val = str(secret or "").strip()
    if not val:
        return ""
    if "•" in val:
        return val
    if len(val) <= 8:
        return "••••••••"
    return f"{val[:4]}••••{val[-4:]}"


class AiHubStore:
    """Stores AI HUB provider settings & discovered LLM model lists."""

    def __init__(self) -> None:
        self.state = self._load()

    def _load(self) -> dict:
        fallback = {"providers": deepcopy(DEFAULT_PROVIDERS), "activeId": "ollama"}
        if not PROVIDERS_FILE.exists():
            return fallback
        try:
            parsed = json.loads(PROVIDERS_FILE.read_text(encoding="utf-8"))
            saved_list = parsed.get("providers", [])
            merged = []
            for base in DEFAULT_PROVIDERS:
                match = next((p for p in saved_list if p.get("id") == base["id"]), None)
                item = deepcopy(base)
                if match:
                    for field in ("on", "key", "url", "saved", "model", "models"):
                        if field in match and match[field] is not None:
                            item[field] = match[field]
                    if not item.get("models"):
                        item["models"] = list(base["models"])
                merged.append(item)
            return {"providers": merged, "activeId": parsed.get("activeId") or "ollama"}
        except (json.JSONDecodeError, OSError):
            return fallback

    def _persist(self) -> None:
        PROVIDERS_FILE.write_text(json.dumps(self.state, ensure_ascii=False, indent=2), encoding="utf-8")

    def get_public_state(self) -> dict:
        public_providers = []
        for p in self.state["providers"]:
            entry = deepcopy(p)
            if not entry.get("local"):
                raw_key = str(entry.get("key") or "")
                entry["hasKey"] = bool(raw_key and "•" not in raw_key)
                entry["key"] = _mask_secret(raw_key)
            public_providers.append(entry)
        return {"providers": public_providers, "activeId": self.state["activeId"]}

    def save_state(self, providers: list[dict], active_id: Optional[str] = None) -> dict:
        updated = []
        for base in self.state["providers"]:
            incoming = next((p for p in providers if p.get("id") == base["id"]), None)
            item = deepcopy(base)
            if incoming:
                item["on"] = bool(incoming.get("on", item["on"]))
                item["model"] = str(incoming.get("model") or item["model"])
                if isinstance(incoming.get("models"), list) and incoming["models"]:
                    item["models"] = [str(m).strip() for m in incoming["models"] if str(m).strip()]
                if item.get("local"):
                    item["url"] = str(incoming.get("url") or item.get("url") or "http://localhost:11434").strip()
                    item["saved"] = bool(item["url"])
                else:
                    if incoming.get("clearKey"):
                        item["key"] = ""
                    else:
                        raw_key = str(incoming.get("key") or "").strip()
                        if raw_key and "•" not in raw_key:
                            item["key"] = raw_key
                    item["saved"] = bool(item.get("key"))
            updated.append(item)

        self.state["providers"] = updated
        if active_id:
            self.state["activeId"] = active_id
        self._persist()
        return self.get_public_state()

    def get_provider(self, provider_id: Optional[str] = None, override: Optional[dict] = None) -> Optional[dict]:
        if override and self._is_usable(override):
            return override
        if provider_id:
            match = next((p for p in self.state["providers"] if p["id"] == provider_id and p.get("on")), None)
            if match and self._is_usable(match):
                return match

        active = next(
            (p for p in self.state["providers"] if p["id"] == self.state.get("activeId") and p.get("on")),
            None,
        )
        if active and self._is_usable(active):
            return active

        for p in self.state["providers"]:
            if p.get("on") and self._is_usable(p):
                return p
        return None

    @staticmethod
    def _is_usable(provider: dict) -> bool:
        if provider.get("local"):
            return bool(str(provider.get("url") or "").strip())
        key = str(provider.get("key") or "").strip()
        return bool(key and "•" not in key)


async def fetch_provider_models(provider: dict) -> dict:
    """Query OpenAI, Google Gemini, or Ollama live to list ALL available LLM models."""
    pid = provider.get("id")
    fallback = list(CURATED_MODELS.get(pid, []))

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            if pid == "openai":
                key = str(provider.get("key") or "").strip()
                if not key or "•" in key:
                    return {"live": False, "models": fallback, "detail": "Using curated OpenAI catalog (no live key)."}
                resp = await client.get("https://api.openai.com/v1/models", headers={"Authorization": f"Bearer {key}"})
                if resp.status_code >= 400:
                    raise ProviderCallError(f"OpenAI rejected credentials ({resp.status_code}).")
                raw = [m.get("id", "") for m in resp.json().get("data", []) if m.get("id")]
                chat_ids = sorted(
                    {mid for mid in raw if mid.startswith(("gpt-", "o1", "o3", "o4", "chatgpt-")) and "audio" not in mid and "realtime" not in mid},
                    reverse=True,
                )
                return {"live": True, "models": chat_ids or fallback, "detail": f"Synced {len(chat_ids or fallback)} OpenAI models."}

            if pid == "gemini":
                key = str(provider.get("key") or "").strip()
                if not key or "•" in key:
                    return {"live": False, "models": fallback, "detail": "Using curated Gemini catalog (no live key)."}
                resp = await client.get("https://generativelanguage.googleapis.com/v1beta/models", params={"key": key})
                if resp.status_code >= 400:
                    raise ProviderCallError(f"Google Gemini rejected credentials ({resp.status_code}).")
                models = []
                for m in resp.json().get("models", []):
                    methods = m.get("supportedGenerationMethods") or []
                    name = str(m.get("name") or "").replace("models/", "")
                    low = name.lower()
                    if (
                        "generateContent" in methods
                        and "gemini" in low
                        and not any(x in low for x in ("-tts", "transcribe", "nano-banana", "omni", "robotics", "image", "computer-use"))
                    ):
                        models.append(name)
                models = sorted(set(models), reverse=True)
                return {"live": True, "models": models or fallback, "detail": f"Synced {len(models or fallback)} Gemini models."}

            if pid == "ollama":
                url = str(provider.get("url") or "http://localhost:11434").strip().rstrip("/")
                resp = await client.get(f"{url}/api/tags")
                if resp.status_code >= 400:
                    raise ProviderCallError(f"Ollama returned status {resp.status_code}.")
                installed = [m.get("name") for m in resp.json().get("models", []) if m.get("name")]
                merged = list(dict.fromkeys([*installed, *fallback]))
                return {
                    "live": True,
                    "installed": installed,
                    "models": merged,
                    "detail": f"Connected to Ollama ({len(installed)} installed locally).",
                }
    except httpx.HTTPError as exc:
        if pid == "ollama":
            raise ProviderCallError(f"Cannot reach Ollama at {provider.get('url')}. Start Ollama and check URL.") from exc
        raise ProviderCallError(f"Network error contacting {pid}: {exc}") from exc

    return {"live": False, "models": fallback, "detail": "Default catalog loaded."}


async def test_provider_connection(provider: dict) -> dict:
    result = await fetch_provider_models(provider)
    if not result.get("live"):
        raise ProviderCallError(result.get("detail") or "Credentials missing or masked.")
    return {"ok": True, **result}


def build_langchain_chat_model(provider: dict):
    """Instantiate a LangChain BaseChatModel for OpenAI, Gemini, or Ollama."""
    pid = provider.get("id")
    model = str(provider.get("model") or "").strip()

    if pid == "openai":
        from langchain_openai import ChatOpenAI

        key = str(provider.get("key") or "").strip()
        if not key or "•" in key:
            raise ProviderCallError("OpenAI API key is missing.")
        return ChatOpenAI(api_key=key, model=model or "gpt-4o", temperature=0.35, timeout=60)

    if pid == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI

        key = str(provider.get("key") or "").strip()
        if not key or "•" in key:
            raise ProviderCallError("Google Gemini API key is missing.")
        return ChatGoogleGenerativeAI(
            google_api_key=key,
            model=model or "gemini-flash-lite-latest",
            temperature=0.35,
            timeout=25,
            max_retries=1,
        )

    if pid == "ollama":
        from langchain_ollama import ChatOllama

        url = str(provider.get("url") or "http://localhost:11434").strip().rstrip("/")
        return ChatOllama(
            base_url=url,
            model=model or "qwen2.5:0.5b",
            temperature=0.3,
            num_predict=150,
            repeat_penalty=1.22,
            keep_alive="15m",
        )

    raise ProviderCallError(f"Unsupported provider '{pid}'.")
