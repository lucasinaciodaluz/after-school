"""Agente que gera o curriculum personalizado de uma criança.

Pipeline (1 chamada de LLM por chapter):
  child profile → 4 chamadas em paralelo (uma por tema):
     ├─ RAG no livro pelo tema + idade + nível + interesses
     └─ GPT-5.4-mini com tool-use estruturado retornando o chapter
        completo (stages + atividades + items).

Modelo: OpenAI gpt-5.4-mini (mesmo do qdrant-scripts).
"""

from __future__ import annotations

import json
import os
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor

from openai import OpenAI

from app.rag import retrieve_book_context
from app.schemas import (
    Curriculum,
    GeneratedActivity,
    GeneratedChapter,
    GeneratedStage,
    GenerateCurriculumInput,
    GenerateExtraActivityInput,
    Theme,
)
from app.utils.age import age_in_months

GEN_MODEL = "gpt-5.4-mini"

_openai: OpenAI | None = (
    OpenAI(api_key=os.environ["OPENAI_API_KEY"])
    if os.environ.get("OPENAI_API_KEY")
    else None
)

THEMES: list[Theme] = ["portugues", "matematica", "mundo", "arte"]

THEME_META: dict[Theme, dict[str, str]] = {
    "portugues": {
        "label": "Sons e letras",
        "focus": "consciência fonológica, leitura inicial, escrita, vocabulário",
    },
    "matematica": {
        "label": "Números e formas",
        "focus": "contagem, números, formas, padrões, matemática concreta com objetos",
    },
    "mundo": {
        "label": "O mundo perto de mim",
        "focus": "natureza, animais, ciências, história, observação do cotidiano",
    },
    "arte": {
        "label": "Cores, sons e histórias",
        "focus": "arte, música, desenho, dramatização, expressão criativa",
    },
}


def _slug(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:50]


SYSTEM_PROMPT = """Você é uma especialista em educação infantil que monta trilhas
para um app de educação em casa, inspirada no livro "A Mente Bem Treinada"
(Susan Wise Bauer & Jessie Wise).

A mãe acabou de cadastrar a criança. Você vai gerar UM chapter (trilha temática)
personalizado: 5 a 7 stages em ordem de dificuldade crescente, cada stage com 2 a 3
atividades interativas concretas.

Princípios:
- Tom acolhedor, sem jargão pedagógico, sem prometer resultados.
- Idade, nível e interesses da criança definem o nível inicial e o ritmo.
- Use o contexto do livro como inspiração — NUNCA cite o livro ou páginas.
- Atividades curtas (3-15 min), variando entre os 7 tipos de player disponíveis.

Toda atividade deve ter:
- `parentIntro`: 2-4 frases falando DIRETO com a mãe/tutora, em tom de conversa, com
  o que dizer pra criança antes da atividade ("Convide a criança pra...", "Mostre que...").
  Sem jargão pedagógico. Sem citar o livro.
- `objective`: 1 frase explicando para a mãe/tutora qual habilidade/conceito a criança
  está trabalhando (ex: "Reconhecer o som inicial das palavras."). Direto, sem jargão.

REGRA CRÍTICA sobre o campo `items` (array) — siga EXATAMENTE o shape por tipo:
- quiz:       items = [ {"question": "...", "options": ["a","b","c"], "correct": 0}, ... ]  (3-5 perguntas)
- matching:   items = [ {"pairs": [{"left": "...", "right": "..."}, ...]} ]   (3-5 pares dentro do único objeto)
- ordering:   items = [ {"items": ["a","b","c"], "correct_order": [0,1,2]}, ... ]   (1-3 sequências)
- fill_blank: items = [ {"sentence": "O ___ voa.", "answer": "pato"}, ... ]   (3-5 frases)
- tracing:    items = [ {"content": "casa pato bola", "type": "words"} ]   (UM item)
- drawing:    items = []   (use o campo `prompt` no nível da atividade)
- letters:    items = []   (use o campo `content` no nível da atividade)

NUNCA coloque dicts/arrays em `content` ou `prompt` — eles são SEMPRE strings.
`content` só é usado em letters; `prompt` só em drawing. Caso contrário, omita."""

