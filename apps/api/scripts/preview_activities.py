"""Gera N atividades via o agent (já com few-shot do Qdrant) e renderiza
cada uma como PDF em `apps/api/data/preview/`. Pra você revisar visualmente
se o few-shot melhorou a qualidade.

Como rodar (em apps/api/, com .env.local preenchido):

    python scripts/preview_activities.py
    python scripts/preview_activities.py --theme matematica --age-years 6 --count 4
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date, timedelta
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env.local")
sys.path.insert(0, str(ROOT))

from app.agents.curriculum import generate_extra_activity  # noqa: E402
from app.pdf import render_activity_pdf  # noqa: E402
from app.schemas import (  # noqa: E402
    Child,
    GenerateExtraActivityInput,
)

OUT_DIR = ROOT / "data" / "preview"

# Stages que vamos pedir pro agent gerar atividade extra. Cobre conceitos
# diferentes dentro do tema pra ver variedade de output.
STAGES_BY_THEME: dict[str, list[dict]] = {
    "matematica": [
        {
            "id": "contagem-1-10",
            "title": "Contagem até 10",
            "description": "A criança conta objetos do cotidiano, relacionando quantidade ao símbolo numérico.",
        },
        {
            "id": "soma-ate-5",
            "title": "Somando até 5",
            "description": "A criança trabalha somas simples com resultados até 5, usando material concreto pra apoiar.",
        },
        {
            "id": "mais-menos",
            "title": "Mais e menos",
            "description": "A criança compara quantidades em dois conjuntos e identifica qual tem mais ou menos.",
        },
        {
            "id": "padroes-simples",
            "title": "Padrões simples",
            "description": "A criança reconhece e completa sequências/padrões com cores, formas ou números.",
        },
    ],
    "portugues": [
        {
            "id": "sons-iniciais",
            "title": "Sons iniciais",
            "description": "A criança identifica o som inicial de palavras simples do cotidiano.",
        },
    ],
}


def _birth_date_for_years(years: int) -> str:
    """Devolve uma data de nascimento ISO pra criança com ~N anos."""
    today = date.today()
    # ~365.25 dias por ano
    born = today - timedelta(days=int(years * 365.25))
    return born.isoformat()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--theme", default="matematica", choices=["portugues", "matematica", "mundo", "arte"])
    parser.add_argument("--age-years", type=int, default=6, help="Idade da criança fictícia (anos).")
    parser.add_argument("--child-name", default="Lia", help="Nome usado nos prompts e na capa do PDF.")
    parser.add_argument("--count", type=int, default=4, help="Quantas atividades gerar (1 por stage; cai a count se faltar stage).")
    args = parser.parse_args()

    stages = STAGES_BY_THEME.get(args.theme, [])
    if not stages:
        sys.exit(f"Sem stages cadastrados pro tema '{args.theme}' no preview. Adicione em STAGES_BY_THEME.")
    stages = stages[: args.count]

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    child = Child(
        id="preview-child",
        name=args.child_name,
        birthDate=_birth_date_for_years(args.age_years),
        interests=["animais", "comida"],
        level="explorando",
    )

    print(f"Gerando {len(stages)} atividade(s) — tema={args.theme}, idade={args.age_years}a")

    for stage in stages:
        print(f"  • {stage['title']}…", end="", flush=True)
        inp = GenerateExtraActivityInput(
            child=child,
            theme=args.theme,
            stageId=stage["id"],
            stageTitle=stage["title"],
            stageDescription=stage["description"],
            existingTypes=[],
            existingTitles=[],
        )
        try:
            activity = generate_extra_activity(inp)
        except Exception as e:
            print(f" ERRO: {e}")
            continue

        # Salva JSON pra debug
        json_path = OUT_DIR / f"{args.theme}-{stage['id']}.json"
        json_path.write_text(
            json.dumps(activity.model_dump(mode="json"), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        # Renderiza PDF
        try:
            pdf_bytes = render_activity_pdf(
                activity,
                chapter_title=f"Preview — {args.theme}",
                stage_title=stage["title"],
                child_name=args.child_name,
            )
        except Exception as e:
            print(f" PDF falhou: {e}")
            continue
        pdf_path = OUT_DIR / f"{args.theme}-{stage['id']}.pdf"
        pdf_path.write_bytes(pdf_bytes)
        print(f"  →  {pdf_path.name} ({activity.type}, {activity.estimatedMinutes}min)")

    print()
    print(f"Pronto. Abra: {OUT_DIR}")


if __name__ == "__main__":
    main()
