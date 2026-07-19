import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from routes.ingest import router as ingest_router
from routes.query import router as query_router
from services.embeddings import get_chroma_client


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: verify ChromaDB connection
    try:
        client = get_chroma_client()
        client.heartbeat()
        print("✅ ChromaDB connected")
    except Exception as e:
        print(f"⚠️  ChromaDB not ready: {e}")
    yield
    # Shutdown (cleanup if needed)
    print("AI Service shutting down...")


app = FastAPI(
    title="Knowledge Dashboard AI Service",
    description="RAG-powered document search and Q&A API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────
app.include_router(ingest_router, tags=["Ingestion"])
app.include_router(query_router, tags=["Query"])


@app.get("/health", tags=["Health"])
async def health():
    return {
        "status": "ok",
        "llm_provider": os.getenv("LLM_PROVIDER", "openai"),
        "chroma_host": os.getenv("CHROMA_HOST", "localhost"),
    }