USER_TEMPLATE = """## Perfil da criança
- Nome: {name}
- Idade: {months} meses ({years} anos)
- Nível autodeclarado: {level}
- Interesses: {interests}

## Tema desta trilha
{theme_label} — {theme_focus}

## Contexto do livro (use como inspiração; não cite)
{context}

---

Gere o chapter completo para essa criança, neste tema. Lembre-se:
- 5 a 7 stages em progressão clara.
- 2 a 3 atividades por stage, com tipos variados (quiz, matching, ordering,
  fill_blank, tracing, drawing, letters).
- Items consistentes com o tipo (ex: quiz com question/options/correct;
  matching com pairs left/right).
- IDs em slug (ex: 'sons-iniciais', 'quiz-rimas').
- Conteúdo em português do Brasil."""


def _chapter_tool_schema() -> dict:
    # Loose item schema (additionalProperties true) — diferentes tipos têm
    # shapes diferentes e queremos flexibilidade.
    return {
        "type": "function",
        "function": {
            "name": "return_chapter",
            "description": "Retorna um chapter completo (stages + atividades) personalizado para a criança.",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "stages": {
                        "type": "array",
                        "minItems": 5,
                        "maxItems": 7,
                        "items": {
                            "type": "object",
                            "properties": {
                                "id": {"type": "string"},
                                "title": {"type": "string"},
                                "description": {"type": "string"},
                                "durationMinutes": {"type": "integer", "minimum": 10, "maximum": 30},
                                "activities": {
                                    "type": "array",
                                    "minItems": 2,
                                    "maxItems": 3,
                                    "items": {
                                        "type": "object",
                                        "properties": {
                                            "id": {"type": "string"},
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
                                            "parentIntro": {
                                                "type": "string",
                                                "description": "Roteiro curto (2-4 frases) para a mãe/tutora introduzir a atividade para a criança.",
                                            },
                                            "objective": {
                                                "type": "string",
                                                "description": "1 frase com a habilidade/conceito trabalhada — para a mãe/tutora.",
                                            },
                                            "items": {
                                                "type": "array",
                                                "items": {"type": "object", "additionalProperties": True},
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
                                            "id",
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
                            },
                            "required": ["id", "title", "description", "durationMinutes", "activities"],
                        },
                    },
                },
                "required": ["title", "description", "stages"],
            },
        },
    }


def _normalize_activity(a: dict) -> None:
    """Conserta saídas do LLM que confundem `items`/`content`/`prompt`.

    Sintomas observados:
    - `content` contendo um dict (pairs/quiz items) em vez de string.
    - `items` vazio e dados de fato em `pairs`/`question` no root da atividade.
    """
    a.setdefault("items", [])

    # If content is not a string, push it into items and clear.
    content = a.get("content")
    if content is not None and not isinstance(content, str):
        if not a["items"]:
            a["items"] = [content] if isinstance(content, dict) else list(content)
        a["content"] = None
    elif a.get("type") != "letters" and isinstance(content, str) and content.strip() == "":
        a["content"] = None

    # If prompt is not a string, drop it.
    prompt = a.get("prompt")
    if prompt is not None and not isinstance(prompt, str):
        a["prompt"] = None

    # Root-level extras (pairs/question/sentence/correct_order) → items[0].
    type_ = a.get("type")
    if not a["items"]:
        if type_ == "matching" and "pairs" in a:
            a["items"] = [{"pairs": a.pop("pairs")}]
        elif type_ == "quiz" and "question" in a and "options" in a:
            a["items"] = [
                {
                    "question": a.pop("question"),
                    "options": a.pop("options"),
                    "correct": a.pop("correct", 0),
                }
            ]
        elif type_ == "fill_blank" and "sentence" in a and "answer" in a:
            a["items"] = [{"sentence": a.pop("sentence"), "answer": a.pop("answer")}]
        elif type_ == "ordering" and "correct_order" in a:
            a["items"] = [{"items": a.get("items_list", []), "correct_order": a.pop("correct_order")}]


def _build_rag_query(theme: Theme, months: int, level: str, interests: list[str]) -> str:
    meta = THEME_META[theme]
    parts = [
        f"criança {months // 12} anos",
        meta["focus"],
    ]
    if level:
        parts.append(f"nível: {level}")
    if interests:
        parts.append(f"interesses: {', '.join(interests)}")
    return " — ".join(parts)


def _generate_chapter(theme: Theme, inp: GenerateCurriculumInput) -> GeneratedChapter:
    if _openai is None:
        raise RuntimeError("OPENAI_API_KEY ausente — curriculum precisa do gpt-5.4-mini.")

    child = inp.child
    months = age_in_months(child.birthDate)
    meta = THEME_META[theme]

    context = retrieve_book_context(
        _build_rag_query(theme, months, child.level, child.interests),
        top_k=6,
    )
    user_msg = USER_TEMPLATE.format(
        name=child.name,
        months=months,
        years=months // 12,
        level=child.level or "não informado",
        interests=", ".join(child.interests) if child.interests else "ainda não mapeados",
        theme_label=meta["label"],
        theme_focus=meta["focus"],
        context=context or "(sem contexto adicional)",
    )

    messages: list[dict] = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_msg},
    ]

    def _call(msgs: list[dict]) -> dict:
        resp = _openai.chat.completions.create(
            model=GEN_MODEL,
            messages=msgs,
            tools=[_chapter_tool_schema()],
            tool_choice={"type": "function", "function": {"name": "return_chapter"}},
            max_completion_tokens=16000,
        )
        call = resp.choices[0].message.tool_calls[0]
        return json.loads(call.function.arguments)

    payload = _call(messages)
    stages_raw = payload.get("stages", [])
    if len(stages_raw) < 5:
        messages.append(
            {
                "role": "user",
                "content": (
                    f"Você retornou apenas {len(stages_raw)} stage(s). "
                    "Refaça a chamada retornando entre 5 e 7 stages em progressão clara, "
                    "cada um com 2 a 3 atividades. NUNCA menos de 5."
                ),
            }
        )
        payload = _call(messages)
        stages_raw = payload.get("stages", [])
    stages: list[GeneratedStage] = []
    for i, s in enumerate(stages_raw):
        s["order"] = i
        # Ensure stage id is unique within chapter even if model returned dups.
        s["id"] = s.get("id") or _slug(s.get("title", f"stage-{i}"))
        for j, a in enumerate(s.get("activities", [])):
            a["id"] = a.get("id") or _slug(a.get("title", f"activity-{i}-{j}"))
            _normalize_activity(a)
        stages.append(GeneratedStage.model_validate(s))

    return GeneratedChapter(
        id=f"{child.id}__{theme}",
        theme=theme,
        title=payload["title"],
        description=payload["description"],
        stages=stages,
    )


