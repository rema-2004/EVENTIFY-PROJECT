import asyncio
from copy import deepcopy
import hashlib
import json
import sqlite3
import time
from typing import Optional
import httpx
import numpy as np

from config import EMBED_CACHE_DB_FILE, ENV_DEFAULTS, PROVIDERS_FILE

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

    def get_embedding_provider(self, preferred: Optional[dict] = None) -> Optional[dict]:
        """Return the best configured provider for semantic vector embeddings (Gemini -> OpenAI -> preferred)."""
        if preferred and preferred.get("id") in ("gemini", "openai") and self._is_usable(preferred):
            return preferred
        for pid in ("gemini", "openai"):
            match = next((p for p in self.state["providers"] if p["id"] == pid and self._is_usable(p)), None)
            if match:
                return match
        return preferred if (preferred and self._is_usable(preferred)) else None

    def get_failover_candidates(self, primary: Optional[dict]) -> list[dict]:
        """Return ordered backup provider/model configs when primary fails (e.g., 503 spike or quota)."""
        candidates: list[dict] = []
        seen: set[tuple[str, str]] = set()
        if primary:
            seen.add((str(primary.get("id") or ""), str(primary.get("model") or "")))

        if primary and primary.get("id") == "gemini" and self._is_usable(primary):
            for alt_model in ("gemini-flash-latest", "gemini-flash-lite-latest", "gemini-pro-latest"):
                key = ("gemini", alt_model)
                if key not in seen:
                    seen.add(key)
                    candidates.append({**primary, "model": alt_model})

        for p in self.state["providers"]:
            if not (p.get("on") and self._is_usable(p)):
                continue
            key = (str(p.get("id") or ""), str(p.get("model") or ""))
            if key not in seen:
                seen.add(key)
                candidates.append(deepcopy(p))
        return candidates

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


_LLM_CACHE: dict[tuple[str, str, str, str], object] = {}


def build_langchain_chat_model(provider: dict):
    """Instantiate (or reuse cached) LangChain BaseChatModel for OpenAI, Gemini, or Ollama."""
    pid = provider.get("id")
    model = str(provider.get("model") or "").strip()
    key = str(provider.get("key") or "").strip()
    url = str(provider.get("url") or "http://localhost:11434").strip().rstrip("/")
    key_sig = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16] if key else ""
    cache_key = (str(pid or ""), model, key_sig, url)
    cached = _LLM_CACHE.get(cache_key)
    if cached is not None:
        return cached

    if pid == "openai":
        from langchain_openai import ChatOpenAI

        if not key or "•" in key:
            raise ProviderCallError("OpenAI API key is missing.")
        inst = ChatOpenAI(api_key=key, model=model or "gpt-4o", temperature=0.35, timeout=60)
    elif pid == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI

        if not key or "•" in key:
            raise ProviderCallError("Google Gemini API key is missing.")
        inst = ChatGoogleGenerativeAI(
            google_api_key=key,
            model=model or "gemini-flash-lite-latest",
            temperature=0.35,
            timeout=30,
            max_retries=1,
            max_output_tokens=1024,
        )
    elif pid == "ollama":
        from langchain_ollama import ChatOllama

        is_tiny = any(tag in model for tag in ("0.5b", "1b", "1.5b"))
        inst = ChatOllama(
            base_url=url,
            model=model or "qwen2.5:0.5b",
            temperature=0.3,
            num_predict=180 if is_tiny else 500,
            repeat_penalty=1.22,
            keep_alive="15m",
        )
    else:
        raise ProviderCallError(f"Unsupported provider '{pid}'.")

    if len(_LLM_CACHE) >= 16:
        _LLM_CACHE.pop(next(iter(_LLM_CACHE)), None)
    _LLM_CACHE[cache_key] = inst
    return inst


EMBED_DIM = 768
_EMBED_CACHE: dict[str, list[float]] = {}
_EMBED_CACHE_MAX = 4096
_EMBED_DB_INITIALIZED = False


