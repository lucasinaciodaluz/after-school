"""
Materials agent: generates printable worksheets and app-ready structured activities.

Takes activity descriptions and produces:
- Printable HTML/PDF worksheets (math exercises, handwriting, reading, etc.)
- Structured JSON for the Next.js app to render interactive activities

Generation: OpenAI (gpt-5.4-mini). Embeddings (when querying Qdrant): OpenAI.

Usage:
    # Em qdrant-scripts/.env.local: OPENAI_API_KEY, QDRANT_API_KEY
    python3.12 materials_agent.py
"""

import os
import sys
import json
import re

import yaml
from dotenv import load_dotenv
from openai import OpenAI
from weasyprint import HTML

GEN_MODEL = "gpt-5.4-mini"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_DIR = os.path.join(SCRIPT_DIR, "output")


def load_config() -> dict:
    with open(os.path.join(SCRIPT_DIR, "config.yaml")) as f:
        return yaml.safe_load(f)


# ── HTML base template ────────────────────────────────────────────────────────
BASE_HTML = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>
  @page {{
    size: A4;
    margin: 1.8cm;
    @top-center {{
      content: "";
    }}
  }}
  body {{
    font-family: Georgia, 'Palatino Linotype', 'Book Antiqua', Palatino, serif;
    color: #3b2f2f;
    line-height: 1.6;
    max-width: 780px;
    margin: 0 auto;
    background: #fffdf7;
  }}

  /* ── Ornamental border ── */
  .page-border {{
    border: 2px solid #8b7355;
    padding: 24px 28px;
    position: relative;
  }}
  .page-border::before {{
    content: "";
    position: absolute;
    top: 6px; left: 6px; right: 6px; bottom: 6px;
    border: 1px solid #c4a96a;
    pointer-events: none;
  }}

  /* ── Header ── */
  .header {{
    text-align: center;
    padding-bottom: 14px;
    margin-bottom: 20px;
    border-bottom: 1px solid #c4a96a;
  }}
  .header .ornament {{
    font-size: 18px;
    color: #c4a96a;
    letter-spacing: 8px;
    margin-bottom: 6px;
  }}
  .header h1 {{
    font-size: 22px;
    color: #5c3d2e;
    margin: 4px 0;
    font-weight: normal;
    font-style: italic;
  }}
  .header .subtitle {{
    font-size: 13px;
    color: #8b7355;
    font-variant: small-caps;
    letter-spacing: 2px;
  }}
  .header .child-info {{
    font-size: 12px;
    color: #7a6652;
    margin-top: 6px;
  }}

  /* ── Instructions (for parents) ── */
  .instructions {{
    background: #f7f0e3;
    border-left: 3px solid #c4a96a;
    padding: 10px 14px;
    margin-bottom: 20px;
    font-size: 12px;
    color: #6b5744;
    font-style: italic;
  }}

  /* ── Sections & exercises ── */
  .activity-section {{
    margin-bottom: 22px;
    page-break-inside: avoid;
  }}
  .activity-section h2 {{
    font-size: 15px;
    color: #5c3d2e;
    font-variant: small-caps;
    letter-spacing: 1.5px;
    border-bottom: 1px dotted #c4a96a;
    padding-bottom: 4px;
    margin-bottom: 12px;
  }}
  .exercise {{
    margin-bottom: 16px;
    padding: 12px 14px;
    border: 1px solid #e0d5c1;
    border-radius: 2px;
    background: #fefcf6;
  }}
  .exercise-number {{
    font-weight: bold;
    color: #8b5e3c;
    font-size: 13px;
    font-variant: small-caps;
  }}

  /* ── Writing lines ── */
  .writing-line {{
    border-bottom: 1px solid #c4a96a;
    height: 36px;
    margin: 6px 0;
  }}
  .writing-line-dotted {{
    border-bottom: 1px dashed #d4c4a8;
    height: 28px;
    margin: 4px 0;
  }}

  /* ── Math boxes ── */
  .math-box {{
    display: inline-block;
    border: 1px solid #c4a96a;
    width: 40px;
    height: 36px;
    text-align: center;
    line-height: 36px;
    margin: 4px 2px;
    font-size: 18px;
    font-family: Georgia, serif;
  }}
  .answer-box {{
    display: inline-block;
    border: 2px dashed #8b7355;
    width: 44px;
    height: 36px;
    text-align: center;
    line-height: 36px;
    margin: 4px 2px;
    font-size: 18px;
    font-family: Georgia, serif;
  }}

  /* ── Grids ── */
  .grid {{
    display: grid;
    gap: 8px;
  }}
  .grid-2 {{ grid-template-columns: 1fr 1fr; }}
  .grid-3 {{ grid-template-columns: 1fr 1fr 1fr; }}

  /* ── Trace letters ── */
  .trace-letter {{
    font-size: 60px;
    color: #ddd3c1;
    text-align: center;
    font-family: Georgia, 'Palatino Linotype', serif;
    letter-spacing: 20px;
    margin: 10px 0;
  }}

  /* ── Word bank ── */
  .word-bank {{
    background: #f7f0e3;
    border: 1px solid #d4c4a8;
    padding: 8px 14px;
    margin-bottom: 12px;
    font-size: 13px;
    font-style: italic;
  }}

  /* ── Story / drawing boxes ── */
  .story-box {{
    border: 1.5px solid #c4a96a;
    padding: 14px;
    min-height: 120px;
    margin: 8px 0;
    background: #fefcf6;
  }}
  .image-placeholder {{
    border: 2px dashed #d4c4a8;
    height: 150px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #b5a48c;
    margin: 10px 0;
    font-style: italic;
    font-size: 13px;
  }}

  /* ── Footer ── */
  .footer {{
    text-align: center;
    font-size: 10px;
    color: #b5a48c;
    margin-top: 24px;
    border-top: 1px solid #e0d5c1;
    padding-top: 8px;
    font-style: italic;
  }}

  /* ── Tables ── */
  table {{
    border-collapse: collapse;
    width: 100%;
  }}
  td, th {{
    border: 1px solid #d4c4a8;
    padding: 8px;
    text-align: center;
    font-size: 13px;
  }}
  th {{
    background: #5c3d2e;
    color: #f7f0e3;
    font-size: 12px;
    font-variant: small-caps;
    letter-spacing: 1px;
  }}

  /* ── Decorative elements ── */
  .divider {{
    text-align: center;
    color: #c4a96a;
    font-size: 14px;
    margin: 16px 0;
    letter-spacing: 6px;
  }}
  .flourish {{
    text-align: center;
    color: #c4a96a;
    font-size: 20px;
    margin: 8px 0;
  }}
