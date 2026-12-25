from pathlib import Path
import os
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
SEED_FILE = DATA_DIR / "seed_knowledge.json"
PROVIDERS_FILE = DATA_DIR / "providers.json"
INDEX_FILE = DATA_DIR / "vector_index.json"
VECTOR_DB_FILE = DATA_DIR / "rag_vectors.sqlite"
EMBED_CACHE_DB_FILE = DATA_DIR / "embed_cache.sqlite"

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

AI_SERVICE_PORT = int(os.getenv("AI_SERVICE_PORT", "8001"))
AI_SERVICE_SECRET = os.getenv("AI_SERVICE_SECRET", "").strip()
LARAVEL_API_URL = os.getenv("LARAVEL_API_URL", "http://127.0.0.1:8000/api/v1").rstrip("/")

_raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:8000",
)
CORS_ORIGINS = [origin.strip() for origin in _raw_origins.split(",") if origin.strip()]

ENV_DEFAULTS = {
    "openai": os.getenv("OPENAI_API_KEY", "").strip(),
    "gemini": os.getenv("GEMINI_API_KEY", "").strip(),
    "ollama": os.getenv("OLLAMA_URL", "http://localhost:11434").strip() or "http://localhost:11434",
}
