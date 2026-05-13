"""RAG helper: dense retrieval over the indexed book ("A Mente Bem Treinada").

Lightweight on purpose — dense embeddings only (OpenAI text-embedding-3-small),
no BM25/fastembed (heavy for serverless). Graceful degradation: returns empty
context if any env var is missing, so suggest_activity still works without RAG.
"""

import os

from openai import OpenAI
from qdrant_client import QdrantClient

_DENSE_MODEL = "text-embedding-3-small"

_qdrant_url = os.getenv("QDRANT_URL")
_qdrant_key = os.getenv("QDRANT_API_KEY")
_qdrant_collection = os.getenv("QDRANT_COLLECTION", "after-school-books")
_openai_key = os.getenv("OPENAI_API_KEY")

_qdrant: QdrantClient | None = (
    QdrantClient(url=_qdrant_url, api_key=_qdrant_key)
    if _qdrant_url and _qdrant_key
    else None
)
_openai: OpenAI | None = OpenAI(api_key=_openai_key) if _openai_key else None


def is_enabled() -> bool:
    return _qdrant is not None and _openai is not None


def retrieve_book_context(query: str, top_k: int = 6) -> str:
    if not is_enabled():
        return ""
    try:
        emb = _openai.embeddings.create(model=_DENSE_MODEL, input=[query]).data[0].embedding
        pts = _qdrant.query_points(
            collection_name=_qdrant_collection,
            query=emb,
            using="dense",
            limit=top_k,
            with_payload=True,
        ).points
    except Exception:
        return ""

    parts: list[str] = []
    for p in pts:
        payload = p.payload or {}
        text = payload.get("text", "").strip()
        if not text:
            continue
        chapter = payload.get("chapter", "")
        header = f"[{chapter}]" if chapter else ""
        parts.append(f"{header}\n{text}".strip())
    return "\n\n---\n\n".join(parts)