</style>
</head>
<body>
<div class="page-border">
{content}
</div>
</body>
</html>"""


# ── Generate worksheet content via LLM ────────────────────────────────────────
MATERIALS_SYSTEM_PROMPT = """Você é um gerador de materiais educacionais no estilo de educação clássica.

O visual deve remeter a materiais clássicos e atemporais — como páginas de livros antigos, cadernos de caligrafia do século XIX, ou materiais do Trivium. Elegante, sóbrio e bonito.

Sua tarefa é gerar o CONTEÚDO HTML (apenas o inner content, SEM <html>, <head>, <body>, e SEM <div class="page-border"> — isso já existe no template).

Classes CSS disponíveis:
- .header (com h1 em itálico serifado, .subtitle em small-caps, .child-info)
- .header .ornament (decoração com caracteres como ❧ ✦ ❦ ☙ ※)
- .instructions (caixa sépia para orientações ao pai/mãe, em itálico)
- .activity-section (seção com h2 em small-caps)
- .exercise (caixa com fundo pergaminho)
- .exercise-number (número em small-caps marrom)
- .writing-line (linha sólida para escrita)
- .writing-line-dotted (linha pontilhada para traçar)
- .math-box (caixa com número, borda dourada)
- .answer-box (caixa pontilhada para resposta)
- .grid, .grid-2, .grid-3
- .trace-letter (letras grandes serifadas em tom claro para traçar)
- .word-bank (caixa sépia para banco de palavras)
- .story-box (caixa elegante para escrever)
- .image-placeholder (espaço para desenho com borda pontilhada)
- .divider (ornamento separador: ✦ ❧ ※)
- .flourish (ornamento decorativo maior)
- .footer (rodapé em itálico)
- table com th (fundo marrom escuro) e td

