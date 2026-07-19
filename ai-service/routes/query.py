from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnablePassthrough

from services.embeddings import get_retriever
from services.llm import get_llm, RAG_SYSTEM_PROMPT

router = APIRouter()


class QueryRequest(BaseModel):
    question: str
    user_id: Optional[str] = None
    conversation_history: Optional[list] = []


# Predefined workflow suggestions keyed on keywords
WORKFLOW_SUGGESTIONS = {
    "redis": {"name": "Reset Redis", "id": "redis-reset", "icon": "⚡"},
    "api key": {"name": "Generate API Key", "id": "api-key-gen", "icon": "🔑"},
    "deploy": {"name": "Run Deployment Pipeline", "id": "deploy-pipeline", "icon": "🚀"},
    "slack": {"name": "Send Slack Notification", "id": "slack-notify", "icon": "💬"},
    "report": {"name": "Generate Weekly Report", "id": "weekly-report", "icon": "📊"},
    "email": {"name": "Send Email", "id": "send-email", "icon": "📧"},
    "backup": {"name": "Backup Database", "id": "db-backup", "icon": "💾"},
    "restart": {"name": "Restart Service", "id": "service-restart", "icon": "🔄"},
}


def detect_workflow_suggestions(question: str) -> list:
    """Detect relevant workflow suggestions based on question keywords."""
    question_lower = question.lower()
    return [
        workflow
        for keyword, workflow in WORKFLOW_SUGGESTIONS.items()
        if keyword in question_lower
    ]


def format_history(history: list) -> str:
    if not history:
        return "No previous conversation."
    lines = []
    for msg in history[-6:]:  # last 3 turns
        role = "User" if msg.get("role") == "user" else "Assistant"
        lines.append(f"{role}: {msg.get('content', '')[:300]}")
    return "\n".join(lines)


@router.post("/query")
async def query_knowledge_base(request: QueryRequest):
    """
    RAG query: semantic search → LLM answer with source citations.
    """
    if not request.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    try:
        retriever = get_retriever(k=5)
        llm = get_llm(temperature=0.1)

        # Retrieve relevant chunks
        retrieved_docs = retriever.invoke(request.question)

        if not retrieved_docs:
            return {
                "answer": "I couldn't find relevant information in the knowledge base. Please make sure relevant documents have been uploaded.",
                "source_documents": [],
                "suggested_workflows": detect_workflow_suggestions(request.question),
                "related_documents": [],
            }

        # Build context from retrieved chunks
        context_parts = []
        source_docs = []
        seen_doc_ids = set()

        for doc in retrieved_docs:
            meta = doc.metadata
            doc_id = meta.get("document_id", "unknown")
            title = meta.get("title", "Unknown Document")

            context_parts.append(
                f"[Source: {title}]\n{doc.page_content}"
            )

            if doc_id not in seen_doc_ids:
                seen_doc_ids.add(doc_id)
                source_docs.append({
                    "document_id": doc_id,
                    "title": title,
                    "department": meta.get("department"),
                    "category": meta.get("category"),
                    "chunk_index": meta.get("chunk_index"),
                })

        context = "\n\n---\n\n".join(context_parts)
        history = format_history(request.conversation_history or [])

        # Build and run prompt
        prompt = ChatPromptTemplate.from_messages([
            ("system", RAG_SYSTEM_PROMPT),
            ("human", "{question}"),
        ])

        chain = prompt | llm | StrOutputParser()
        answer = chain.invoke({
            "context": context,
            "history": history,
            "question": request.question,
        })

        return {
            "answer": answer,
            "source_documents": source_docs,
            "suggested_workflows": detect_workflow_suggestions(request.question),
            "related_documents": [],
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Query failed: {str(e)}")
