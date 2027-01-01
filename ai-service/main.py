import base64
import json
import logging
import secrets
from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from agent.cv_analyzer import analyze_cv_and_gaps, complete_profile_gaps
from agent.field_matcher import match_student_feed
from agent.rafeeq_agent import RafeeqLangChainAgent
from agent.translator import translate_batch
from config import AI_SERVICE_PORT, AI_SERVICE_SECRET, CORS_ORIGINS, UPLOADS_DIR
from providers.hub import (
    AiHubStore,
    ProviderCallError,
    build_batch_embed_fn,
    build_embed_fn,
    embedding_signature,
    fetch_provider_models,
    test_provider_connection,
)
from rag.loader import extract_text_from_bytes
from rag.store import SimpleRagStore
from voice.pipecat_pipeline import PIPECAT_AVAILABLE, run_pipecat_voice_turn, transcribe_audio_bytes

app = FastAPI(
    title="EVENTIFY AI Service (LangChain + RAG + Pipecat)",
    version="2.0.0",
    description="Dedicated Python AI microservice for Rafeeq LangChain Agent, simple bilingual RAG, AI HUB multi-provider LLMs, and Pipecat voice.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def verify_internal_secret(request: Request, call_next):
    if AI_SERVICE_SECRET and request.method != "OPTIONS" and request.url.path != "/health":
        supplied = request.headers.get("x-ai-secret", "").strip()
        if not supplied or not secrets.compare_digest(supplied, AI_SERVICE_SECRET):
            return JSONResponse(status_code=401, content={"detail": "Unauthorized internal AI request."})
    return await call_next(request)

hub_store = AiHubStore()
rag_store = SimpleRagStore()
rafeeq_agent = RafeeqLangChainAgent(rag_store, hub_store=hub_store)

_logger = logging.getLogger("eventify.ai")
if not AI_SERVICE_SECRET:
    _logger.warning("AI_SERVICE_SECRET is empty; internal AI endpoints accept local requests without x-ai-secret.")


@app.on_event("startup")
async def _prewarm_rag_embeddings():
    """Warm up RAG embeddings and LangChain Google imports on boot so the first user turn is instant."""
    import asyncio

    async def _warm():
        try:
            import langchain_google_genai  # noqa: F401
        except Exception:
            pass
        try:
            kwargs = _rag_embed_kwargs()
            if kwargs:
                await rag_store._ensure_chunk_embeddings(**kwargs)
        except Exception:
            pass

    asyncio.create_task(_warm())


def _rag_embed_kwargs(preferred: Optional[dict] = None) -> dict:
    ep = hub_store.get_embedding_provider(preferred=preferred)
    if not ep:
        return {}
    return {
        "embed_fn": build_embed_fn(ep, task_type="RETRIEVAL_QUERY"),
        "batch_embed_fn": build_batch_embed_fn(ep, task_type="RETRIEVAL_DOCUMENT"),
        "embed_sig": embedding_signature(ep),
    }


class ProviderPayload(BaseModel):
    id: str
    on: Optional[bool] = None
    key: Optional[str] = None
    url: Optional[str] = None
    model: Optional[str] = None
    models: Optional[list[str]] = None


class AiHubSaveRequest(BaseModel):
    providers: list[ProviderPayload]
    activeId: Optional[str] = None


class AiHubTestRequest(BaseModel):
    id: str
    key: Optional[str] = None
    url: Optional[str] = None


class DocumentCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=1)
    category: str = Field(default="general", max_length=60)


class RagSearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    top_k: int = Field(default=3, ge=1, le=10)


class ChatHistoryItem(BaseModel):
    role: str
    content: str


class ReplyQuote(BaseModel):
    role: str
    snippet: str


class AgentChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    history: list[ChatHistoryItem] = Field(default_factory=list)
    long_term_memories: list[dict] = Field(default_factory=list)
    student_context: Optional[dict] = None
    platform_events: list[dict] = Field(default_factory=list)
    site_context: Optional[dict] = None
    event_scope: Optional[dict] = None
    reply_to: Optional[ReplyQuote] = None
    image_b64: Optional[str] = None
    image_mime: Optional[str] = None
    language: str = "ar"
    provider_id: Optional[str] = None
    provider_override: Optional[dict] = None
    top_k: int = Field(default=3, ge=1, le=8)