def _connect_embed_cache() -> sqlite3.Connection:
    conn = sqlite3.connect(str(EMBED_CACHE_DB_FILE), timeout=15.0)
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn


def _ensure_embed_cache_db() -> None:
    global _EMBED_DB_INITIALIZED
    if _EMBED_DB_INITIALIZED:
        return
    try:
        with _connect_embed_cache() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS embed_cache (
                    cache_key TEXT PRIMARY KEY,
                    vec BLOB NOT NULL,
                    updated_at INTEGER NOT NULL
                )
                """
            )
            rows = conn.execute(
                "SELECT cache_key, vec FROM embed_cache ORDER BY updated_at DESC LIMIT ?",
                (_EMBED_CACHE_MAX,),
            ).fetchall()
            for ck, blob in rows:
                if blob:
                    _EMBED_CACHE[ck] = np.frombuffer(blob, dtype=np.float32).tolist()
        _EMBED_DB_INITIALIZED = True
    except sqlite3.Error:
        _EMBED_DB_INITIALIZED = True


def _persist_embed_entries(entries: list[tuple[str, list[float]]]) -> None:
    if not entries:
        return
    _ensure_embed_cache_db()
    now_ts = int(time.time())
    try:
        with _connect_embed_cache() as conn:
            conn.executemany(
                "INSERT OR REPLACE INTO embed_cache (cache_key, vec, updated_at) VALUES (?, ?, ?)",
                [(ck, np.asarray(vec, dtype=np.float32).tobytes(), now_ts) for ck, vec in entries],
            )
            count_row = conn.execute("SELECT COUNT(*) FROM embed_cache").fetchone()
            if count_row and count_row[0] > _EMBED_CACHE_MAX:
                conn.execute(
                    """
                    DELETE FROM embed_cache
                    WHERE cache_key IN (
                        SELECT cache_key FROM embed_cache
                        ORDER BY updated_at ASC
                        LIMIT ?
                    )
                    """,
                    (count_row[0] - _EMBED_CACHE_MAX,),
                )
    except sqlite3.Error:
        pass


def embedding_signature(provider: Optional[dict]) -> Optional[str]:
    if not provider:
        return None
    pid = provider.get("id")
    if pid == "gemini":
        return f"gemini:gemini-embedding-001:{EMBED_DIM}"
    if pid == "openai":
        return f"openai:text-embedding-3-small:{EMBED_DIM}"
    return None


def _l2_normalize(vec: list[float]) -> list[float]:
    arr = np.asarray(vec, dtype=np.float32)
    norm = float(np.linalg.norm(arr))
    if norm <= 0.0:
        return []
    return (arr / norm).tolist()


def _cache_key(sig: str, task_type: str, text: str) -> str:
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:24]
    return f"{sig}:{task_type}:{digest}"


_GEMINI_EMBED_CLIENTS: dict[str, object] = {}


async def embed_texts(
    provider: Optional[dict],
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[Optional[list[float]]]:
    """Compute normalized 768-d semantic embeddings in batch with in-memory caching."""
    sig = embedding_signature(provider)
    if not sig or not texts:
        return [None] * len(texts)

    _ensure_embed_cache_db()

    pid = provider.get("id")
    key = str(provider.get("key") or "").strip()
    if not key or "•" in key:
        return [None] * len(texts)

    results: list[Optional[list[float]]] = [None] * len(texts)
    missing_indices: list[int] = []
    missing_texts: list[str] = []

    for idx, raw in enumerate(texts):
        clean = str(raw or "").strip()
        if not clean:
            continue
        ck = _cache_key(sig, task_type, clean)
        if ck in _EMBED_CACHE:
            results[idx] = _EMBED_CACHE[ck]
        else:
            missing_indices.append(idx)
            missing_texts.append(clean[:4000])

    if not missing_texts:
        return results

    try:
        vectors: list[Optional[list[float]]] = [None] * len(missing_texts)
        batches = [
            (start, missing_texts[start : start + 32])
            for start in range(0, len(missing_texts), 32)
        ]

        if pid == "gemini":
            from google import genai

            client = _GEMINI_EMBED_CLIENTS.get(key)
            if client is None:
                client = genai.Client(api_key=key, http_options={"timeout": 20000})
                _GEMINI_EMBED_CLIENTS[key] = client

            async def _run_gemini_batch(start_idx: int, batch: list[str]) -> tuple[int, list[Optional[list[float]]]]:
                resp = await client.aio.models.embed_content(
                    model="gemini-embedding-001",
                    contents=batch,
                    config={
                        "output_dimensionality": EMBED_DIM,
                        "task_type": task_type,
                    },
                )
                return start_idx, [
                    _l2_normalize(list(emb.values or [])) if getattr(emb, "values", None) else None
                    for emb in (resp.embeddings or [])
                ]

            batch_outcomes = await asyncio.gather(
                *(_run_gemini_batch(s, b) for s, b in batches),
                return_exceptions=True,
            )
            for outcome in batch_outcomes:
                if isinstance(outcome, Exception):
                    continue
                start_idx, b_vecs = outcome
                for offset, vec in enumerate(b_vecs):
                    if start_idx + offset < len(vectors):
                        vectors[start_idx + offset] = vec

        elif pid == "openai":
            from openai import AsyncOpenAI

            client = AsyncOpenAI(api_key=key, timeout=15.0)

            async def _run_openai_batch(start_idx: int, batch: list[str]) -> tuple[int, list[Optional[list[float]]]]:
                resp = await client.embeddings.create(
                    model="text-embedding-3-small",
                    input=batch,
                    dimensions=EMBED_DIM,
                )
                ordered = sorted(resp.data, key=lambda x: x.index)
                return start_idx, [_l2_normalize(list(item.embedding or [])) for item in ordered]

            batch_outcomes = await asyncio.gather(
                *(_run_openai_batch(s, b) for s, b in batches),
                return_exceptions=True,
            )
            for outcome in batch_outcomes:
                if isinstance(outcome, Exception):
                    continue
                start_idx, b_vecs = outcome
                for offset, vec in enumerate(b_vecs):
                    if start_idx + offset < len(vectors):
                        vectors[start_idx + offset] = vec

        if len(_EMBED_CACHE) >= _EMBED_CACHE_MAX:
            excess = len(_EMBED_CACHE) - (_EMBED_CACHE_MAX - len(missing_indices) - 64)
            for old_key in list(_EMBED_CACHE.keys())[: max(1, excess)]:
                _EMBED_CACHE.pop(old_key, None)

        new_persisted: list[tuple[str, list[float]]] = []
        for vec_idx, pos in enumerate(missing_indices):
            vec = vectors[vec_idx] if vec_idx < len(vectors) else None
            if vec:
                results[pos] = vec
                ck = _cache_key(sig, task_type, missing_texts[vec_idx])
                _EMBED_CACHE[ck] = vec
                new_persisted.append((ck, vec))
        _persist_embed_entries(new_persisted)
    except Exception:
        return results

    return results


def build_embed_fn(provider: Optional[dict], *, task_type: str = "RETRIEVAL_QUERY"):
    """Return an async single-text embedding callable for SimpleRagStore."""
    if not embedding_signature(provider):
        return None

    async def _embed_one(text: str) -> Optional[list[float]]:
        vecs = await embed_texts(provider, [text], task_type=task_type)
        return vecs[0] if vecs else None

    return _embed_one


def build_batch_embed_fn(provider: Optional[dict], *, task_type: str = "RETRIEVAL_DOCUMENT"):
    """Return an async batch embedding callable for indexing chunks or events."""
    if not embedding_signature(provider):
        return None

    async def _embed_many(texts: list[str]) -> list[Optional[list[float]]]:
        return await embed_texts(provider, texts, task_type=task_type)

    return _embed_many
