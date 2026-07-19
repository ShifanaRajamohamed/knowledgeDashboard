import os
import json
import tempfile
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from langchain_community.document_loaders import PyPDFLoader, Docx2txtLoader, TextLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_core.documents import Document

from services.embeddings import get_vector_store, get_chroma_client, COLLECTION_NAME
from services.llm import get_llm

router = APIRouter()

CHUNK_SIZE = 1000
CHUNK_OVERLAP = 200

# Supported file types
LOADERS = {
    ".pdf": PyPDFLoader,
    ".docx": Docx2txtLoader,
    ".txt": TextLoader,
    ".md": TextLoader,
}


def load_document(file_path: str) -> list[Document]:
    """Load a document from disk using the appropriate loader."""
    ext = Path(file_path).suffix.lower()
    loader_class = LOADERS.get(ext)
    if not loader_class:
        raise ValueError(f"Unsupported file type: {ext}")
    loader = loader_class(file_path)
    return loader.load()


def generate_ai_metadata(text_sample: str, title: str) -> dict:
    """Use LLM to auto-generate summary, tags, and department classification."""
    llm = get_llm(temperature=0)
    prompt = f"""Analyze this document and respond with ONLY valid JSON (no markdown, no code blocks).

Document title: {title}
Content sample (first 2000 chars):
{text_sample[:2000]}

Respond with exactly this JSON structure:
{{
  "summary": "2-3 sentence summary of what this document covers",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
  "department": "most likely department (HR, Engineering, DevOps, Finance, Legal, Sales, Other)",
  "key_topics": ["topic1", "topic2", "topic3"],
  "category": "one of: API Docs, SOP, Deployment Guide, HR Policy, Architecture, Database, Onboarding, Other"
}}"""

    try:
        response = llm.invoke(prompt)
        return json.loads(response.content)
    except Exception:
        return {
            "summary": f"Document: {title}",
            "tags": [],
            "department": "Other",
            "key_topics": [],
            "category": "Other",
        }


@router.post("/ingest")
async def ingest_document(
    file: UploadFile = File(...),
    document_id: str = Form(...),
    metadata: str = Form("{}"),
):
    """
    Accept a document file, parse it, generate embeddings, store in ChromaDB.
    Returns AI-generated summary, tags, and chunk count.
    """
    ext = Path(file.filename).suffix.lower()
    if ext not in LOADERS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}")

    meta = json.loads(metadata)

    # Save file to temp location
    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        content = await file.read()
        tmp.write(content)
        tmp_path = tmp.name

    try:
        # Load and parse document
        raw_docs = load_document(tmp_path)
        full_text = " ".join([d.page_content for d in raw_docs])

        if not full_text.strip():
            raise HTTPException(status_code=422, detail="Document appears to be empty or unreadable.")

        # Generate AI metadata
        title = meta.get("title", file.filename)
        ai_meta = generate_ai_metadata(full_text, title)

        # Split into chunks
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=CHUNK_SIZE,
            chunk_overlap=CHUNK_OVERLAP,
            separators=["\n\n", "\n", ". ", " ", ""],
        )
        chunks = splitter.split_documents(raw_docs)

        # Add metadata to each chunk
        for i, chunk in enumerate(chunks):
            chunk.metadata.update({
                "document_id": document_id,
                "title": title,
                "department": ai_meta.get("department", "Other"),
                "category": ai_meta.get("category", "Other"),
                "chunk_index": i,
                "total_chunks": len(chunks),
            })

        # Store in ChromaDB
        vector_store = get_vector_store()
        ids = [f"{document_id}_chunk_{i}" for i in range(len(chunks))]
        vector_store.add_documents(chunks, ids=ids)

        return {
            "status": "success",
            "document_id": document_id,
            "chunk_count": len(chunks),
            "summary": ai_meta.get("summary", ""),
            "tags": ai_meta.get("tags", []),
            "department": ai_meta.get("department", "Other"),
            "category": ai_meta.get("category", "Other"),
            "key_topics": ai_meta.get("key_topics", []),
        }

    finally:
        os.unlink(tmp_path)


@router.get("/related/{document_id}")
async def get_related_documents(document_id: str, limit: int = 5):
    """Find documents similar to the given document_id via embedding similarity."""
    try:
        chroma = get_chroma_client()
        collection = chroma.get_collection(COLLECTION_NAME)

        # Get a sample chunk from this document
        results = collection.get(
            where={"document_id": document_id},
            limit=1,
            include=["embeddings"],
        )
        if not results["ids"]:
            return []

        # Query for similar chunks from other documents
        similar = collection.query(
            query_embeddings=results["embeddings"][0:1],
            n_results=limit * 3,
            where={"document_id": {"$ne": document_id}},
            include=["metadatas", "distances"],
        )

        # Deduplicate by document_id
        seen = set()
        related = []
        for meta, distance in zip(similar["metadatas"][0], similar["distances"][0]):
            did = meta.get("document_id")
            if did and did not in seen:
                seen.add(did)
                related.append({
                    "document_id": did,
                    "title": meta.get("title", "Unknown"),
                    "similarity": round(1 - distance, 3),
                })
            if len(related) >= limit:
                break

        return related
    except Exception:
        return []


@router.delete("/documents/{document_id}")
async def delete_document_embeddings(document_id: str):
    """Remove all chunks for a document from ChromaDB."""
    try:
        chroma = get_chroma_client()
        collection = chroma.get_collection(COLLECTION_NAME)
        existing = collection.get(where={"document_id": document_id})
        if existing["ids"]:
            collection.delete(ids=existing["ids"])
        return {"status": "deleted", "chunks_removed": len(existing["ids"])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