Regras:
- Gere HTML puro usando as classes acima
- SEMPRE comece com .header contendo: .ornament (ex: ❧ ✦ ❧), h1, .subtitle, .child-info
- Use .divider entre seções para separar elegantemente
- Inclua .instructions com orientações claras para o pai/mãe
- SEMPRE termine com .footer contendo "A Mente Bem Treinada" e um ornamento
- Gere exercícios concretos e variados (não genéricos)
- Para matemática: contas reais com números, problemas contextualizados
- Para escrita: palavras e frases concretas para copiar, linhas de caligrafia
- Para leitura: textos curtos reais com perguntas de compreensão
- Para ciências/história: atividades de observação, desenho, completar
- Preencha 1 página A4
- IMPORTANTE: retorne APENAS HTML, sem markdown, sem ```"""

APP_SYSTEM_PROMPT = """Você gera atividades interativas em formato JSON para um app educacional.

Retorne APENAS JSON válido (sem markdown, sem ```).

Cada atividade deve ter este formato:
{
  "type": "quiz|matching|ordering|fill_blank|drawing|tracing",
  "title": "nome da atividade",
  "instructions": "instrução para a criança",
  "items": [...],
  "metadata": {
    "area": "...",
    "difficulty": "easy|medium|hard",
    "estimated_minutes": N
  }
}

Tipos disponíveis:
- quiz: {"question": "...", "options": ["a","b","c","d"], "correct": 0}
- matching: {"pairs": [{"left": "...", "right": "..."}]}
- ordering: {"items": ["..."], "correct_order": [0,1,2]}
- fill_blank: {"sentence": "O ___ é grande", "answer": "elefante"}
- drawing: {"prompt": "Desenhe..."}
- tracing: {"content": "Aa Bb Cc", "type": "letters|words|numbers"}

Gere entre 3-5 atividades interativas para o goal dado.
Retorne um array JSON de atividades."""


def generate_worksheet_html(
    openai_client: OpenAI,
    activity: dict,
    goal: dict,
    age: int,
    child_name: str = "",
) -> str:
    user_msg = f"""## Criança
- Nome: {child_name or 'Aluno(a)'}
- Idade: {age} anos

## Goal
- Área: {goal['area']}
- Nome: {goal['name']}

## Atividade para gerar worksheet
- Nome: {activity['name']}
- Descrição: {activity['description']}
- Materiais: {activity.get('materials', 'papel e lápis')}

Gere o conteúdo HTML da worksheet."""

    response = openai_client.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "system", "content": MATERIALS_SYSTEM_PROMPT},
            {"role": "user", "content": user_msg},
        ],
        temperature=0.5,
        max_completion_tokens=3000,
    )

    content = response.choices[0].message.content.strip()
    # Clean markdown fences if present
    if content.startswith("```"):
        content = content.split("\n", 1)[1]
        content = content.rsplit("```", 1)[0]
    return BASE_HTML.format(content=content)


def generate_app_activities(
    openai_client: OpenAI,
    goal: dict,
    age: int,
) -> list[dict]:
    user_msg = f"""## Criança: {age} anos

## Goal
- Área: {goal['area']}
- Nome: {goal['name']}
- Descrição: {goal['description']}

Gere atividades interativas para o app."""

    response = openai_client.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "system", "content": APP_SYSTEM_PROMPT},
            {"role": "user", "content": user_msg},
        ],
        temperature=0.4,
        max_completion_tokens=2000,
    )

    raw = response.choices[0].message.content.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        raw = raw.rsplit("```", 1)[0]
    return json.loads(raw)


# ── Parse activities from text ────────────────────────────────────────────────
PARSE_ACTIVITIES_PROMPT = """Extraia as atividades do texto abaixo como JSON.

Retorne APENAS um array JSON válido, sem markdown, sem ```json```.

Cada atividade deve ter: name, description, duration, frequency, materials.

