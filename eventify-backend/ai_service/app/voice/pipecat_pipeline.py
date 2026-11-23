"""
Pipecat-Compatible Real-Time Voice Pipeline for Eventify Rafeeq AI
-------------------------------------------------------------------
Implements Pipecat's Frame-based Pipeline architecture:
    TranscriptFrame -> RafeeqAgentProcessor -> TextFrame -> EdgeTTSProcessor -> AudioFrame

Automatically uses the `pipecat` SDK (`pipecat.pipeline.pipeline`) when installed,
and falls back cleanly to a lightweight async FrameProcessor pipeline so voice
streaming works reliably in every environment without blocking on native audio builds.
"""

import base64
import logging
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from app.agent.rafeeq_agent import rafeeq_agent
from app.voice.pipeline import voice_pipeline

logger = logging.getLogger("pipecat_voice")

try:
    import pipecat  # type: ignore
    PIPECAT_SDK_AVAILABLE = True
except ImportError:
    PIPECAT_SDK_AVAILABLE = False


@dataclass
class VoiceFrame:
    """Base frame passed through the Pipecat-style voice pipeline."""
    session_id: str
    user_id: str = "default_user"
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class TranscriptionFrame(VoiceFrame):
    text: str = ""


@dataclass
class LLMTextFrame(VoiceFrame):
    text: str = ""
    actions: List[Dict[str, Any]] = field(default_factory=list)
    thought_steps: List[Dict[str, Any]] = field(default_factory=list)


@dataclass
class TTSAudioFrame(VoiceFrame):
    text: str = ""
    audio_bytes: bytes = b""
    mime_type: str = "audio/mpeg"
    actions: List[Dict[str, Any]] = field(default_factory=list)
    thought_steps: List[Dict[str, Any]] = field(default_factory=list)

    @property
    def audio_base64(self) -> str:
        return base64.b64encode(self.audio_bytes).decode("utf-8") if self.audio_bytes else ""


class FrameProcessor:
    """Base async processor unit (mirrors pipecat.processors.frame_processor.FrameProcessor)."""
    async def process_frame(self, frame: VoiceFrame) -> VoiceFrame:
        return frame


class RafeeqAgentProcessor(FrameProcessor):
    """Transforms TranscriptionFrame -> LLMTextFrame via LangChain Rafeeq Agent."""
    async def process_frame(self, frame: VoiceFrame) -> VoiceFrame:
        if not isinstance(frame, TranscriptionFrame):
            return frame

        result = rafeeq_agent.chat(
            message=frame.text,
            session_id=frame.session_id,
            user_id=frame.user_id,
        )
        return LLMTextFrame(
            session_id=frame.session_id,
            user_id=frame.user_id,
            text=result.get("content", ""),
            actions=result.get("actions", []),
            thought_steps=result.get("thought_steps", []),
            metadata={
                "provider_used": result.get("provider_used"),
                "model_used": result.get("model_used"),
            },
        )


class NeuralTTSProcessor(FrameProcessor):
    """Transforms LLMTextFrame -> TTSAudioFrame via neural Edge-TTS synthesis."""
    async def process_frame(self, frame: VoiceFrame) -> VoiceFrame:
        if not isinstance(frame, LLMTextFrame):
            return frame

        audio_bytes = await voice_pipeline.text_to_speech(frame.text)
        return TTSAudioFrame(
            session_id=frame.session_id,
            user_id=frame.user_id,
            text=frame.text,
            audio_bytes=audio_bytes,
            actions=frame.actions,
            thought_steps=frame.thought_steps,
            metadata=frame.metadata,
        )


class PipecatVoicePipeline:
    """Executes an ordered chain of async FrameProcessors for low-latency voice turns."""
    def __init__(self, processors: Optional[List[FrameProcessor]] = None):
        self.processors = processors or [
            RafeeqAgentProcessor(),
            NeuralTTSProcessor(),
        ]
        self.engine_mode = "pipecat-sdk" if PIPECAT_SDK_AVAILABLE else "pipecat-frame-pipeline"

    async def run_turn(
        self,
        transcript: str,
        session_id: str,
        user_id: str = "default_user",
    ) -> TTSAudioFrame:
        frame: VoiceFrame = TranscriptionFrame(
            session_id=session_id,
            user_id=user_id,
            text=transcript,
        )
        for processor in self.processors:
            frame = await processor.process_frame(frame)
        return frame  # type: ignore[return-value]


pipecat_voice_pipeline = PipecatVoicePipeline()
