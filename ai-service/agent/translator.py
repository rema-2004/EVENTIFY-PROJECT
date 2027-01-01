import asyncio
from contextlib import closing
import hashlib
import json
import logging
import re
import sqlite3
from pathlib import Path
from typing import Optional

from config import DATA_DIR
from providers.hub import build_langchain_chat_model

_logger = logging.getLogger("eventify.translator")

_CACHE_DB = Path(DATA_DIR) / "translate_cache.sqlite"
_ARABIC_RE = re.compile(r"[\u0600-\u06FF]")
_LATIN_WORD_RE = re.compile(r"[A-Za-z]{2,}")
_URL_ONLY_RE = re.compile(r"^(https?://\S+|\S+@\S+\.\S+|[\d\s\-+.,:/()%]+)$")

# Common brand acronyms that should remain untranslated when alone.
_UNTRANSLATED_ACRONYMS = {
    "EVENTIFY", "IEEE", "GDSC", "ACM", "STEM", "AI", "ML", "UI", "UX", "UI/UX",
    "API", "SQL", "HTML", "CSS", "PHP", "IT", "HR", "CV", "QA", "CTF", "IOT",
}

# Instant deterministic translations for recurring seed/location strings (zero latency).
_STATIC_AR_TO_EN: dict[str, str] = {
    "عمّان، الأردن": "Amman, Jordan",
    "عمان، الأردن": "Amman, Jordan",
    "عمّان": "Amman",
    "عمان": "Amman",
    "إربد، الأردن": "Irbid, Jordan",
    "اربد، الأردن": "Irbid, Jordan",
    "إربد": "Irbid",
    "العقبة، الأردن": "Aqaba, Jordan",
    "العقبة": "Aqaba",
    "الزرقاء، الأردن": "Zarqa, Jordan",
    "الزرقاء": "Zarqa",
    "معان، الأردن": "Ma'an, Jordan",
    "معان": "Ma'an",
    "البلقاء، الأردن": "Balqa, Jordan",
    "مادبا، الأردن": "Madaba, Jordan",
    "الكرك، الأردن": "Karak, Jordan",
    "أونلاين": "Online",
    "اونلاين": "Online",
    "عن بُعد": "Online",
    "عن بعد": "Online",
    "حضوري": "In-Person",
    "هجين": "Hybrid",
    "جامعة EVENTIFY النموذجية": "EVENTIFY Model University",
    "جمعية إنجاز": "INJAZ Association",
    "شركة أمنية": "Umniah Company",
    "زين الأردن": "Zain Jordan",
    "مؤسسة ولي العهد": "Crown Prince Foundation",
}

_STATIC_EN_TO_AR: dict[str, str] = {
    "Online": "أونلاين",
    "online": "أونلاين",
    "Remote": "عن بُعد",
    "remote": "عن بُعد",
    "Hybrid": "هجين",
    "In-Person": "حضوري",
    "Amman, Jordan": "عمّان، الأردن",
    "Amman": "عمّان",
    "Irbid, Jordan": "إربد، الأردن",
    "Aqaba, Jordan": "العقبة، الأردن",
    "Zarqa, Jordan": "الزرقاء، الأردن",
}


def needs_translation(text: str, target_lang: str) -> bool:
    clean = str(text or "").strip()
    if not clean or len(clean) < 2 or _URL_ONLY_RE.match(clean):
        return False
    if clean.upper() in _UNTRANSLATED_ACRONYMS:
        return False
    if target_lang == "en":
        return bool(_ARABIC_RE.search(clean))
    # Target is Arabic: only translate pure-Latin strings (mixed strings already have Arabic context).
    if _ARABIC_RE.search(clean):
        return False
    return bool(_LATIN_WORD_RE.search(clean))


