import uuid
import json
import logging
from typing import Optional, List, Dict, Any
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.config import settings
from app.providers.hub import ai_hub, ProviderInfo
from app.memory.store import memory_store
from app.agent.rafeeq_agent import rafeeq_agent
from app.voice.pipeline import voice_pipeline

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("eventify_ai_api")

app = FastAPI(
    title=settings.APP_NAME,
    description="Eventify Rafeeq AI Service: LangChain Agent, Multi-Provider AI Hub, RAG, Memory & Voice",
    version="1.0.0"
)

# Enable CORS for React frontend & Laravel backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ——— SCHEMAS ———
class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    user_id: Optional[str] = "default_user"
    provider: Optional[str] = None
    model: Optional[str] = None

class CreateSessionRequest(BaseModel):
    title: Optional[str] = "محادثة جديدة"
    user_id: Optional[str] = "default_user"

class SwitchProviderRequest(BaseModel):
    provider: str
    model: Optional[str] = None

class MatchRequest(BaseModel):
    student_skills: List[str]
    event_name_or_requirements: str

class TTSRequest(BaseModel):
    text: str
    voice: Optional[str] = None

# ——— HEALTH CHECK ———
@app.get("/api/health")
async def health():
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "active_provider": ai_hub.active_provider,
        "active_model": ai_hub.active_model
    }

# ——— AI HUB PROVIDERS ———
@app.get("/api/ai/hub/providers", response_model=List[ProviderInfo])
async def list_providers():
    """Return all AI providers (Gemini, OpenAI, Ollama) and their models."""
    return ai_hub.list_providers()

@app.post("/api/ai/hub/select")
async def select_provider(req: SwitchProviderRequest):
    """Switch active provider and model in the AI Hub."""
    ai_hub.set_active(req.provider, req.model)
    return {
        "success": True,
        "active_provider": ai_hub.active_provider,
        "active_model": ai_hub.active_model
    }

# ——— CHAT SESSIONS & MEMORY ———
@app.get("/api/sessions")
async def list_sessions(user_id: str = Query("default_user")):
    """List sessions for the chat sidebar."""
    return memory_store.list_sessions(user_id)

@app.post("/api/sessions")
async def create_session(req: CreateSessionRequest):
    """Create a new chat session."""
    session_id = str(uuid.uuid4())
    session = memory_store.create_session(session_id, req.title, req.user_id)
    return session

@app.get("/api/sessions/{session_id}/messages")
async def get_messages(session_id: str):
    """Get all messages for a specific session."""
    return memory_store.get_session_messages(session_id)

@app.delete("/api/sessions/{session_id}")
async def delete_session(session_id: str):
    """Delete a chat session."""
    memory_store.delete_session(session_id)
    return {"success": True}

@app.get("/api/memory/user")
async def get_user_memory(user_id: str = Query("default_user")):
    """Get long-term memory for the student."""
    return memory_store.get_user_memories(user_id)

# ——— CHAT & AGENT ———
@app.post("/api/chat")
async def chat(req: ChatRequest):
    """Send a message to Rafeeq LangChain Agent with RAG and Memory."""
    session_id = req.session_id
    if not session_id:
        session_id = str(uuid.uuid4())
        # Generate initial title from first 30 chars
        title = req.message[:30] + ("..." if len(req.message) > 30 else "")
        memory_store.create_session(session_id, title=title, user_id=req.user_id)

    response = rafeeq_agent.chat(
        message=req.message,
        session_id=session_id,
        user_id=req.user_id,
        provider=req.provider,
        model=req.model
    )
    return response

# ——— SKILL COMPATIBILITY ———
@app.post("/api/match")
async def match_skills(req: MatchRequest):
    """Calculate skill compatibility directly."""
    from app.agent.tools import calculate_skill_match
    result_str = calculate_skill_match.invoke({
        "student_skills": req.student_skills,
        "event_name_or_required_skills": req.event_name_or_requirements
    })
    return json.loads(result_str)

# ——— TTS & VOICE ———
@app.post("/api/tts")
async def text_to_speech(req: TTSRequest):
    """Generate audio MP3 for Rafeeq's response."""
    audio_bytes = await voice_pipeline.text_to_speech(req.text, req.voice)
    if not audio_bytes:
        raise HTTPException(status_code=500, detail="Audio generation failed")
    return Response(content=audio_bytes, media_type="audio/mpeg")

# ——— WEBSOCKET FOR REALTIME VOICE STREAMING ———
@app.websocket("/ws/voice")
async def voice_websocket(websocket: WebSocket):
    await websocket.accept()
    session_id = str(uuid.uuid4())
    memory_store.create_session(session_id, title="محادثة صوتية")
    logger.info(f"WebSocket client connected to Voice Pipeline: {session_id}")

    try:
        while True:
            data = await websocket.receive_text()
            payload = json.loads(data)
            
            # Transcript received from frontend mic
            user_transcript = payload.get("transcript", "").strip()
            user_id = payload.get("user_id", "default_user")

            if not user_transcript:
                continue

            # 1. Process with LangChain Agent
            agent_result = rafeeq_agent.chat(
                message=user_transcript,
                session_id=session_id,
                user_id=user_id
            )

            # 2. Stream audio response chunks or base64 audio
            bot_text = agent_result["content"]
            await websocket.send_json({
                "type": "text_response",
                "content": bot_text,
                "actions": agent_result["actions"],
                "session_id": session_id
            })

            # Synthesize voice audio
            audio_data = await voice_pipeline.text_to_speech(bot_text)
            if audio_data:
                import base64
                b64_audio = base64.b64encode(audio_data).decode("utf-8")
                await websocket.send_json({
                    "type": "audio_playback",
                    "audio_base64": b64_audio,
                    "mime_type": "audio/mpeg"
                })

    except WebSocketDisconnect:
        logger.info(f"WebSocket client disconnected: {session_id}")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        await websocket.close()