def generate_curriculum(inp: GenerateCurriculumInput) -> Curriculum:
    # 4 chapters em paralelo: cada um é independente, ~30-60s por chamada.
    with ThreadPoolExecutor(max_workers=4) as pool:
        chapters = list(pool.map(lambda t: _generate_chapter(t, inp), THEMES))
    return Curriculum(childId=inp.child.id, chapters=chapters)


# ── Geração de atividade extra (sob demanda, dentro de um stage) ─────────────

_EXTRA_SYSTEM = """Você é uma educadora infantil gerando UMA atividade extra para
um stage já existente de uma trilha. A mãe pediu mais uma atividade pra criança
fazer dentro dessa etapa.

A atividade deve:
- Estar 100% alinhada ao TÍTULO e DESCRIÇÃO do stage (mesmo tema/habilidade).
- Ser DIFERENTE das atividades existentes (não repetir título; preferir um tipo
  diferente quando possível).
- Seguir as mesmas regras de shape de `items` por tipo (ver instruções abaixo).
- Incluir `parentIntro` (2-4 frases pra mãe/tutora) e `objective` (1 frase).
"""


_EXTRA_USER_TEMPLATE = """## Criança
- Nome: {name}
- Idade: {months} meses ({years} anos)
- Nível: {level}
- Interesses: {interests}

## Stage
- Tema: {theme_label}
- Título: {stage_title}
- Descrição: {stage_description}

## Atividades já existentes neste stage
- Tipos já usados: {existing_types}
- Títulos já usados: {existing_titles}

## Contexto do livro
{context}

---

Gere UMA nova atividade pra esta etapa, diferente das existentes."""


