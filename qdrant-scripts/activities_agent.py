"""
Activities agent: receives a roadmap and generates concrete activities for each goal.

Queries Qdrant for specific content about each goal, then generates
practical, age-appropriate activities. Generation: OpenAI (gpt-5.4-mini).
Embeddings: OpenAI (text-embedding-3-small).

Usage:
    # Em qdrant-scripts/.env.local: OPENAI_API_KEY, QDRANT_API_KEY
    python3.12 activities_agent.py
"""

import os
import sys
import json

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
    top_k: int = 5,
) -> list[dict]:
    collection = cfg["qdrant"]["collection"]
    dense_model = cfg["embeddings"]["dense"]["model"]

    resp = openai_client.embeddings.create(model=dense_model, input=[query])
    dense_vector = resp.data[0].embedding

    sparse_result = list(bm25.embed([query]))[0]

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


# ── Parse roadmap into goals ──────────────────────────────────────────────────
PARSE_PROMPT = """Extraia todos os goals do roadmap abaixo como JSON.

Retorne APENAS um array JSON válido, sem markdown, sem ```json```, sem texto extra.

Cada goal deve ter: name, area, priority, prerequisites, description.

Roadmap:
{roadmap}"""


def parse_goals(openai_client: OpenAI, roadmap: str) -> list[dict]:
    response = openai_client.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "user", "content": PARSE_PROMPT.format(roadmap=roadmap)},
        ],
        temperature=0,
        max_completion_tokens=2000,
    )
    raw = response.choices[0].message.content.strip()
    # Clean potential markdown fences
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        raw = raw.rsplit("```", 1)[0]
    return json.loads(raw)


# ── Generate activities for a single goal ─────────────────────────────────────
ACTIVITIES_SYSTEM_PROMPT = """Você é um especialista em educação clássica baseado no livro "A Mente Bem Treinada".

Sua tarefa é gerar atividades concretas e práticas para um goal educacional de uma criança.

Regras:
- Gere entre 3 e 5 atividades por goal
- Cada atividade deve ter: nome, descrição clara do que fazer, duração estimada, frequência sugerida (diária/semanal), e materiais necessários
- As atividades devem ser adequadas à idade da criança
- Seja específico e prático — um pai/mãe deve conseguir aplicar sem dúvidas
- Use o conteúdo do livro fornecido como contexto para embasar as atividades
- NÃO cite páginas do livro"""


def generate_activities_for_goal(
    openai_client: OpenAI,
    goal: dict,
    age: int,
    context: str,
) -> str:
    user_msg = f"""## Criança
- Idade: {age} anos

## Goal
- Nome: {goal['name']}
- Área: {goal['area']}
- Prioridade: {goal['priority']}
- Pré-requisitos: {goal['prerequisites']}
- Descrição: {goal['description']}

## Contexto do Livro
{context}

---

Gere atividades concretas para este goal."""

    response = openai_client.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "system", "content": ACTIVITIES_SYSTEM_PROMPT},
            {"role": "user", "content": user_msg},
        ],
        temperature=0.4,
        max_completion_tokens=1500,
    )

    return response.choices[0].message.content


# ── Main ──────────────────────────────────────────────────────────────────────
def generate_all_activities(
    openai_client: OpenAI,
    qdrant: QdrantClient,
    bm25: SparseTextEmbedding,
    cfg: dict,
    roadmap: str,
    age: int,
) -> str:
    """Parse roadmap, search context per goal, generate activities."""

    print("  Parseando goals do roadmap...")
    goals = parse_goals(openai_client, roadmap)
    print(f"  {len(goals)} goals encontrados\n")

    all_outputs = []

    for i, goal in enumerate(goals):
        print(f"  [{i+1}/{len(goals)}] {goal['area']}: {goal['name']}")

        # Search for content specific to this goal
        query = f"{goal['area']} {goal['name']} {goal['description']} criança {age} anos"
        results = hybrid_search(qdrant, openai_client, bm25, cfg, query, top_k=5)
        context = "\n\n".join([pt.payload["text"] for pt in results])

        activities = generate_activities_for_goal(openai_client, goal, age, context)
        all_outputs.append(f"## {goal['area'].upper()}: {goal['name']}\n**Prioridade:** {goal['priority']}\n\n{activities}")

    return "\n\n---\n\n".join(all_outputs)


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
    print("\n== Gerador de Atividades - A Mente Bem Treinada ==\n")

    age = int(input("Idade da criança: "))
    print("\nCole o roadmap gerado pelo agente anterior (termine com linha vazia):")
    lines = []
    while True:
        line = input()
        if line == "":
            break
        lines.append(line)
    roadmap = "\n".join(lines)

    # ── Generate ──────────────────────────────────────────────────────────────
    print("\nGerando atividades...\n")
    result = generate_all_activities(openai_client, qdrant, bm25, cfg, roadmap, age)

    print("\n" + "=" * 60)
    print(result)
    print("=" * 60)


if __name__ == "__main__":
    main()
