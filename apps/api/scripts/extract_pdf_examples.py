"""Extrai atividades de um PDF (scan ou texto) usando vision LLM e gera
JSONs no schema ActivityExample em `apps/api/data/activity_examples/`.

Como rodar (na raiz de apps/api/, com .env.local preenchido):

    # estima custo sem chamar LLM (renderiza páginas só pra contar)
    python scripts/extract_pdf_examples.py \
      --pdf "data/source_pdfs/Singapore Math - Primary Mathematics 1A Textbook ...pdf" \
      --book "Singapore Math 1A" \
      --age-range "5-7" \
      --pages 5-10 \
      --dry-run

    # extrai de verdade
    python scripts/extract_pdf_examples.py \
      --pdf "data/source_pdfs/...pdf" \
      --book "Singapore Math 1A" \
      --age-range "5-7" \
      --pages 5-10 \
      --out-prefix singapore-1a

Cada página vira uma chamada vision (LLM lê a imagem da página e devolve 0..N
atividades). Cada atividade gera um JSON `{prefix}-p{NNN}-{slug}.json`.

Use `--pages` pra ir em pedaços e revisar antes de processar tudo.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

import fitz  # type: ignore[import-untyped]
from dotenv import load_dotenv
from openai import OpenAI

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env.local")
sys.path.insert(0, str(ROOT))

from app.schemas import ActivityExample, ActivitySource  # noqa: E402

OUT_DIR = ROOT / "data" / "activity_examples"
DEFAULT_MODEL = "gpt-4o-mini"
DEFAULT_DPI = 144
# Pricing aproximado (USD) por 1M tokens — só pra estimativa do --dry-run.
PRICING = {
    "gpt-4o-mini": {"in": 0.15, "out": 0.60},
    "gpt-4o": {"in": 2.50, "out": 10.00},
    "gpt-5.4-mini": {"in": 2.50, "out": 10.00},
}

SYSTEM_PROMPT = """Você é uma especialista em educação infantil analisando uma página
de um livro de matemática pra extrair atividades que possam ser adaptadas a um app
de educação em casa em português do Brasil.

Sua saída deve ser uma lista de 0 ou mais atividades. Pule a página se ela tiver só
introdução, índice, ilustração decorativa, ou conteúdo que não funcione como
atividade interativa (ex: "história do número"). NÃO invente atividades — só extraia
o que realmente está na página.

Pra cada atividade que extrair:
- Traduza/adapte os textos pra português do Brasil natural.
- Mantenha o conteúdo numérico fiel ao da página.
- Escolha o `type` que melhor representa o exercício:
  - quiz: pergunta de múltipla escolha
  - matching: ligar dois conjuntos (ex: número ↔ quantidade)
  - ordering: ordenar uma sequência
  - fill_blank: completar frase/expressão
  - tracing: traçar letras/números/palavras
  - drawing: criança desenha (usa `prompt`)
  - letters: traçado de letra/número grande (usa `content`)

REGRAS CRÍTICAS de `items` por tipo (mesma do agent principal):
- quiz:       items = [ {"question": "...", "options": ["a","b","c"], "correct": 0}, ... ]
- matching:   items = [ {"pairs": [{"left": "...", "right": "..."}, ...]} ]
- ordering:   items = [ {"items": ["a","b","c"], "correct_order": [0,1,2]} ]
- fill_blank: items = [ {"sentence": "2 + ___ = 5", "answer": "3"}, ... ]
- tracing:    items = [ {"content": "1 2 3", "type": "numbers"} ]
- drawing:    items = []   (use `prompt` no nível da atividade, string)
- letters:    items = []   (use `content` no nível da atividade, string)

