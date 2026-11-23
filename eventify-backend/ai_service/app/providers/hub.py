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
    tag: Optional[str] = None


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
            f"استقبلت استفسارك: '{user_text}'."
        )
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=reply))])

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
            if not settings.GEMINI_API_KEY:
                logger.warning("Gemini API key is not set. Falling back to local agent mode.")
                return self._fallback_llm()
            try:
                from langchain_google_genai import ChatGoogleGenerativeAI
                gemini_model = model if model.startswith("gemini") else "gemini-2.5-flash"
                return ChatGoogleGenerativeAI(
                    model=gemini_model,
                    temperature=temperature,
                    google_api_key=settings.GEMINI_API_KEY,
                )
            except Exception as e:
                logger.error(f"Failed to initialize Gemini: {e}")
                return self._fallback_llm()

        # 2. OpenAI
        elif provider == "openai":
            if not settings.OPENAI_API_KEY:
                logger.warning("OpenAI API key is not set. Falling back.")
                return self._fallback_llm()
            try:
                from langchain_openai import ChatOpenAI
                return ChatOpenAI(
                    model=model or "gpt-4o-mini",
                    temperature=temperature,
                    api_key=settings.OPENAI_API_KEY,
                )
            except Exception as e:
                logger.error(f"Failed to initialize OpenAI: {e}")
                return self._fallback_llm()

        # 3. Anthropic Claude
        elif provider == "anthropic":
            if not settings.ANTHROPIC_API_KEY:
                logger.warning("Anthropic API key is not set. Falling back.")
                return self._fallback_llm()
            try:
                from langchain_anthropic import ChatAnthropic
                return ChatAnthropic(
                    model=model or "claude-3-5-sonnet-latest",
                    temperature=temperature,
                    api_key=settings.ANTHROPIC_API_KEY,
                )
            except Exception as e:
                logger.error(f"Failed to initialize Anthropic: {e}")
                return self._fallback_llm()

        # 4. Groq (OpenAI-compatible ultra-fast inference)
        elif provider == "groq":
            if not settings.GROQ_API_KEY:
                logger.warning("Groq API key is not set. Falling back.")
                return self._fallback_llm()
            try:
                from langchain_openai import ChatOpenAI
                return ChatOpenAI(
                    model=model or "llama-3.3-70b-versatile",
                    temperature=temperature,
                    api_key=settings.GROQ_API_KEY,
                    base_url="https://api.groq.com/openai/v1",
                )
            except Exception as e:
                logger.error(f"Failed to initialize Groq: {e}")
                return self._fallback_llm()

        # 5. Ollama (Locally hosted)
        elif provider == "ollama":
            try:
                from langchain_community.chat_models import ChatOllama
                return ChatOllama(
                    model=model or "llama3",
                    base_url=settings.OLLAMA_BASE_URL,
                    temperature=temperature,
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

    def _discover_ollama_models(self) -> tuple[bool, List[ModelInfo]]:
        default_local_models = [
            ModelInfo(id="llama3", name="Llama 3 (Meta)", description="يعمل محلياً على جهازك بخصوصية تامة وبدون إنترنت", tag="Local"),
            ModelInfo(id="qwen2.5", name="Qwen 2.5", description="ممتاز جداً في دعم اللغة العربية محلياً", tag="Arabic"),
            ModelInfo(id="mistral", name="Mistral 7B", description="نموذج محلي خفيف وسريع الاستجابة", tag="Fast"),
        ]
        try:
            import httpx
            r = httpx.get(f"{settings.OLLAMA_BASE_URL}/api/tags", timeout=0.6)
            if r.status_code == 200:
                tags = r.json().get("models", [])
                if tags:
                    discovered = [
                        ModelInfo(
                            id=m.get("name", "llama3"),
                            name=m.get("name", "llama3"),
                            description="نموذج مثبت محلياً عبر Ollama",
                            tag="Installed",
                        )
                        for m in tags[:6]
                    ]
                    return True, discovered
                return True, default_local_models
        except Exception:
            pass
        return False, default_local_models

    def list_providers(self) -> List[ProviderInfo]:
        gemini_ready = bool(settings.GEMINI_API_KEY)
        openai_ready = bool(settings.OPENAI_API_KEY)
        anthropic_ready = bool(settings.ANTHROPIC_API_KEY)
        groq_ready = bool(settings.GROQ_API_KEY)
        ollama_ready, ollama_models = self._discover_ollama_models()

        return [
            ProviderInfo(
                id="gemini",
                name="Google Gemini",
                type="cloud",
                icon="auto_awesome",
                models=[
                    ModelInfo(id="gemini-2.5-flash", name="Gemini 2.5 Flash", description="الأسرع والأحدث للمحادثات واستدعاء الأدوات", tag="Recommended"),
                    ModelInfo(id="gemini-2.5-pro", name="Gemini 2.5 Pro", description="قدرات تحليل عميق للـ CV وتقييم الفرق", tag="Pro"),
                    ModelInfo(id="gemini-1.5-flash", name="Gemini 1.5 Flash", description="خفيف واقتصادي للاستجابات السريعة", tag="Fast"),
                ],
                is_available=gemini_ready,
                requires_key=True,
                current_key_set=gemini_ready,
                status_message="جاهز للعمل" if gemini_ready else "يتطلب تعيين GEMINI_API_KEY",
            ),
            ProviderInfo(
                id="openai",
                name="OpenAI",
                type="cloud",
                icon="neurology",
                models=[
                    ModelInfo(id="gpt-4o", name="GPT-4o (Omni)", description="النموذج الرائد متعدد الوسائط والدقة العالية", tag="Flagship"),
                    ModelInfo(id="gpt-4o-mini", name="GPT-4o Mini", description="سريع واقتصادي للمحادثات اليومية", tag="Fast"),
                    ModelInfo(id="o3-mini", name="o3-mini", description="تفكير منطقي متقدم لتحليل التحديات البرمجية", tag="Reasoning"),
                ],
                is_available=openai_ready,
                requires_key=True,
                current_key_set=openai_ready,
                status_message="جاهز للعمل" if openai_ready else "يتطلب تعيين OPENAI_API_KEY",
            ),
            ProviderInfo(
                id="anthropic",
                name="Anthropic Claude",
                type="cloud",
                icon="psychology",
                models=[
                    ModelInfo(id="claude-3-5-sonnet-latest", name="Claude 3.5 Sonnet", description="ممتاز في الصياغة العربية والتحليل البرمجي", tag="Quality"),
                    ModelInfo(id="claude-3-5-haiku-latest", name="Claude 3.5 Haiku", description="استجابة فورية ومنخفضة التكلفة", tag="Fast"),
                ],
                is_available=anthropic_ready,
                requires_key=True,
                current_key_set=anthropic_ready,
                status_message="جاهز للعمل" if anthropic_ready else "يتطلب تعيين ANTHROPIC_API_KEY",
            ),
            ProviderInfo(
                id="groq",
                name="Groq Cloud",
                type="cloud",
                icon="bolt",
                models=[
                    ModelInfo(id="llama-3.3-70b-versatile", name="Llama 3.3 70B", description="سرعة فائقة جداً عبر معالجات LPU السحابية", tag="Ultra-Fast"),
                    ModelInfo(id="mixtral-8x7b-32768", name="Mixtral 8x7B", description="سياق واسع وسرعة استجابة عالية", tag="MoE"),
                ],
                is_available=groq_ready,
                requires_key=True,
                current_key_set=groq_ready,
                status_message="جاهز للعمل" if groq_ready else "يتطلب تعيين GROQ_API_KEY",
            ),
            ProviderInfo(
                id="ollama",
                name="Ollama (Local LLM)",
                type="local",
                icon="memory",
                models=ollama_models,
                is_available=ollama_ready,
                requires_key=False,
                current_key_set=True,
                status_message="متصل محلياً (localhost:11434)" if ollama_ready else "شغّل Ollama محلياً للتفعيل بدون إنترنت",
            ),
        ]


ai_hub = AIHub()