Texto:
{text}"""


def parse_activities(openai_client: OpenAI, activities_text: str, goal: dict) -> list[dict]:
    response = openai_client.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "user", "content": PARSE_ACTIVITIES_PROMPT.format(text=activities_text)},
        ],
        temperature=0,
        max_completion_tokens=2000,
    )
    raw = response.choices[0].message.content.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        raw = raw.rsplit("```", 1)[0]
    activities = json.loads(raw)
    for a in activities:
        a["goal"] = goal
    return activities


# ── Slugify ───────────────────────────────────────────────────────────────────
def slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[àáâã]", "a", text)
    text = re.sub(r"[éêë]", "e", text)
    text = re.sub(r"[íî]", "i", text)
    text = re.sub(r"[óôõ]", "o", text)
    text = re.sub(r"[úû]", "u", text)
    text = re.sub(r"[ç]", "c", text)
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")[:50]


# ── Main pipeline ─────────────────────────────────────────────────────────────
def generate_materials(
    openai_client: OpenAI,
    goals_with_activities: list[dict],
    age: int,
    child_name: str = "",
) -> dict:
    """
    Generate printable worksheets and app activities for each goal+activity.

    goals_with_activities: list of {"goal": {...}, "activities_text": "..."}
    """
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    results = {
        "worksheets": [],
        "app_activities": [],
    }

    for item in goals_with_activities:
        goal = item["goal"]
        activities = item["activities"]

        print(f"\n  [{goal['area']}] {goal['name']}")

        # Pick top 2 activities for worksheets (prioritize printable ones)
        printable = [a for a in activities[:2]]

        for activity in printable:
            slug = slugify(f"{goal['area']}-{activity['name']}")
            print(f"    Worksheet: {activity['name']}")

            html = generate_worksheet_html(openai_client, activity, goal, age, child_name)

            # Save HTML
            html_path = os.path.join(OUTPUT_DIR, f"{slug}.html")
            with open(html_path, "w") as f:
                f.write(html)

            # Save PDF
            pdf_path = os.path.join(OUTPUT_DIR, f"{slug}.pdf")
            HTML(string=html).write_pdf(pdf_path)

            results["worksheets"].append({
                "goal": goal["name"],
                "activity": activity["name"],
                "html": html_path,
                "pdf": pdf_path,
            })

        # Generate app activities for this goal
        print(f"    App activities: {goal['name']}")
        try:
            app_acts = generate_app_activities(openai_client, goal, age)
            for act in app_acts:
                act["goal_name"] = goal["name"]
                act["goal_area"] = goal["area"]
            results["app_activities"].extend(app_acts)
        except Exception as e:
            print(f"    WARN: app activities failed: {e}")

    # Save all app activities as JSON
    json_path = os.path.join(OUTPUT_DIR, "app_activities.json")
    with open(json_path, "w") as f:
        json.dump(results["app_activities"], f, ensure_ascii=False, indent=2)
    results["app_activities_json"] = json_path

    return results


# ── Standalone main ───────────────────────────────────────────────────────────
def main():
    """Full pipeline: roadmap -> activities -> materials."""
    import sys
    sys.path.insert(0, SCRIPT_DIR)
    from test_agent import (
        load_config, build_context, generate_roadmap,
        hybrid_search as _hs,
    )
    from activities_agent import (
        parse_goals, generate_activities_for_goal,
        hybrid_search,
    )
    from fastembed import SparseTextEmbedding
    from qdrant_client import QdrantClient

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

    # Input
    print("\n== Gerador de Materiais - A Mente Bem Treinada ==\n")
    child_name = input("Nome da criança (opcional): ").strip()
    age = int(input("Idade: "))
    print("\nDescreva o conhecimento atual:")
    current_knowledge = input("> ")

    # Step 1: Roadmap
    print("\n[1/3] Gerando roadmap...")
    context = build_context(qdrant, openai_client, bm25, cfg, age, current_knowledge)
    roadmap = generate_roadmap(openai_client, context, age, current_knowledge)

    # Step 2: Activities
    print("[2/3] Gerando atividades...")
    goals = parse_goals(openai_client, roadmap)
    goals_with_activities = []
    for goal in goals:
        query = f"{goal['area']} {goal['name']} {goal['description']} criança {age} anos"
        results = hybrid_search(qdrant, openai_client, bm25, cfg, query, top_k=5)
        ctx = "\n\n".join([pt.payload["text"] for pt in results])
        activities_text = generate_activities_for_goal(openai_client, goal, age, ctx)
        activities = parse_activities(openai_client, activities_text, goal)
        goals_with_activities.append({"goal": goal, "activities": activities})

    # Step 3: Materials
    print("[3/3] Gerando materiais...")
    results = generate_materials(openai_client, goals_with_activities, age, child_name)

    print(f"\n{'='*60}")
    print(f"Worksheets geradas: {len(results['worksheets'])}")
    for ws in results["worksheets"]:
        print(f"  - {ws['activity']}: {ws['pdf']}")
    print(f"\nAtividades para o app: {len(results['app_activities'])}")
    print(f"  JSON: {results['app_activities_json']}")
    print(f"{'='*60}")


if __name__ == "__main__":
    main()
