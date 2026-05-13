"""
Test agent: generates a learning roadmap for a child based on the indexed book.

Embeddings: OpenAI (text-embedding-3-small). Generation: OpenAI (gpt-5.4-mini).

Usage:
    # Em qdrant-scripts/.env.local: OPENAI_API_KEY, QDRANT_API_KEY
    python3.12 test_agent.py
"""

import os
import sys

import yaml
from dotenv import load_dotenv
from openai import OpenAI
from fastembed import SparseTextEmbedding
from qdrant_client import QdrantClient, models

GEN_MODEL = "gpt-5.4-mini"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))


def load_config() -> dict:
    with open(os.path.join(SCRIPT_DIR, "config.yaml")) as f:
        return yaml.safe_load(f)


# ── Hybrid search ─────────────────────────────────────────────────────────────
def hybrid_search(
    qdrant: QdrantClient,
    openai_client: OpenAI,
    bm25: SparseTextEmbedding,
    cfg: dict,
    query: str,
    top_k: int = 10,
) -> list[dict]:
    """Run hybrid search (dense + sparse) with RRF fusion."""
    collection = cfg["qdrant"]["collection"]
    dense_model = cfg["embeddings"]["dense"]["model"]

    # Dense embedding
    resp = openai_client.embeddings.create(model=dense_model, input=[query])
    dense_vector = resp.data[0].embedding

    # Sparse embedding
    sparse_result = list(bm25.embed([query]))[0]

    # Hybrid query with RRF
    results = qdrant.query_points(
        collection_name=collection,
        prefetch=[
            models.Prefetch(
                query=dense_vector,
                using="dense",
                limit=top_k * 2,
            ),
            models.Prefetch(
                query=models.SparseVector(
                    indices=sparse_result.indices.tolist(),
                    values=sparse_result.values.tolist(),
                ),
                using="sparse",
                limit=top_k * 2,
            ),
        ],
        query=models.FusionQuery(fusion=models.Fusion.RRF),
        limit=top_k,
        with_payload=True,
    )

    return results.points


def fetch_neighbors(qdrant: QdrantClient, collection: str, point) -> str:
    """Fetch prev/next chunks for extra context."""
    payload = point.payload
    neighbor_ids = []
    if payload.get("prev_chunk_id") is not None:
        neighbor_ids.append(payload["prev_chunk_id"])
    if payload.get("next_chunk_id") is not None:
        neighbor_ids.append(payload["next_chunk_id"])

    if not neighbor_ids:
        return ""

    neighbors = qdrant.retrieve(
        collection_name=collection,
        ids=neighbor_ids,
        with_payload=True,
    )

    extra = []
    for n in neighbors:
        extra.append(n.payload.get("text", ""))
    return "\n...\n".join(extra)


# ── Build context ─────────────────────────────────────────────────────────────
def build_context(
    qdrant: QdrantClient,
    openai_client: OpenAI,
    bm25: SparseTextEmbedding,
    cfg: dict,
    age: int,
    current_knowledge: str,
) -> str:
    """Search for relevant content and build context with neighbor expansion."""
    queries = [
        f"criança {age} anos educação clássica objetivos",
        f"o que ensinar criança {age} anos currículo",
        f"habilidades esperadas {age} anos leitura escrita matemática",
        current_knowledge,
    ]

    all_points = {}
    for q in queries:
        results = hybrid_search(qdrant, openai_client, bm25, cfg, q, top_k=5)
        for pt in results:
            if pt.id not in all_points:
                all_points[pt.id] = pt

    # Build context with neighbor expansion for top results
    collection = cfg["qdrant"]["collection"]
    context_parts = []
    for pt in list(all_points.values())[:12]:
        p = pt.payload
        header = f"[Página {p['page']} | {p['chapter']}]"
        text = p["text"]
        neighbors = fetch_neighbors(qdrant, collection, pt)
        if neighbors:
            text = f"{text}\n[Contexto expandido]\n{neighbors}"
        context_parts.append(f"{header}\n{text}")

    return "\n\n---\n\n".join(context_parts)


# ── Generate roadmap ──────────────────────────────────────────────────────────
SYSTEM_PROMPT = """Você é um especialista em educação clássica baseado no livro "A Mente Bem Treinada" de Susan Wise Bauer e Jessie Wise.

Sua tarefa é criar um roadmap educacional personalizado para uma criança, baseado EXCLUSIVAMENTE no conteúdo do livro fornecido como contexto.

O roadmap deve:
1. Identificar em qual estágio do Trivium a criança se encontra (Gramática, Lógica ou Retórica)
2. Listar os objetivos/goals organizados por área (leitura, escrita, matemática, ciências, história, etc.)
3. Para cada objetivo, indicar prioridade (alta, média, baixa)
4. Definir uma sequência clara de estágios com pré-requisitos
5. Ser prático e acionável

IMPORTANTE:
- NÃO cite páginas do livro.
- O output será consumido por outro agente que vai gerar atividades concretas para cada goal.
- Seja claro e estruturado: cada goal deve ter nome, área, prioridade, pré-requisitos e descrição do que a criança precisa dominar."""


def generate_roadmap(
    openai_client: OpenAI,
    context: str,
    age: int,
    current_knowledge: str,
) -> str:
    user_message = f"""## Perfil da Criança
- **Idade:** {age} anos
- **Conhecimento atual:** {current_knowledge}

## Contexto do Livro
{context}

---

Com base no contexto acima, crie um roadmap educacional detalhado para essa criança.
Quais são os próximos objetivos e metas que ela deveria atingir? Organize como um mapa de goals."""

    response = openai_client.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_message},
        ],
        temperature=0.3,
        max_completion_tokens=4000,
    )

    return response.choices[0].message.content


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    load_dotenv(os.path.join(SCRIPT_DIR, ".env.local"))
    cfg = load_config()

    for key in ("OPENAI_API_KEY", "QDRANT_API_KEY"):
        if not os.environ.get(key):
            print(f"ERROR: Set {key} in qdrant-scripts/.env.local")
            sys.exit(1)

    print("Initializing...")
    openai_client = OpenAI(api_key=os.environ["OPENAI_API_KEY"])
    qdrant = QdrantClient(url=cfg["qdrant"]["url"], api_key=os.environ["QDRANT_API_KEY"])
    bm25 = SparseTextEmbedding(
        model_name=cfg["embeddings"]["sparse"]["model"],
        language=cfg["embeddings"]["sparse"]["language"],
    )

    # ── Input ─────────────────────────────────────────────────────────────────
    print("\n== Roadmap Educacional - A Mente Bem Treinada ==\n")

    age = int(input("Idade da criança: "))
    print("\nDescreva o conhecimento atual da criança")
    print("(ex: sabe ler palavras simples, conta até 20, conhece as cores)")
    current_knowledge = input("> ")

    # ── Search & Generate ─────────────────────────────────────────────────────
    print("\nBuscando conteúdo relevante no livro...")
    context = build_context(qdrant, openai_client, bm25, cfg, age, current_knowledge)

    print(f"Contexto: {len(context)} chars de {len(context.split('---'))} trechos")
    print("Gerando roadmap...\n")

    roadmap = generate_roadmap(openai_client, context, age, current_knowledge)

    print("=" * 60)
    print(roadmap)
    print("=" * 60)


if __name__ == "__main__":
    main()
