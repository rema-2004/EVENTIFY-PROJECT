from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from agent.rafeeq_agent import RafeeqLangChainAgent
from config import AI_SERVICE_PORT, CORS_ORIGINS, UPLOADS_DIR
from providers.hub import AiHubStore, ProviderCallError, fetch_provider_models, test_provider_connection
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

hub_store = AiHubStore()
rag_store = SimpleRagStore()
rafeeq_agent = RafeeqLangChainAgent(rag_store)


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
    reply_to: Optional[ReplyQuote] = None
    language: str = "ar"
    provider_id: Optional[str] = None
    provider_override: Optional[dict] = None
    top_k: int = Field(default=3, ge=1, le=8)


@app.get("/health")
def health():
    return {
        "ok": True,
        "service": "eventify-ai-service",
        "langchain": True,
        "pipecat": PIPECAT_AVAILABLE,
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
    )
    return {"document": doc, "extracted_chars": len(extracted)}


@app.delete("/api/rag/documents/{doc_id}")
def delete_rag_document(doc_id: str):
    if not rag_store.delete_document(doc_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"deleted": True, "doc_id": doc_id}


@app.post("/api/rag/search")
async def search_rag(payload: RagSearchRequest):
    hits = await rag_store.search(query=payload.query, top_k=payload.top_k)
    return {"query": payload.query, "results": hits}


@app.post("/api/agent/chat")
async def agent_chat(payload: AgentChatRequest):
    provider = hub_store.get_provider(payload.provider_id, override=payload.provider_override)
    return await rafeeq_agent.run(
        message=payload.message,
        history=[h.model_dump() for h in payload.history],
        long_term_memories=payload.long_term_memories,
        student_context=payload.student_context,
        platform_events=payload.platform_events,
        site_context=payload.site_context,
        reply_to=payload.reply_to.model_dump() if payload.reply_to else None,
        language=payload.language,
        provider=provider,
        top_k=payload.top_k,
    )


@app.post("/api/voice/transcribe")
async def voice_transcribe(
    file: UploadFile = File(...),
    language: str = Form("ar"),
):
    raw = await file.read()
    openai_provider = next((p for p in hub_store.state["providers"] if p["id"] == "openai"), None)
    return await transcribe_audio_bytes(raw, file.filename or "voice.webm", language, openai_provider=openai_provider)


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
        language=payload.language,
        provider=provider,
    )


@app.websocket("/ws/voice")
async def voice_websocket(websocket: WebSocket):
    """Real-time Pipecat voice session endpoint (JSON frames: {message, language, history, ...})."""
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_json()
            transcript = str(data.get("message") or "").strip()
            if not transcript:
                await websocket.send_json({"error": "Empty voice transcript."})
                continue
            language = data.get("language", "ar")
            provider = hub_store.get_provider(data.get("provider_id"), override=data.get("provider_override"))
            res = await run_pipecat_voice_turn(
                agent=rafeeq_agent,
                transcript=transcript,
                history=data.get("history") or [],
                long_term_memories=data.get("long_term_memories") or [],
                student_context=data.get("student_context"),
                platform_events=data.get("platform_events") or [],
                language=language,
                provider=provider,
            )
            await websocket.send_json(res)
    except WebSocketDisconnect:
        pass


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=AI_SERVICE_PORT, reload=True)