class TranslateBatchRequest(BaseModel):
    texts: list[str] = Field(default_factory=list, max_length=100)
    target: str = Field(default="en")
    provider_override: Optional[dict] = None


@app.get("/health")
def health():
    return {
        "ok": True,
        "service": "eventify-ai-service",
        "langchain": True,
        "pipecat": PIPECAT_AVAILABLE,
        "auth_secret_configured": bool(AI_SERVICE_SECRET),
        "rag_documents": len(rag_store.documents),
        "rag_chunks": len(rag_store.chunks),
    }


@app.get("/api/ai-hub/providers")
def get_providers():
    return hub_store.get_public_state()


@app.put("/api/ai-hub/providers")
def save_providers(payload: AiHubSaveRequest):
    raw = [p.model_dump(exclude_none=True) for p in payload.providers]
    return hub_store.save_state(raw, active_id=payload.activeId)


@app.post("/api/ai-hub/providers/{provider_id}/models")
async def sync_provider_models(provider_id: str, payload: Optional[AiHubTestRequest] = None):
    stored = next((p for p in hub_store.state["providers"] if p["id"] == provider_id), None)
    if not stored:
        raise HTTPException(status_code=404, detail=f"Unknown provider '{provider_id}'.")

    candidate = dict(stored)
    if payload:
        if payload.key and "•" not in payload.key:
            candidate["key"] = payload.key
        if payload.url:
            candidate["url"] = payload.url

    try:
        res = await fetch_provider_models(candidate)
    except ProviderCallError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    stored["models"] = res["models"]
    if stored.get("model") not in res["models"] and res["models"]:
        stored["model"] = res["models"][0]
    hub_store._persist()
    return {"provider_id": provider_id, **res, "selected_model": stored.get("model")}


@app.post("/api/ai-hub/test")
async def test_provider(payload: AiHubTestRequest):
    stored = next((p for p in hub_store.state["providers"] if p["id"] == payload.id), None)
    if not stored:
        raise HTTPException(status_code=404, detail=f"Unknown provider '{payload.id}'.")

    candidate = dict(stored)
    if payload.key and "•" not in payload.key:
        candidate["key"] = payload.key
    if payload.url:
        candidate["url"] = payload.url

    try:
        res = await test_provider_connection(candidate)
        return res
    except ProviderCallError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/rag/documents")
def list_rag_documents():
    return {"documents": rag_store.documents, "total_chunks": len(rag_store.chunks)}


@app.post("/api/rag/documents")
async def create_rag_document(payload: DocumentCreateRequest):
    doc = await rag_store.add_document(
        title=payload.title.strip(),
        content=payload.content.strip(),
        category=payload.category.strip() or "general",
        source="api",
        **_rag_embed_kwargs(),
    )
    return {"document": doc}


@app.post("/api/rag/upload")
async def upload_rag_document(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None),
    category: str = Form("uploaded"),
):
    raw = await file.read()
    extracted = extract_text_from_bytes(file.filename or "doc.txt", raw)
    if not extracted:
        raise HTTPException(status_code=400, detail="Could not extract readable text from file.")

    safe_name = (file.filename or "upload.txt").replace("/", "_").replace("\\", "_")
    (UPLOADS_DIR / safe_name).write_bytes(raw)
    doc = await rag_store.add_document(
        title=(title or safe_name).strip(),
        content=extracted,
        category=category.strip() or "uploaded",
        source=safe_name,
        **_rag_embed_kwargs(),
    )
    return {"document": doc, "extracted_chars": len(extracted)}


@app.delete("/api/rag/documents/{doc_id}")
def delete_rag_document(doc_id: str):
    if not rag_store.delete_document(doc_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"deleted": True, "doc_id": doc_id}


