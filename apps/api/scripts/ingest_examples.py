"""Indexa as atividades de referência (apps/api/data/activity_examples/*.json)
no Qdrant pra few-shot recall pelo agent de currículo.

Como rodar (na raiz de apps/api/, com .env.local preenchido):

    python scripts/ingest_examples.py

Idempotente: o id de cada point é o hash do JSON, então re-rodar sobrescreve
sem duplicar. Pontos com id antigo (cujo JSON foi deletado/editado) podem
ficar órfãos — passe --reset pra recriar a collection do zero.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env.local")

# Adiciona o pacote `app` ao path pra reaproveitar schemas/Pydantic.
sys.path.insert(0, str(ROOT))

from openai import OpenAI  # noqa: E402
from qdrant_client import QdrantClient  # noqa: E402
from qdrant_client.http import models as qm  # noqa: E402

from app.schemas import ActivityExample  # noqa: E402

DATA_DIR = ROOT / "data" / "activity_examples"
EMBED_MODEL = "text-embedding-3-small"
EMBED_DIM = 1536  # dim do text-embedding-3-small


def _embedding_text(ex: ActivityExample) -> str:
    """Texto usado pra gerar o embedding. Concatena os campos que descrevem
    semanticamente a atividade — tema, idade, intenção, conteúdo curto.
    """
    a = ex.activity
    parts = [
        f"tema: {ex.theme}",
        f"idade: {ex.ageRange} anos",
        f"tags: {', '.join(ex.tags)}" if ex.tags else "",
        f"tipo: {a.type}",
        f"título: {a.title}",
        f"objetivo: {a.objective or ''}",
        f"introdução pais: {a.parentIntro or ''}",
        f"notas: {ex.notes}" if ex.notes else "",
    ]
    return " | ".join(p for p in parts if p)


def _point_id(payload: dict) -> int:
    """Id estável por **identidade lógica** da atividade — não muda quando
    re-extraímos do mesmo PDF (mesmo que `extractedAt` ou texto editado mudem).

    Identidade:
      pdf:    (book, page, activity.id)
      manual: (theme, ageRange, activity.id)

    Sem isso, qualquer re-execução do extrator (timestamp novo) cria pontos
    duplicados no Qdrant.
    """
    activity_id = (payload.get("activity") or {}).get("id", "")
    source = payload.get("source") or {}
    if source.get("kind") == "pdf" and source.get("book") and source.get("page"):
        key = f"pdf::{source['book']}::{source['page']}::{activity_id}"
    else:
        key = f"manual::{payload.get('theme')}::{payload.get('ageRange')}::{activity_id}"
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    return int(digest[:16], 16) & ((1 << 63) - 1)


def _ensure_collection(qdrant: QdrantClient, name: str, reset: bool) -> None:
    exists = qdrant.collection_exists(name)
    if exists and reset:
        qdrant.delete_collection(name)
        exists = False
    if not exists:
        qdrant.create_collection(
            collection_name=name,
            vectors_config=qm.VectorParams(size=EMBED_DIM, distance=qm.Distance.COSINE),
        )
        # Index no payload pra filtrar por theme rápido.
        qdrant.create_payload_index(
            collection_name=name,
            field_name="theme",
            field_schema=qm.PayloadSchemaType.KEYWORD,
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Deleta a collection antes de re-ingestir (limpa órfãos).",
    )
    args = parser.parse_args()

    qdrant_url = os.environ.get("QDRANT_URL")
    qdrant_key = os.environ.get("QDRANT_API_KEY")
    openai_key = os.environ.get("OPENAI_API_KEY")
    collection = os.environ.get("QDRANT_EXAMPLES_COLLECTION", "after-school-activities")

    if not (qdrant_url and qdrant_key and openai_key):
        sys.exit(
            "Faltam env vars. Preencha QDRANT_URL, QDRANT_API_KEY e OPENAI_API_KEY em .env.local."
        )

    files = sorted(DATA_DIR.glob("*.json"))
    if not files:
        sys.exit(f"Nenhum .json em {DATA_DIR}. Crie ao menos um exemplo (ver README).")

    examples: list[ActivityExample] = []
    for fp in files:
        try:
            raw = json.loads(fp.read_text(encoding="utf-8"))
            examples.append(ActivityExample.model_validate(raw))
        except Exception as e:
            sys.exit(f"Erro lendo {fp.name}: {e}")

    print(f"Validados {len(examples)} arquivo(s). Gerando embeddings…")

    openai = OpenAI(api_key=openai_key)
    texts = [_embedding_text(ex) for ex in examples]
    resp = openai.embeddings.create(model=EMBED_MODEL, input=texts)
    vectors = [d.embedding for d in resp.data]

    qdrant = QdrantClient(url=qdrant_url, api_key=qdrant_key)
    _ensure_collection(qdrant, collection, args.reset)

    points: list[qm.PointStruct] = []
    for ex, vec in zip(examples, vectors):
        payload = ex.model_dump(mode="json")
        points.append(
            qm.PointStruct(
                id=_point_id(payload),
                vector=vec,
                payload=payload,
            )
        )

    qdrant.upsert(collection_name=collection, points=points)
    print(f"OK — {len(points)} ponto(s) inseridos em '{collection}'.")


if __name__ == "__main__":
    main()
