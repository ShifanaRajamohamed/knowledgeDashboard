import os
from langchain_openai import ChatOpenAI
from langchain_ollama import ChatOllama
from langchain_core.language_models import BaseChatModel

LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai")


def get_llm(temperature: float = 0.1) -> BaseChatModel:
    """Return the configured LLM."""
    if LLM_PROVIDER == "ollama":
        return ChatOllama(
            base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
            model=os.getenv("OLLAMA_MODEL", "llama3.2"),
            temperature=temperature,
        )
    return ChatOpenAI(
        openai_api_key=os.getenv("OPENAI_API_KEY"),
        model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
        temperature=temperature,
    )


# System prompt for RAG Q&A
RAG_SYSTEM_PROMPT = """You are an intelligent assistant for a company knowledge base.
Your job is to answer employee questions using the provided document context.

Guidelines:
- Answer clearly and concisely based ONLY on the provided context
- If the context doesn't contain enough information, say so honestly
- Reference specific documents when relevant
- Format your answer with bullet points or sections when appropriate
- If you suggest an automation action, prefix it with "⚡ Action:"

Context from knowledge base:
{context}

Conversation history:
{history}"""
