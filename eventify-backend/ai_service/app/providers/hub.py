import os
import logging
from typing import Optional, Dict, Any, List
from pydantic import BaseModel
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage
from app.config import settings

logger = logging.getLogger("ai_hub")

class ModelInfo(BaseModel):
    id: str
    name: str
    description: str

class ProviderInfo(BaseModel):
    id: str
    name: str
    type: str  # cloud, local
    icon: str
    models: List[ModelInfo]
    is_available: bool
    requires_key: bool
    current_key_set: bool
    status_message: str

class MockChatModel(BaseChatModel):
    """Fallback model when no provider API key is configured, returning intelligent seeded answers."""
    model_name: str = "local-simulated-rafeeq"

    def _generate(self, messages: List[BaseMessage], stop: Optional[List[str]] = None, **kwargs) -> Any:
        from langchain_core.outputs import ChatGeneration, ChatResult
        user_text = messages[-1].content if messages else ""
        
        reply = (
            f"مرحباً بك! أنا رفيق، مرافقك الذكي في منصة EVENTIFY (نمط العرض المحلي). "
            f"استقبلت استفسارك: '{user_text}'. "
            f"تتوفر في المنصة فرص متعددة مثل 'Global AI Innovation Challenge' و 'Frontend Wizards'. "
            f"يمكنك ربط مفتاح Gemini أو OpenAI أو تشغيل Ollama محلياً للحصول على إجابات ديناميكية كاملة."
        )
        msg = AIMessage(content=reply)
        return ChatResult(generations=[ChatGeneration(message=msg)])

    @property
    def _llm_type(self) -> str:
        return "mock_rafeeq"

class AIHub:
    def __init__(self):
        self.active_provider: str = settings.DEFAULT_PROVIDER
        self.active_model: str = settings.DEFAULT_MODEL
        self._llm_instances: Dict[str, BaseChatModel] = {}

    def get_llm(self, provider: Optional[str] = None, model: Optional[str] = None, temperature: float = 0.3) -> BaseChatModel:
        prov = (provider or self.active_provider).lower()
        mod = model or self.active_model
        cache_key = f"{prov}:{mod}:{temperature}"

        if cache_key in self._llm_instances:
            return self._llm_instances[cache_key]

        llm = self._create_llm(prov, mod, temperature)
        self._llm_instances[cache_key] = llm
        return llm

    def _create_llm(self, provider: str, model: str, temperature: float) -> BaseChatModel:
        # 1. Google Gemini
        if provider == "gemini":
            api_key = settings.GEMINI_API_KEY
            if not api_key:
                logger.warning("Gemini API key is not set. Falling back to local mock or Ollama.")
                return self._fallback_llm()
            try:
                from langchain_google_genai import ChatGoogleGenerativeAI
                # Default to gemini-2.5-flash or user-specified model
                gemini_model = model if model.startswith("gemini") else "gemini-2.5-flash"
                return ChatGoogleGenerativeAI(
                    model=gemini_model,
                    temperature=temperature,
                    google_api_key=api_key,
                )
            except Exception as e:
                logger.error(f"Failed to initialize Gemini: {e}")
                return self._fallback_llm()

        # 2. OpenAI
        elif provider == "openai":
            api_key = settings.OPENAI_API_KEY
            if not api_key:
                logger.warning("OpenAI API key is not set. Falling back.")
                return self._fallback_llm()
            try:
                from langchain_openai import ChatOpenAI
                return ChatOpenAI(
                    model=model or "gpt-4o-mini",
                    temperature=temperature,
                    api_key=api_key
                )
            except Exception as e:
                logger.error(f"Failed to initialize OpenAI: {e}")
                return self._fallback_llm()

        # 3. Ollama (Locally hosted)
        elif provider == "ollama":
            try:
                from langchain_community.chat_models import ChatOllama
                return ChatOllama(
                    model=model or "llama3",
                    base_url=settings.OLLAMA_BASE_URL,
                    temperature=temperature
                )
            except Exception as e:
                logger.error(f"Failed to initialize Ollama: {e}")
                return self._fallback_llm()

        return self._fallback_llm()

    def _fallback_llm(self) -> BaseChatModel:
        return MockChatModel()

    def set_active(self, provider: str, model: Optional[str] = None):
        self.active_provider = provider.lower()
        if model:
            self.active_model = model
        logger.info(f"AI Hub: switched active provider to {self.active_provider} (model: {self.active_model})")

    def list_providers(self) -> List[ProviderInfo]:
        gemini_ready = bool(settings.GEMINI_API_KEY)
        openai_ready = bool(settings.OPENAI_API_KEY)
        
        # Test Ollama connectivity quickly
        ollama_ready = False
        try:
            import httpx
            r = httpx.get(f"{settings.OLLAMA_BASE_URL}/api/tags", timeout=0.5)
            ollama_ready = r.status_code == 200
        except Exception:
            ollama_ready = False

        return [
            ProviderInfo(
                id="gemini",
                name="Google Gemini",
                type="cloud",
                icon="auto_awesome",
                models=[
                    ModelInfo(id="gemini-2.5-flash", name="Gemini 2.5 Flash", description="الأسرع والأحدث للمحادثات والتحليل"),
                    ModelInfo(id="gemini-1.5-pro", name="Gemini 1.5 Pro", description="الأقوى للمهام المعقدة وتحليل الـ CV"),
                    ModelInfo(id="gemini-1.5-flash", name="Gemini 1.5 Flash", description="خفيف وسريع جداً"),
                ],
                is_available=gemini_ready,
                requires_key=True,
                current_key_set=gemini_ready,
                status_message="جاهز للعمل" if gemini_ready else "يتطلب تعيين GEMINI_API_KEY"
            ),
            ProviderInfo(
                id="openai",
                name="OpenAI",
                type="cloud",
                icon="psychology",
                models=[
                    ModelInfo(id="gpt-4o", name="GPT-4o (Omni)", description="النموذج الرائد متعدد الوسائط"),
                    ModelInfo(id="gpt-4o-mini", name="GPT-4o Mini", description="نموذج سريع واقتصادي للمحادثات اليومية"),
                ],
                is_available=openai_ready,
                requires_key=True,
                current_key_set=openai_ready,
                status_message="جاهز للعمل" if openai_ready else "يتطلب تعيين OPENAI_API_KEY"
            ),
            ProviderInfo(
                id="ollama",
                name="Ollama (Local LLM)",
                type="local",
                icon="computer",
                models=[
                    ModelInfo(id="llama3", name="Llama 3 (Meta)", description="يعمل على جهازك محلياً بخصوصية تامة وبدون إنترنت"),
                    ModelInfo(id="mistral", name="Mistral 7B", description="نموذج محلي خفيف وعالي الكفاءة"),
                    ModelInfo(id="qwen2.5", name="Qwen 2.5", description="نموذج ممتاز في دعم اللغة العربية محلياً"),
                ],
                is_available=ollama_ready,
                requires_key=False,
                current_key_set=True,
                status_message="متصل محلياً (localhost:11434)" if ollama_ready else "تأكد من تشغيل تطبيق Ollama محلياً"
            )
        ]

ai_hub = AIHub()
