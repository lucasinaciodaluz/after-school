"""
Generate chapter stages for each (theme, age_band) combo, grounded in the
indexed book. Output: qdrant-scripts/output/chapters.json with shape
  { "<theme>": { "<band>": [ {title, description, durationMinutes}, ... ] } }

Usage:
    # generate everything
    python3 gen_chapters.py
    # smoke test single cell
    python3 gen_chapters.py --theme portugues --band 4-5
"""

import os
import sys
import json
import argparse

from dotenv import load_dotenv
from openai import OpenAI
from fastembed import SparseTextEmbedding
from qdrant_client import QdrantClient

# Reuse hybrid_search from activities_agent (lives in same dir).
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
from activities_agent import hybrid_search, load_config  # noqa: E402

GEN_MODEL = "gpt-5.4-mini"
OUTPUT_PATH = os.path.join(SCRIPT_DIR, "output", "chapters.json")

THEME_META = {
    "portugues": {
        "label": "Sons e letras",
        "query": "consciência fonológica, leitura inicial, escrita, sons e letras",
    },
    "matematica": {
        "label": "Números e formas",
        "query": "contagem, números, formas, padrões, matemática concreta",
    },
    "mundo": {
        "label": "O mundo perto de mim",
        "query": "natureza, animais, ciências, história, observação do cotidiano",
    },
    "arte": {
        "label": "Cores, sons e histórias",
        "query": "arte, música, desenho, dramatização, expressão criativa",
    },
}

# Same bands as packages/core/src/milestones.ts.
BANDS = [
    {"id": "0-2", "range": "0 a 24 meses", "desc": "mundo sensorial e afetivo, primeiras palavras"},
    {"id": "2-3", "range": "24 a 36 meses", "desc": "explosão de vocabulário, imaginação"},
    {"id": "3-4", "range": "36 a 48 meses", "desc": "começo do contato com letras e números, de forma lúdica"},
    {"id": "4-5", "range": "48 a 60 meses", "desc": "pré-alfabetização, consciência fonológica"},
    {"id": "5-6", "range": "60 a 72 meses", "desc": "alfabetização em construção, leitura de sílabas simples"},
    {"id": "6+", "range": "72 meses em diante", "desc": "leitura virando ferramenta, compreensão"},
]


SYSTEM_PROMPT = """Você gera trilhas de estágios para um app de educação em casa,
inspirado no livro "A Mente Bem Treinada".

Cada estágio é uma micro-atividade que um pai/mãe faz com a criança em casa, em 10 a 30 min,
usando materiais cotidianos.

Tom: acolhedor, sem jargão, sem prometer resultados, sem comparar com outras crianças.
NÃO cite o livro nem páginas. Use o contexto fornecido só como inspiração.

Os estágios devem formar uma PROGRESSÃO clara: o estágio 1 é a porta de entrada (mais simples,
mais brincadeira), os últimos pedem um pouco mais de autonomia ou complexidade."""


STAGES_TOOL = {
    "type": "function",
    "function": {
        "name": "return_stages",
        "description": "Retorna 6 estágios para a trilha desse tema/idade.",
        "parameters": {
            "type": "object",
            "properties": {
                "stages": {
                    "type": "array",
                    "minItems": 6,
                    "maxItems": 6,
                    "items": {
                        "type": "object",
                        "properties": {
                            "title": {"type": "string", "description": "Título curto e convidativo."},
                            "description": {"type": "string", "description": "1-3 frases sobre como fazer a atividade em casa."},
                            "durationMinutes": {"type": "integer", "minimum": 10, "maximum": 30},
                        },
                        "required": ["title", "description", "durationMinutes"],
                    },
                }
            },
            "required": ["stages"],
        },
    },
}


def generate_stages_for_cell(
    openai_client: OpenAI,
    qdrant: QdrantClient,
    bm25: SparseTextEmbedding,
    cfg: dict,
    theme: str,
    band: dict,
) -> list[dict]:
    theme_meta = THEME_META[theme]
    query = f"{theme_meta['query']} criança {band['range']}"
    points = hybrid_search(qdrant, openai_client, bm25, cfg, query, top_k=5)
    context = "\n\n".join(p.payload.get("text", "") for p in points)

    user_msg = f"""## Tema da trilha
{theme_meta['label']} — {theme_meta['query']}

## Faixa etária
{band['range']} ({band['desc']})

## Inspiração do livro
{context}

---

Gere 6 estágios para essa trilha, em progressão (do mais simples ao mais desafiador)."""

    resp = openai_client.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_msg},
        ],
        tools=[STAGES_TOOL],
        tool_choice={"type": "function", "function": {"name": "return_stages"}},
        max_completion_tokens=4000,
    )
    tool_call = resp.choices[0].message.tool_calls[0]
    return json.loads(tool_call.function.arguments)["stages"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--theme", help="Generate only this theme.")
    parser.add_argument("--band", help="Generate only this band id (e.g. '4-5').")
    args = parser.parse_args()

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

    # Load existing output (if any) so partial runs accumulate.
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    if os.path.exists(OUTPUT_PATH):
        with open(OUTPUT_PATH) as f:
            result = json.load(f)
    else:
        result = {}

    themes = [args.theme] if args.theme else list(THEME_META.keys())
    bands = [b for b in BANDS if b["id"] == args.band] if args.band else BANDS

    total = len(themes) * len(bands)
    i = 0
    for theme in themes:
        if theme not in result:
            result[theme] = {}
        for band in bands:
            i += 1
            print(f"[{i}/{total}] {theme} × {band['id']}...", flush=True)
            stages = generate_stages_for_cell(openai_client, qdrant, bm25, cfg, theme, band)
            result[theme][band["id"]] = stages

            # Save after each cell so we don't lose progress on failure.
            with open(OUTPUT_PATH, "w") as f:
                json.dump(result, f, ensure_ascii=False, indent=2)

    print(f"\nDone. Wrote {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