def _extra_activity_tool_schema() -> dict:
    return {
        "type": "function",
        "function": {
            "name": "return_activity",
            "description": "Retorna UMA atividade extra alinhada ao stage.",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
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
                        "items": {"type": "object", "additionalProperties": True},
                    },
                    "prompt": {"type": "string"},
                    "content": {"type": "string"},
                    "difficulty": {
                        "type": "string",
                        "enum": ["easy", "medium", "hard"],
                    },
                    "estimatedMinutes": {"type": "integer", "minimum": 3, "maximum": 20},
                },
                "required": [
                    "id",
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
    }


# Mesma regra crítica de items por tipo — reaproveitada do SYSTEM_PROMPT.
_ITEM_RULES = """REGRA CRÍTICA sobre `items` (siga EXATAMENTE o shape):
- quiz:       items = [ {"question": "...", "options": [...], "correct": 0} ]
- matching:   items = [ {"pairs": [{"left": "...", "right": "..."}]} ]
- ordering:   items = [ {"items": ["..."], "correct_order": [0,1,2]} ]
- fill_blank: items = [ {"sentence": "O ___", "answer": "..."} ]
- tracing:    items = [ {"content": "...", "type": "words"|"letters"|"numbers"} ]
- drawing:    items = []  (use `prompt` no nível da atividade, string)
- letters:    items = []  (use `content` no nível da atividade, string)
"""


def generate_extra_activity(inp: GenerateExtraActivityInput) -> GeneratedActivity:
    if _openai is None:
        raise RuntimeError("OPENAI_API_KEY ausente — extra-activity precisa do gpt-5.4-mini.")

    child = inp.child
    months = age_in_months(child.birthDate)
    meta = THEME_META[inp.theme]

    context = retrieve_book_context(
        _build_rag_query(inp.theme, months, child.level, child.interests),
        top_k=4,
    )
    user_msg = _EXTRA_USER_TEMPLATE.format(
        name=child.name,
        months=months,
        years=months // 12,
        level=child.level or "não informado",
        interests=", ".join(child.interests) if child.interests else "ainda não mapeados",
        theme_label=meta["label"],
        stage_title=inp.stageTitle,
        stage_description=inp.stageDescription,
        existing_types=", ".join(inp.existingTypes) if inp.existingTypes else "(nenhuma ainda)",
        existing_titles=", ".join(inp.existingTitles) if inp.existingTitles else "(nenhuma ainda)",
        context=context or "(sem contexto adicional)",
    )

    resp = _openai.chat.completions.create(
        model=GEN_MODEL,
        messages=[
            {"role": "system", "content": _EXTRA_SYSTEM + "\n\n" + _ITEM_RULES},
            {"role": "user", "content": user_msg},
        ],
        tools=[_extra_activity_tool_schema()],
        tool_choice={"type": "function", "function": {"name": "return_activity"}},
        max_completion_tokens=2000,
    )
    call = resp.choices[0].message.tool_calls[0]
    a = json.loads(call.function.arguments)
    a["id"] = a.get("id") or _slug(a.get("title", "activity"))
    _normalize_activity(a)
    return GeneratedActivity.model_validate(a)
