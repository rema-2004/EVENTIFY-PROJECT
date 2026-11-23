import os
from pathlib import Path
from pydantic_settings import BaseSettings
from dotenv import load_dotenv

# Load .env file from ai_service root or parent if present
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

class Settings(BaseSettings):
    APP_NAME: str = "Eventify Rafeeq AI Engine"
    HOST: str = "0.0.0.0"
    PORT: int = 8001
    DEBUG: bool = True
    
    # AI Hub Providers
    DEFAULT_PROVIDER: str = "gemini"  # gemini, openai, ollama
    DEFAULT_MODEL: str = "gemini-2.5-flash"
    
    # API Keys & URLs
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", os.getenv("GOOGLE_API_KEY", ""))
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")

    # Database Integration (Supports MySQL in Docker/Production + SQLite fallback)
    DB_CONNECTION: str = os.getenv("DB_CONNECTION", "sqlite")
    DB_HOST: str = os.getenv("DB_HOST", "127.0.0.1")
    DB_PORT: int = int(os.getenv("DB_PORT", "3306"))
    DB_DATABASE: str = os.getenv("DB_DATABASE", "eventify_db")
    DB_USERNAME: str = os.getenv("DB_USERNAME", "eventify_user")
    DB_PASSWORD: str = os.getenv("DB_PASSWORD", "eventify_password")
    
    # Laravel Backend Integration
    LARAVEL_API_URL: str = os.getenv("LARAVEL_API_URL", "http://127.0.0.1:8000/api/v1")
    
    # Data & Database paths
    DATA_DIR: Path = BASE_DIR / "data"
    DB_PATH: Path = BASE_DIR / "data" / "memory.db"
    
    # Voice Settings
    VOICE_ARABIC: str = "ar-SA-HamedNeural"
    VOICE_ENGLISH: str = "en-US-ChristopherNeural"
    
    # CORS
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:8000",
        "http://localhost:8000",
    ]

settings = Settings()
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
