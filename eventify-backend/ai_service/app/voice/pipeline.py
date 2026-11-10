import os
import io
import logging
import asyncio
from typing import Optional, AsyncGenerator
from app.config import settings

logger = logging.getLogger("voice_pipeline")

class VoicePipeline:
    def __init__(self):
        self.arabic_voice = settings.VOICE_ARABIC
        self.english_voice = settings.VOICE_ENGLISH

    def _detect_language(self, text: str) -> str:
        # Simple check for Arabic characters
        for ch in text:
            if '\u0600' <= ch <= '\u06FF':
                return "ar"
        return "en"

    async def text_to_speech(self, text: str, voice: Optional[str] = None) -> bytes:
        """Synthesizes text to high quality neural MP3 audio."""
        clean_text = text.replace("*", "").replace("#", "").strip()
        lang = self._detect_language(clean_text)
        chosen_voice = voice or (self.arabic_voice if lang == "ar" else self.english_voice)

        try:
            import edge_tts
            communicate = edge_tts.Communicate(clean_text, chosen_voice)
            audio_buffer = io.BytesIO()
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    audio_buffer.write(chunk["data"])
            audio_buffer.seek(0)
            return audio_buffer.read()
        except Exception as e:
            logger.error(f"TTS Synthesis error with edge_tts: {e}")
            # Empty fallback audio
            return b""

    async def stream_audio_chunks(self, text: str) -> AsyncGenerator[bytes, None]:
        """Streams audio chunks as they are generated for low-latency playback."""
        clean_text = text.replace("*", "").replace("#", "").strip()
        lang = self._detect_language(clean_text)
        chosen_voice = self.arabic_voice if lang == "ar" else self.english_voice

        try:
            import edge_tts
            communicate = edge_tts.Communicate(clean_text, chosen_voice)
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    yield chunk["data"]
        except Exception as e:
            logger.error(f"Error streaming audio chunks: {e}")

voice_pipeline = VoicePipeline()
