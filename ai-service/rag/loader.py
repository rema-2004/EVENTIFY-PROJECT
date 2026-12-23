import io
import json
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from pypdf import PdfReader

_WORD_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def _extract_docx_bytes(raw: bytes) -> str:
    """Extract readable paragraphs and table text from a .docx OOXML archive using stdlib."""
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        if "word/document.xml" not in zf.namelist():
            return ""
        xml_bytes = zf.read("word/document.xml")

    root = ET.fromstring(xml_bytes)
    lines: list[str] = []
    for para in root.iter(f"{_WORD_NS}p"):
        parts = [node.text for node in para.iter(f"{_WORD_NS}t") if node.text]
        line = "".join(parts).strip()
        if line:
            lines.append(line)
    return "\n".join(lines).strip()


def extract_text_from_bytes(filename: str, raw: bytes) -> str:
    """Extract clean text from .pdf, .docx, .txt, .md, or .json knowledge/CV files."""
    if not raw:
        return ""
    ext = Path(filename or "doc.txt").suffix.lower()

    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(raw))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n\n".join(p.strip() for p in pages if p.strip())

    if ext == ".docx":
        try:
            return _extract_docx_bytes(raw)
        except Exception:
            return ""

    if ext == ".doc":
        return ""

    text = raw.decode("utf-8", errors="replace").strip()
    if ext == ".json":
        try:
            parsed = json.loads(text)
            return json.dumps(parsed, ensure_ascii=False, indent=2)
        except json.JSONDecodeError:
            return text
    return text
