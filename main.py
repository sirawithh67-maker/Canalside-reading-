from contextlib import asynccontextmanager
from time import perf_counter

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from rag import CHAT_MODEL, EMBED_MODEL, OLLAMA_URL, ROOT, Document, LibraryRag, Match, OllamaError


@asynccontextmanager
async def lifespan(app: FastAPI):
    with httpx.Client(base_url=OLLAMA_URL, timeout=httpx.Timeout(240, connect=3),
                      trust_env=False) as client:
        app.state.rag = LibraryRag(client)
        yield


app = FastAPI(title="อ่านริมคลอง · Library RAG API", version="1.0.0", lifespan=lifespan)
app.mount("/assets", StaticFiles(directory=ROOT / "web"), name="assets")


class Question(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    question: str = Field(min_length=2, max_length=500)
    top_k: int = Field(default=4, ge=1, le=6)


class Answer(BaseModel):
    answer: str
    sources: list[Match]
    model: str
    latency_ms: int


@app.exception_handler(OllamaError)
async def ollama_error(request: Request, exc: OllamaError):
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(ROOT / "web" / "index.html")


@app.get("/health")
def health(request: Request):
    rag: LibraryRag = request.app.state.rag
    status = {
        "status": "ok",
        "chat_model": CHAT_MODEL,
        "embedding_model": EMBED_MODEL,
        "documents": len(rag.documents),
        "sections": len(rag.sections),
    }
    try:
        installed = rag.models()
        missing = [model for model in (CHAT_MODEL, EMBED_MODEL)
                   if model.removesuffix(":latest") not in installed]
        if not missing and rag.sections:
            return status
        detail = "ยังไม่มีโมเดล " + ", ".join(missing) if missing else "ยังไม่มีเอกสาร"
    except OllamaError as exc:
        detail = str(exc)
    return JSONResponse(status_code=503, content={**status, "status": "unavailable", "detail": detail})


@app.get("/documents", response_model=list[Document])
def documents(request: Request):
    return list(request.app.state.rag.documents.values())


@app.get("/documents/{document_id}", response_model=Document)
def document(document_id: str, request: Request):
    doc = request.app.state.rag.documents.get(document_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสาร")
    return doc


@app.post("/search", response_model=list[Match])
def search(payload: Question, request: Request):
    return request.app.state.rag.search(payload.question, payload.top_k)


@app.post("/ask", response_model=Answer)
def ask(payload: Question, request: Request):
    start = perf_counter()
    answer, sources = request.app.state.rag.answer(payload.question, payload.top_k)
    return Answer(answer=answer, sources=sources, model=CHAT_MODEL,
                  latency_ms=round((perf_counter() - start) * 1000))
