"""RAG helpers: dense retrieval contra duas collections distintas.

- `after-school-books` (env QDRANT_COLLECTION): trechos do livro "A Mente Bem
  Treinada", indexados com o vetor nomeado `dense`.
- `after-school-activities` (env QDRANT_EXAMPLES_COLLECTION): atividades
  curatoriais (apps/api/data/activity_examples/), indexadas via
  `scripts/ingest_examples.py`. Vetor único (sem nome) — schema distinto.

Lightweight on purpose — dense embeddings only (OpenAI text-embedding-3-small),
no BM25/fastembed (heavy for serverless). Graceful degradation: returns empty
context se qualquer env var estiver faltando.
"""

import json
import os
from typing import Any

from openai import OpenAI
from qdrant_client import QdrantClient
from qdrant_client.http import models as qm

_DENSE_MODEL = "text-embedding-3-small"

_qdrant_url = os.getenv("QDRANT_URL")
_qdrant_key = os.getenv("QDRANT_API_KEY")
_qdrant_collection = os.getenv("QDRANT_COLLECTION", "after-school-books")
_qdrant_examples_collection = os.getenv(
    "QDRANT_EXAMPLES_COLLECTION", "after-school-activities"
)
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


def retrieve_similar_activities(
    theme: str,
    age_months: int,
    top_k: int = 3,
) -> list[dict[str, Any]]:
    """Devolve até `top_k` atividades de referência (ActivityExample payloads)
    mais parecidas com o (tema, idade) pedidos. Filtra por theme exato no
    payload — embedding cuida da proximidade de idade/intenção.

    Retorna `[]` em qualquer falha (collection inexistente, sem rede, etc) —
    o agent continua funcionando, só perde o few-shot.
    """
    if not is_enabled():
        return []
    years = max(1, age_months // 12)
    query_text = f"tema: {theme} | idade: {years} anos"
    try:
        emb = _openai.embeddings.create(model=_DENSE_MODEL, input=[query_text]).data[0].embedding
        pts = _qdrant.query_points(
            collection_name=_qdrant_examples_collection,
            query=emb,
            limit=top_k,
            with_payload=True,
            query_filter=qm.Filter(
                must=[qm.FieldCondition(key="theme", match=qm.MatchValue(value=theme))]
            ),
        ).points
    except Exception:
        return []
    return [dict(p.payload or {}) for p in pts]


def format_examples_for_prompt(examples: list[dict[str, Any]]) -> str:
    """Formata uma lista de ActivityExample payloads em bloco markdown
    pra injetar como few-shot no prompt do agent.
    """
    if not examples:
        return ""
    parts: list[str] = []
    for i, ex in enumerate(examples, 1):
        activity = ex.get("activity", {})
        # Inclui só os campos essenciais — items completos podem inflar muito.
        compact = {
            "type": activity.get("type"),
            "title": activity.get("title"),
            "instructions": activity.get("instructions"),
            "parentIntro": activity.get("parentIntro"),
            "objective": activity.get("objective"),
            "items": activity.get("items"),
            "prompt": activity.get("prompt"),
            "content": activity.get("content"),
            "difficulty": activity.get("difficulty"),
            "estimatedMinutes": activity.get("estimatedMinutes"),
        }
        compact = {k: v for k, v in compact.items() if v not in (None, "", [])}
        source = ex.get("source") or {}
        src_label = ""
        if source.get("book"):
            src_label = f" — fonte: {source['book']}"
            if source.get("page"):
                src_label += f", p.{source['page']}"
        block = [
            f"### Exemplo {i} — {ex.get('theme', '?')} ({ex.get('ageRange', '?')} anos){src_label}",
        ]
        if ex.get("tags"):
            block.append(f"Tags: {', '.join(ex['tags'])}")
        if ex.get("notes"):
            block.append(f"Notas da curadora: {ex['notes']}")
        block.append("```json")
        block.append(json.dumps(compact, ensure_ascii=False, indent=2))
        block.append("```")
        parts.append("\n".join(block))
    return "\n\n".join(parts)