Toda atividade extraída precisa de:
- `parentIntro`: 2-4 frases pra mãe/tutora introduzir a atividade pra criança.
- `objective`: 1 frase explicando a habilidade trabalhada.
- `tags`: 1-4 tags curtas com o conceito (ex: "adição", "contagem-1-10").
- `notes`: 1-2 frases livre — por que essa atividade é interessante (ex: "Exercício clássico
  de Singapore Math pra contagem com material concreto").
"""


def _tool_schema() -> dict:
    return {
        "type": "function",
        "function": {
            "name": "return_examples",
            "description": "Atividades extraídas da página. Devolva lista vazia se nada útil.",
            "parameters": {
                "type": "object",
                "properties": {
                    "activities": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "tags": {
                                    "type": "array",
                                    "items": {"type": "string"},
                                },
                                "notes": {"type": "string"},
                                "activity": {
                                    "type": "object",
                                    "properties": {
                                        "type": {
                                            "type": "string",
                                            "enum": [
                                                "quiz",
                                                "matching",
                                                "ordering",
                                                "fill_blank",
                                                "tracing",
                                                "drawing",
                                                "letters",
                                            ],
                                        },
                                        "title": {"type": "string"},
                                        "instructions": {"type": "string"},
                                        "parentIntro": {"type": "string"},
                                        "objective": {"type": "string"},
                                        "items": {
                                            "type": "array",
                                            "items": {
                                                "type": "object",
                                                "additionalProperties": True,
                                            },
                                        },
                                        "prompt": {"type": "string"},
                                        "content": {"type": "string"},
                                        "difficulty": {
                                            "type": "string",
                                            "enum": ["easy", "medium", "hard"],
                                        },
                                        "estimatedMinutes": {
                                            "type": "integer",
                                            "minimum": 3,
                                            "maximum": 20,
                                        },
                                    },
                                    "required": [
                                        "type",
                                        "title",
                                        "instructions",
                                        "parentIntro",
                                        "objective",
                                        "difficulty",
                                        "estimatedMinutes",
                                    ],
                                },
                            },
                            "required": ["tags", "notes", "activity"],
                        },
                    },
                },
                "required": ["activities"],
            },
        },
    }


def _slug(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:40] or "atividade"


def _parse_pages_arg(arg: str | None, total: int) -> list[int]:
    if not arg:
        return list(range(1, total + 1))
    out: set[int] = set()
    for piece in arg.split(","):
        piece = piece.strip()
        if "-" in piece:
            a, b = piece.split("-", 1)
            out.update(range(int(a), int(b) + 1))
        elif piece:
            out.add(int(piece))
    return sorted(p for p in out if 1 <= p <= total)


def _render_page_png(doc: "fitz.Document", page_num: int, dpi: int) -> bytes:
    page = doc.load_page(page_num - 1)  # fitz é 0-indexed
    matrix = fitz.Matrix(dpi / 72, dpi / 72)
    pix = page.get_pixmap(matrix=matrix, alpha=False)
    return pix.tobytes("png")


def _extract_page(
    openai: OpenAI,
    model: str,
    image_bytes: bytes,
    book: str,
    page_num: int,
    age_range: str,
) -> tuple[list[dict], dict]:
    """Manda a página pro vision LLM e retorna (list_of_examples, usage_stats)."""
    b64 = base64.b64encode(image_bytes).decode("ascii")
    user_text = (
        f"Página {page_num} do livro '{book}'. "
        f"Faixa etária alvo: {age_range} anos. "
        f"Extraia as atividades adaptáveis pro app."
    )
    resp = openai.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": user_text},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/png;base64,{b64}",
                            "detail": "high",
                        },
                    },
                ],
            },
        ],
        tools=[_tool_schema()],
        tool_choice={"type": "function", "function": {"name": "return_examples"}},
        max_completion_tokens=4000,
    )
    call = resp.choices[0].message.tool_calls[0]
    payload = json.loads(call.function.arguments)
    usage = {
        "in": resp.usage.prompt_tokens if resp.usage else 0,
        "out": resp.usage.completion_tokens if resp.usage else 0,
    }
    return payload.get("activities", []), usage


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", required=True, help="Caminho do PDF (relativo a apps/api/).")
    parser.add_argument("--book", required=True, help="Nome amigável (ex: 'Singapore Math 1A').")
    parser.add_argument("--age-range", required=True, help="Faixa etária 'min-max' em anos.")
    parser.add_argument("--theme", default="matematica", choices=["portugues", "matematica", "mundo", "arte"])
    parser.add_argument("--pages", default=None, help="Ex: '5-10,15,20-22'. Default: todas.")
    parser.add_argument("--out-prefix", default=None, help="Prefixo dos JSONs (default: slug do book).")
    parser.add_argument("--model", default=DEFAULT_MODEL, help=f"Modelo OpenAI vision (default {DEFAULT_MODEL}).")
    parser.add_argument("--dpi", type=int, default=DEFAULT_DPI, help=f"DPI de render (default {DEFAULT_DPI}).")
    parser.add_argument("--dry-run", action="store_true", help="Só estima custo; não chama LLM.")
    args = parser.parse_args()

    pdf_path = (ROOT / args.pdf).resolve()
    if not pdf_path.exists():
        sys.exit(f"PDF não encontrado: {pdf_path}")

    if not re.match(r"^\d+-\d+$", args.age_range):
        sys.exit(f"--age-range inválido: '{args.age_range}'. Use formato 'min-max', ex: '5-7'.")

    out_prefix = args.out_prefix or _slug(args.book)
    doc = fitz.open(pdf_path)
    pages = _parse_pages_arg(args.pages, doc.page_count)
    if not pages:
        sys.exit("Nenhuma página selecionada (range vazio?).")

    rel_pdf = pdf_path.relative_to(ROOT)
    print(f"PDF: {rel_pdf} ({doc.page_count} páginas)")
    print(f"Processando {len(pages)} página(s): {args.pages or 'todas'}")
    print(f"Modelo: {args.model} @ {args.dpi} dpi")

    if args.dry_run:
        # Renderiza só a primeira página pra ver tamanho real do input.
        sample = _render_page_png(doc, pages[0], args.dpi)
        # gpt-4o vision: high detail ~750-1500 tokens por imagem.
        approx_in_per_page = 1200
        approx_out_per_page = 1000
        price = PRICING.get(args.model, PRICING[DEFAULT_MODEL])
        total_cost = (
            len(pages) * (approx_in_per_page * price["in"] + approx_out_per_page * price["out"]) / 1_000_000
        )
        print(f"--dry-run: tamanho da imagem amostra = {len(sample)/1024:.1f} KB")
        print(f"  Estimativa: ~{approx_in_per_page} input + ~{approx_out_per_page} output tokens/página")
        print(f"  Custo aproximado: ~${total_cost:.2f} pra {len(pages)} páginas")
        return

    openai_key = os.environ.get("OPENAI_API_KEY")
    if not openai_key:
        sys.exit("OPENAI_API_KEY ausente em .env.local.")
    openai = OpenAI(api_key=openai_key)

    extracted_by = f"{args.model}@{datetime.now().strftime('%Y-%m')}"
    saved = 0
    skipped_pages = 0
    total_usage = {"in": 0, "out": 0}
    start = time.time()

    for page_num in pages:
        try:
            png = _render_page_png(doc, page_num, args.dpi)
            activities, usage = _extract_page(
                openai, args.model, png, args.book, page_num, args.age_range
            )
            total_usage["in"] += usage["in"]
            total_usage["out"] += usage["out"]
        except Exception as e:
            print(f"  p{page_num:03d}: ERRO {e}")
            continue

        if not activities:
            skipped_pages += 1
            print(f"  p{page_num:03d}: sem atividade extraível")
            continue

        for i, raw in enumerate(activities):
            # LLM ocasionalmente devolve string solta em vez do envelope esperado
            # ({tags, notes, activity}). Pula com log em vez de derrubar a run.
            if not isinstance(raw, dict):
                print(f"  p{page_num:03d}#{i}: item malformado (não-dict) — pulando")
                continue
            activity_raw = raw.get("activity")
            if not isinstance(activity_raw, dict):
                print(f"  p{page_num:03d}#{i}: 'activity' ausente/malformado — pulando")
                continue
            # LLM às vezes omite campos required; preenche defaults razoáveis
            # antes de validar pra não descartar conteúdo extraído.
            act = dict(activity_raw)
            act.setdefault("estimatedMinutes", 5)
            act.setdefault("difficulty", "easy")
            act.setdefault("instructions", "")
            act.setdefault("parentIntro", "")
            act.setdefault("objective", "")
            title = act.get("title")
            if not isinstance(title, str) or not title.strip():
                print(f"  p{page_num:03d}#{i}: sem título usável — pulando")
                continue
            act["id"] = _slug(title)
            try:
                example = ActivityExample.model_validate(
                    {
                        "theme": args.theme,
                        "ageRange": args.age_range,
                        "tags": raw.get("tags", []),
                        "notes": raw.get("notes", ""),
                        "source": ActivitySource(
                            kind="pdf",
                            book=args.book,
                            file=str(rel_pdf),
                            page=page_num,
                            extractedBy=extracted_by,
                            extractedAt=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                        ).model_dump(),
                        "activity": act,
                    }
                )
            except Exception as e:
                print(f"  p{page_num:03d}#{i}: validação falhou — {e}")
                continue
            title_slug = _slug(example.activity.title)
            out_path = OUT_DIR / f"{out_prefix}-p{page_num:03d}-{title_slug}.json"
            # se já existe (re-extração) sobrescreve.
            out_path.write_text(
                json.dumps(example.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
            saved += 1
            print(f"  p{page_num:03d}#{i}: {example.activity.title}  →  {out_path.name}")

    elapsed = time.time() - start
    price = PRICING.get(args.model, PRICING[DEFAULT_MODEL])
    cost = (total_usage["in"] * price["in"] + total_usage["out"] * price["out"]) / 1_000_000
    print()
    print(f"Resumo: {saved} atividade(s) salvas; {skipped_pages} página(s) sem extração; {elapsed:.1f}s.")
    print(f"Tokens: {total_usage['in']:,} in + {total_usage['out']:,} out  →  custo ~${cost:.3f}")
    print(f"Próximo passo: rode `python scripts/ingest_examples.py` pra indexar no Qdrant.")


if __name__ == "__main__":
    main()
