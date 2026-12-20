import io
import json
from pathlib import Path
from pypdf import PdfReader


def extract_text_from_bytes(filename: str, raw: bytes) -> str:
    """Extract clean text from .pdf, .txt, .md, or .json knowledge files."""
    ext = Path(filename or "doc.txt").suffix.lower()

    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(raw))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n\n".join(p.strip() for p in pages if p.strip())

    text = raw.decode("utf-8", errors="replace").strip()
    if ext == ".json":
        try:
            parsed = json.loads(text)
            return json.dumps(parsed, ensure_ascii=False, indent=2)
        except json.JSONDecodeError:
            return text
    return text