@app.post("/api/rag/reindex")
async def reindex_rag():
    return await rag_store.reindex(**_rag_embed_kwargs())


@app.post("/api/rag/search")
async def search_rag(payload: RagSearchRequest):
    hits = await rag_store.search(query=payload.query, top_k=payload.top_k, **_rag_embed_kwargs())
    return {"query": payload.query, "results": hits}


@app.post("/api/agent/chat")
async def agent_chat(payload: AgentChatRequest):
    provider = hub_store.get_provider(payload.provider_id, override=payload.provider_override)
    embed_provider = hub_store.get_embedding_provider(preferred=provider)
    return await rafeeq_agent.run(
        message=payload.message,
        history=[h.model_dump() for h in payload.history],
        long_term_memories=payload.long_term_memories,
        student_context=payload.student_context,
        platform_events=payload.platform_events,
        site_context=payload.site_context,
        event_scope=payload.event_scope,
        reply_to=payload.reply_to.model_dump() if payload.reply_to else None,
        image_b64=payload.image_b64,
        image_mime=payload.image_mime,
        language=payload.language,
        provider=provider,
        embedding_provider=embed_provider,
        top_k=payload.top_k,
    )


@app.post("/api/agent/chat/stream")
async def agent_chat_stream(payload: AgentChatRequest):
    provider = hub_store.get_provider(payload.provider_id, override=payload.provider_override)
    embed_provider = hub_store.get_embedding_provider(preferred=provider)

    async def _event_stream():
        async for evt in rafeeq_agent.stream_run(
            message=payload.message,
            history=[h.model_dump() for h in payload.history],
            long_term_memories=payload.long_term_memories,
            student_context=payload.student_context,
            platform_events=payload.platform_events,
            site_context=payload.site_context,
            event_scope=payload.event_scope,
            reply_to=payload.reply_to.model_dump() if payload.reply_to else None,
            image_b64=payload.image_b64,
            image_mime=payload.image_mime,
            language=payload.language,
            provider=provider,
            embedding_provider=embed_provider,
            top_k=payload.top_k,
        ):
            yield f"data: {json.dumps(evt, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        _event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/translate/batch")
async def translate_text_batch(payload: TranslateBatchRequest):
    provider = hub_store.get_provider(override=payload.provider_override)
    backups = hub_store.get_failover_candidates(provider) if provider else [
        p for p in hub_store.state.get("providers", []) if p.get("on")
    ]
    translations = await translate_batch(
        texts=payload.texts,
        target_lang=payload.target,
        provider=provider,
        fallback_providers=backups,
    )
    return {"target": payload.target, "translations": translations}


@app.post("/api/cv/analyze")
async def cv_analyze(
    file: UploadFile = File(...),
    language: str = Form("ar"),
    existing_profile: str = Form("{}"),
    provider_override: str = Form(""),
):
    raw = await file.read()
    try:
        profile_dict = json.loads(existing_profile) if existing_profile else {}
        if not isinstance(profile_dict, dict):
            profile_dict = {}
    except Exception:
        profile_dict = {}
    try:
        ov = json.loads(provider_override) if provider_override else None
        if not isinstance(ov, dict):
            ov = None
    except Exception:
        ov = None
    provider = hub_store.get_provider(override=ov)
    return await analyze_cv_and_gaps(
        file_bytes=raw,
        filename=file.filename or "cv.pdf",
        existing_profile=profile_dict,
        language=language,
        hub_store=hub_store,
        provider=provider,
    )


class ProfileGapRequest(BaseModel):
    message: str = Field(..., min_length=1)
    profile_draft: dict = Field(default_factory=dict)
    missing_fields: list[str] = Field(default_factory=list)
    language: str = "ar"
    provider_id: Optional[str] = None
    provider_override: Optional[dict] = None


@app.post("/api/cv/complete-gaps")
async def cv_complete_gaps(payload: ProfileGapRequest):
    provider = hub_store.get_provider(payload.provider_id, override=payload.provider_override)
    return await complete_profile_gaps(
        message=payload.message,
        profile_draft=payload.profile_draft,
        missing_fields=payload.missing_fields,
        language=payload.language,
        hub_store=hub_store,
        provider=provider,
    )


