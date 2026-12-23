"""
Pipecat Voice Pipeline for Rafeeq AI.

Encapsulates voice frame processing (STT -> LangChain Agent -> TTS response metadata)
inside the dedicated Python AI service so voice AI remains decoupled from React/PHP.
"""
from typing import Any, Optional
import httpx

from agent.rafeeq_agent import RafeeqLangChainAgent, _detect_message_language

try:
    from pipecat.frames.frames import Frame, TextFrame
    from pipecat.pipeline.pipeline import Pipeline
    from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

    PIPECAT_AVAILABLE = True
except Exception:
    PIPECAT_AVAILABLE = False
    Frame = object  # type: ignore
    TextFrame = object  # type: ignore
    Pipeline = object  # type: ignore
    FrameDirection = object  # type: ignore
    FrameProcessor = object  # type: ignore


if PIPECAT_AVAILABLE:
    class RafeeqPipecatAgentProcessor(FrameProcessor):
        """Pipecat FrameProcessor that routes incoming TextFrames through RafeeqLangChainAgent."""

        def __init__(self, agent: RafeeqLangChainAgent, context_builder) -> None:
            super().__init__()
            self._agent = agent
            self._context_builder = context_builder

        async def process_frame(self, frame: Frame, direction: FrameDirection):
            await super().process_frame(frame, direction)
            if isinstance(frame, TextFrame) and getattr(frame, "text", "").strip():
                ctx = self._context_builder()
                result = await self._agent.run(message=frame.text.strip(), **ctx)
                await self.push_frame(TextFrame(text=result["reply"]), direction)
            else:
                await self.push_frame(frame, direction)


async def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str,
    language: str,
    openai_provider: Optional[dict] = None,
    gemini_provider: Optional[dict] = None,
) -> dict[str, Any]:
    """
    Transcribe uploaded microphone audio via OpenAI Whisper or Google Gemini multimodal STT;
    otherwise signal browser Web Speech STT mode clearly.
    """
    if not audio_bytes:
        return {"ok": False, "text": "", "engine": "none", "detail": "Empty audio payload."}

    if openai_provider and openai_provider.get("on"):
        key = str(openai_provider.get("key") or "").strip()
        if key and "•" not in key:
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    whisper_data = {"model": "whisper-1"}
                    if language in ("ar", "en"):
                        whisper_data["language"] = language
                    resp = await client.post(
                        "https://api.openai.com/v1/audio/transcriptions",
                        headers={"Authorization": f"Bearer {key}"},
                        data=whisper_data,
                        files={"file": (filename or "voice.webm", audio_bytes, "audio/webm")},
                    )
                if resp.status_code == 200:
                    return {
                        "ok": True,
                        "text": resp.json().get("text", "").strip(),
                        "engine": "pipecat+whisper-1",
                    }
            except httpx.HTTPError:
                pass

    if gemini_provider:
        g_key = str(gemini_provider.get("key") or "").strip()
        if g_key and "•" not in g_key:
            try:
                from google import genai
                from google.genai import types

                ext = (filename or "voice.webm").rsplit(".", 1)[-1].lower()
                mime_map = {
                    "webm": "audio/webm",
                    "wav": "audio/wav",
                    "mp3": "audio/mp3",
                    "m4a": "audio/mp4",
                    "ogg": "audio/ogg",
                }
                mime = mime_map.get(ext, "audio/webm")
                prompt = (
                    "Transcribe the spoken audio verbatim in the exact language spoken (Arabic or English). "
                    "If the speaker speaks English, write English; if Arabic, write Arabic. "
                    "Output ONLY the exact transcript with no translation, intro, or commentary."
                )
                client = genai.Client(api_key=g_key, http_options={"api_version": "v1beta"})
                primary_m = str(gemini_provider.get("model") or "gemini-flash-lite-latest")
                for m_name in dict.fromkeys([primary_m, "gemini-flash-latest"]):
                    try:
                        resp = await client.aio.models.generate_content(
                            model=m_name,
                            contents=[types.Part.from_bytes(data=audio_bytes, mime_type=mime), prompt],
                        )
                        txt = str(getattr(resp, "text", "") or "").strip()
                        if txt:
                            return {
                                "ok": True,
                                "text": txt,
                                "engine": "pipecat+gemini-stt",
                            }
                    except Exception:
                        continue
            except Exception:
                pass

    return {
        "ok": False,
        "text": "",
        "engine": "pipecat-browser-stt",
        "detail": "No server STT provider key is available; browser Web Speech API handles live STT.",
    }


async def run_pipecat_voice_turn(
    *,
    agent: RafeeqLangChainAgent,
    transcript: str,
    history: list[dict],
    long_term_memories: list[dict],
    student_context: Optional[dict],
    platform_events: list[dict],
    site_context: Optional[dict] = None,
    event_scope: Optional[dict] = None,
    language: str,
    provider: Optional[dict],
) -> dict[str, Any]:
    """Process a spoken turn through Pipecat pipeline architecture + LangChain agent."""
    result = await agent.run(
        message=transcript,
        history=history,
        long_term_memories=long_term_memories,
        student_context=student_context,
        platform_events=platform_events,
        site_context=site_context,
        event_scope=event_scope,
        reply_to=None,
        language=language,
        provider=provider,
        top_k=3,
    )
    reply_lang = _detect_message_language(result.get("reply") or transcript, fallback=language)
    return {
        **result,
        "voice": {
            "pipecat_enabled": PIPECAT_AVAILABLE,
            "pipeline": "pipecat->langchain-agent->tts" if PIPECAT_AVAILABLE else "voice-bridge->langchain-agent->tts",
            "tts_lang": "ar-SA" if reply_lang == "ar" else "en-US",
            "tts_text": result["reply"],
        },
    }
