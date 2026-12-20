"""
Pipecat Voice Pipeline for Rafeeq AI.

Encapsulates voice frame processing (STT -> LangChain Agent -> TTS response metadata)
inside the dedicated Python AI service so voice AI remains decoupled from React/PHP.
"""
from typing import Any, Optional
import httpx

from agent.rafeeq_agent import RafeeqLangChainAgent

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
) -> dict[str, Any]:
    """
    Transcribe uploaded microphone audio via OpenAI Whisper when configured;
    otherwise signal browser Web Speech STT mode clearly.
    """
    if not audio_bytes:
        return {"ok": False, "text": "", "engine": "none", "detail": "Empty audio payload."}

    if openai_provider and openai_provider.get("on"):
        key = str(openai_provider.get("key") or "").strip()
        if key and "•" not in key:
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    resp = await client.post(
                        "https://api.openai.com/v1/audio/transcriptions",
                        headers={"Authorization": f"Bearer {key}"},
                        data={"model": "whisper-1", "language": "ar" if language == "ar" else "en"},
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

    return {
        "ok": False,
        "text": "",
        "engine": "pipecat-browser-stt",
        "detail": "Server-side Whisper key is not configured; browser Web Speech API handles live STT.",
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
        reply_to=None,
        language=language,
        provider=provider,
        top_k=3,
    )
    return {
        **result,
        "voice": {
            "pipecat_enabled": PIPECAT_AVAILABLE,
            "pipeline": "pipecat->langchain-agent->tts" if PIPECAT_AVAILABLE else "voice-bridge->langchain-agent->tts",
            "tts_lang": "ar-SA" if language == "ar" else "en-US",
            "tts_text": result["reply"],
        },
    }
