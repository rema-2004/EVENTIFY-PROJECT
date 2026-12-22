import re
from langchain_text_splitters import RecursiveCharacterTextSplitter

_ARABIC_DIACRITICS = re.compile(r"[\u064B-\u065F\u0670]")
_NON_WORD = re.compile(r"[^\w\u0600-\u06FF]+")
_ARABIC_CHAR = re.compile(r"[\u0600-\u06FF]")


def normalize_text(text: str) -> str:
    """Normalize Arabic alef/teh/yeh forms and strip diacritics for bilingual matching."""
    cleaned = _ARABIC_DIACRITICS.sub("", str(text or "").lower())
    cleaned = re.sub(r"[أإآ]", "ا", cleaned)
    cleaned = cleaned.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    return cleaned


def tokenize(text: str) -> list[str]:
    norm = normalize_text(text)
    tokens: list[str] = []
    for tok in _NON_WORD.split(norm):
        if len(tok) <= 1:
            continue
        tokens.append(tok)
        for prefix in ("وال", "بال", "كال", "فال", "لل", "ال"):
            if tok.startswith(prefix) and len(tok) - len(prefix) >= 2:
                tokens.append(tok[len(prefix):])
                break
    return tokens


def chunk_text(text: str, chunk_size: int = 700, chunk_overlap: int = 100) -> list[str]:
    clean = str(text or "").strip()
    if not clean:
        return []
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=["\n\n", "\n", ". ", "، ", " "],
    )
    return [doc.strip() for doc in splitter.split_text(clean) if doc.strip()]


def select_language_text(text: str, ar: bool) -> str:
    paragraphs = [p.strip() for p in str(text or "").splitlines() if p.strip()]
    if not paragraphs:
        return str(text or "").strip()
    matched = [p for p in paragraphs if (bool(_ARABIC_CHAR.search(p)) if ar else not _ARABIC_CHAR.search(p))]
    return "\n\n".join(matched) if matched else str(text or "").strip()