class TranslateCache:
    """Persistent SQLite + bounded in-memory translation cache."""

    def __init__(self, db_path: Path = _CACHE_DB, max_mem: int = 4096) -> None:
        self.db_path = db_path
        self.max_mem = max_mem
        self._mem: dict[tuple[str, str], str] = {}
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.db_path, timeout=5)
        conn.execute("PRAGMA journal_mode=WAL")
        return conn

    def _init_db(self) -> None:
        with closing(self._connect()) as conn, conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS translations (
                    text_hash TEXT NOT NULL,
                    target_lang TEXT NOT NULL,
                    source_text TEXT NOT NULL,
                    translated_text TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (text_hash, target_lang)
                )
                """
            )

    @staticmethod
    def _hash(text: str) -> str:
        return hashlib.sha256(text.encode("utf-8")).hexdigest()

    def get_many(self, texts: list[str], target_lang: str) -> dict[str, str]:
        hits: dict[str, str] = {}
        missing_hashes: list[tuple[str, str]] = []
        for t in texts:
            mem_hit = self._mem.get((target_lang, t))
            if mem_hit is not None:
                hits[t] = mem_hit
            else:
                missing_hashes.append((self._hash(t), t))

        if not missing_hashes:
            return hits

        try:
            with closing(self._connect()) as conn, conn:
                for i in range(0, len(missing_hashes), 200):
                    batch = missing_hashes[i : i + 200]
                    placeholders = ",".join("?" for _ in batch)
                    rows = conn.execute(
                        f"SELECT source_text, translated_text FROM translations WHERE target_lang = ? AND text_hash IN ({placeholders})",
                        [target_lang, *[h for h, _ in batch]],
                    ).fetchall()
                    for src, tr in rows:
                        hits[src] = tr
                        self._put_mem(target_lang, src, tr)
        except sqlite3.Error as exc:
            _logger.warning("Translate cache read error: %s", exc)
        return hits

    def _put_mem(self, target_lang: str, src: str, tr: str) -> None:
        if len(self._mem) >= self.max_mem:
            oldest = next(iter(self._mem))
            self._mem.pop(oldest, None)
        self._mem[(target_lang, src)] = tr

    def put_many(self, pairs: dict[str, str], target_lang: str) -> None:
        if not pairs:
            return
        for src, tr in pairs.items():
            self._put_mem(target_lang, src, tr)
        try:
            with closing(self._connect()) as conn, conn:
                conn.executemany(
                    "INSERT OR REPLACE INTO translations (text_hash, target_lang, source_text, translated_text) VALUES (?, ?, ?, ?)",
                    [(self._hash(src), target_lang, src, tr) for src, tr in pairs.items()],
                )
        except sqlite3.Error as exc:
            _logger.warning("Translate cache write error: %s", exc)


_cache = TranslateCache()
_inflight: dict[tuple[str, str], asyncio.Future] = {}


def _static_lookup(text: str, target_lang: str) -> Optional[str]:
    clean = text.strip()
    if target_lang == "en":
        return _STATIC_AR_TO_EN.get(clean)
    return _STATIC_EN_TO_AR.get(clean)


_GEMINI_TRANSLATE_CLIENTS: dict[str, object] = {}


def _translate_chunk_gemini_sync(items: list[str], target_lang: str, api_key: str, model: str) -> dict[str, str]:
    from google import genai
    from google.genai import types

    target_name = "English" if target_lang == "en" else "Arabic"
    numbered = [{"i": idx, "t": text} for idx, text in enumerate(items)]
    prompt = (
        f"Translate each item in this JSON array to natural, concise, accurate {target_name} for a student tech events & opportunities platform (EVENTIFY).\n"
        "Rules:\n"
        "- Preserve brand names, acronyms, and tech terms naturally (e.g. EVENTIFY, IEEE, Python, Machine Learning, UI/UX, AI).\n"
        "- Translate mixed-language titles seamlessly (e.g. 'دورة Machine Learning التطبيقية' -> 'Applied Machine Learning Course').\n"
        "- Return ONLY valid JSON matching the exact input length and indices: [{\"i\": 0, \"t\": \"...\"}, ...].\n\n"
        f"INPUT:\n{json.dumps(numbered, ensure_ascii=False)}"
    )

    client = _GEMINI_TRANSLATE_CLIENTS.get(api_key)
    if client is None:
        client = genai.Client(api_key=api_key, http_options={"api_version": "v1beta", "timeout": 15000})
        _GEMINI_TRANSLATE_CLIENTS[api_key] = client
    resp = client.models.generate_content(
        model=model or "gemini-flash-lite-latest",
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.1,
            response_mime_type="application/json",
        ),
    )
    raw = (resp.text or "").strip()
    return _parse_translated_json(raw, items)


async def _translate_chunk_langchain(items: list[str], target_lang: str, cand: dict) -> dict[str, str]:
    from langchain_core.messages import HumanMessage, SystemMessage

    target_name = "English" if target_lang == "en" else "Arabic"
    numbered = [{"i": idx, "t": text} for idx, text in enumerate(items)]
    llm = build_langchain_chat_model(cand)
    msg = await llm.ainvoke([
        SystemMessage(content=f"You are a precise JSON translator to {target_name}. Output ONLY a JSON array of {{\"i\": index, \"t\": translated_text}} objects."),
        HumanMessage(content=json.dumps(numbered, ensure_ascii=False)),
    ])
    raw = str(getattr(msg, "content", "") or "").strip()
    return _parse_translated_json(raw, items)


def _parse_translated_json(raw: str, items: list[str]) -> dict[str, str]:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.DOTALL).strip()
    parsed = json.loads(cleaned)
    out: dict[str, str] = {}
    if isinstance(parsed, list):
        for entry in parsed:
            if not isinstance(entry, dict):
                continue
            idx = entry.get("i")
            tr = str(entry.get("t") or "").strip()
            if isinstance(idx, int) and 0 <= idx < len(items) and tr:
                out[items[idx]] = tr
    return out


async def translate_batch(
    texts: list[str],
    target_lang: str = "en",
    provider: Optional[dict] = None,
    fallback_providers: Optional[list[dict]] = None,
) -> dict[str, str]:
    target = "en" if str(target_lang).lower().startswith("en") else "ar"
    unique_clean: list[str] = []
    seen: set[str] = set()
    for raw in texts:
        s = str(raw or "").strip()
        if s and s not in seen:
            seen.add(s)
            unique_clean.append(s)

    result: dict[str, str] = {}
    candidates_for_tr: list[str] = []

    for s in unique_clean:
        if not needs_translation(s, target):
            result[s] = s
            continue
        static_hit = _static_lookup(s, target)
        if static_hit is not None:
            result[s] = static_hit
            continue
        candidates_for_tr.append(s)

    if not candidates_for_tr:
        return result

    cached = _cache.get_many(candidates_for_tr, target)
    result.update(cached)
    missing = [s for s in candidates_for_tr if s not in cached]
    if not missing:
        return result

    # Wait on any already in-flight translations for identical keys.
    wait_items: list[tuple[str, asyncio.Future]] = []
    to_fetch: list[str] = []
    loop = asyncio.get_running_loop()
    for s in missing:
        key = (target, s)
        if key in _inflight:
            wait_items.append((s, _inflight[key]))
        else:
            fut = loop.create_future()
            _inflight[key] = fut
            to_fetch.append(s)

    if to_fetch:
        fetched: dict[str, str] = {}
        try:
            candidates = []
            seen_ids: set[str] = set()
            for p in ([provider] if provider else []) + list(fallback_providers or []):
                if not (p and p.get("on")):
                    continue
                model_str = str(p.get("model") or "")
                # Skip tiny local 0.5b/1b/1.5b models for translation — they are slow and inaccurate.
                if p.get("id") == "ollama" and any(tag in model_str for tag in ("0.5b", "1b", "1.5b")):
                    continue
                key_pair = (str(p.get("id")), model_str)
                if key_pair not in seen_ids:
                    seen_ids.add(key_pair)
                    candidates.append(p)
            for i in range(0, len(to_fetch), 35):
                chunk = to_fetch[i : i + 35]
                chunk_out: dict[str, str] = {}
                for cand in candidates:
                    try:
                        if cand.get("id") == "gemini" and cand.get("key") and "•" not in str(cand.get("key")):
                            chunk_out = await asyncio.to_thread(
                                _translate_chunk_gemini_sync,
                                chunk,
                                target,
                                str(cand["key"]).strip(),
                                str(cand.get("model") or "gemini-flash-lite-latest"),
                            )
                        else:
                            chunk_out = await _translate_chunk_langchain(chunk, target, cand)
                        if chunk_out:
                            break
                    except Exception as exc:
                        _logger.warning("Translate chunk failed on %s: %s", cand.get("id"), exc)
                        continue
                fetched.update(chunk_out)

            # Persist only successful translations so transient errors don't poison cache.
            if fetched:
                _cache.put_many(fetched, target)
        finally:
            for s in to_fetch:
                key = (target, s)
                val = fetched.get(s, s)
                result[s] = val
                fut = _inflight.pop(key, None)
                if fut and not fut.done():
                    fut.set_result(val)

    for s, fut in wait_items:
        try:
            result[s] = await fut
        except Exception:
            result[s] = s

    return result
