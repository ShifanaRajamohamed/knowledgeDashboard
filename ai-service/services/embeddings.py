import os
import chromadb
from langchain_chroma import Chroma
from langchain_openai import OpenAIEmbeddings
from langchain_ollama import OllamaEmbeddings

CHROMA_HOST = os.getenv("CHROMA_HOST", "localhost")
CHROMA_PORT = int(os.getenv("CHROMA_PORT", "8001"))
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai")
COLLECTION_NAME = "knowledge_base"


def get_chroma_client() -> chromadb.HttpClient:
    return chromadb.HttpClient(host=CHROMA_HOST, port=CHROMA_PORT)


def get_embeddings():
    """Return the configured embedding model."""
    if LLM_PROVIDER == "ollama":
        return OllamaEmbeddings(
            base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
            model=os.getenv("OLLAMA_MODEL", "nomic-embed-text"),
        )
    return OpenAIEmbeddings(
        openai_api_key=os.getenv("OPENAI_API_KEY"),
        model="text-embedding-3-small",
    )


def get_vector_store() -> Chroma:
    """Get the shared ChromaDB vector store with LangChain."""
    embeddings = get_embeddings()
    return Chroma(
        client=get_chroma_client(),
        collection_name=COLLECTION_NAME,
        embedding_function=embeddings,
    )


def get_retriever(k: int = 5):
    """Get a retriever with top-k similarity search."""
    vector_store = get_vector_store()
    return vector_store.as_retriever(
        search_type="mmr",  # Maximal Marginal Relevance — diverse results
        search_kwargs={"k": k, "fetch_k": k * 3},
    )