class FeedMatchRequest(BaseModel):
    student_context: Optional[dict] = None
    platform_events: list[dict] = Field(default_factory=list)
    posts: list[dict] = Field(default_factory=list)
    language: str = "ar"
    provider_id: Optional[str] = None
    provider_override: Optional[dict] = None


@app.post("/api/match/feed")
async def match_feed(payload: FeedMatchRequest):
    preferred = hub_store.get_provider(payload.provider_id, override=payload.provider_override)
    embed_provider = hub_store.get_embedding_provider(preferred=preferred)
    return await match_student_feed(
        student_context=payload.student_context,
        platform_events=payload.platform_events,
        posts=payload.posts,
        language=payload.language,
        embedding_provider=embed_provider,
    )


@app.post("/api/voice/transcribe")
async def voice_transcribe(
    file: UploadFile = File(...),
    language: str = Form("ar"),
):
    raw = await file.read()
    openai_provider = next((p for p in hub_store.state["providers"] if p["id"] == "openai"), None)
    gemini_provider = next((p for p in hub_store.state["providers"] if p["id"] == "gemini"), None)
    return await transcribe_audio_bytes(
        raw,
        file.filename or "voice.webm",
        language,
        openai_provider=openai_provider,
        gemini_provider=gemini_provider,
    )


@app.post("/api/voice/chat")
async def voice_chat(payload: AgentChatRequest):
    provider = hub_store.get_provider(payload.provider_id, override=payload.provider_override)
    return await run_pipecat_voice_turn(
        agent=rafeeq_agent,
        transcript=payload.message,
        history=[h.model_dump() for h in payload.history],
        long_term_memories=payload.long_term_memories,
        student_context=payload.student_context,
        platform_events=payload.platform_events,
        site_context=payload.site_context,
        event_scope=payload.event_scope,
        language=payload.language,
        provider=provider,
    )


@app.websocket("/ws/voice")
async def voice_websocket(websocket: WebSocket):
    """Real-time Pipecat voice session endpoint (supports text transcripts or base64 audio frames)."""
    if AI_SERVICE_SECRET:
        supplied = (websocket.headers.get("x-ai-secret") or websocket.query_params.get("secret") or "").strip()
        if not supplied or not secrets.compare_digest(supplied, AI_SERVICE_SECRET):
            await websocket.close(code=1008)
            return
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_json()
            language = data.get("language", "ar")
            transcript = str(data.get("message") or "").strip()

            if not transcript and data.get("audio_b64"):
                try:
                    audio_raw = base64.b64decode(str(data.get("audio_b64") or ""))
                except Exception:
                    audio_raw = b""
                openai_p = next((p for p in hub_store.state["providers"] if p["id"] == "openai"), None)
                gemini_p = next((p for p in hub_store.state["providers"] if p["id"] == "gemini"), None)
                stt = await transcribe_audio_bytes(
                    audio_raw,
                    str(data.get("filename") or "voice.webm"),
                    language,
                    openai_provider=openai_p,
                    gemini_provider=gemini_p,
                )
                transcript = str(stt.get("text") or "").strip()
                if not transcript:
                    await websocket.send_json({"error": stt.get("detail") or "Empty voice transcript."})
                    continue

            if not transcript:
                await websocket.send_json({"error": "Empty voice transcript."})
                continue

            provider = hub_store.get_provider(data.get("provider_id"), override=data.get("provider_override"))
            res = await run_pipecat_voice_turn(
                agent=rafeeq_agent,
                transcript=transcript,
                history=data.get("history") or [],
                long_term_memories=data.get("long_term_memories") or [],
                student_context=data.get("student_context"),
                platform_events=data.get("platform_events") or [],
                site_context=data.get("site_context"),
                event_scope=data.get("event_scope"),
                language=language,
                provider=provider,
            )
            await websocket.send_json({"transcript": transcript, **res})
    except WebSocketDisconnect:
        pass


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=AI_SERVICE_PORT, reload=True)
