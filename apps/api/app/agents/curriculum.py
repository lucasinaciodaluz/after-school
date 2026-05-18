"""Agente que gera o curriculum personalizado de uma criança.

Pipeline (1 chamada de LLM por chapter):
  child profile → 4 chamadas em paralelo (uma por tema):
     ├─ RAG no livro pelo tema + idade + nível + interesses
     └─ LLM com tool-use estruturado retornando o chapter
        completo (stages + atividades + items).

Provedores:
  - Primário: OpenAI gpt-5.4-mini.
  - Fallback: Anthropic claude-sonnet-4-6 — usado em qualquer exceção da OpenAI
    (5xx, rate limit, conexão, timeout do SDK, tool-call vazio). Configurar pelo
    menos uma das duas chaves é suficiente; com as duas, ganha-se resiliência.
"""

from __future__ import annotations

import json
import os
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor

import anthropic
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
ANTHROPIC_MODEL = "claude-sonnet-4-6"

_openai: OpenAI | None = (
    OpenAI(api_key=os.environ["OPENAI_API_KEY"])
    if os.environ.get("OPENAI_API_KEY")
    else None
)

_anthropic: anthropic.Anthropic | None = (
    anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    if os.environ.get("ANTHROPIC_API_KEY")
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


_CHAPTER_TOOL_NAME = "return_chapter"
_CHAPTER_TOOL_DESC = (
    "Retorna um chapter completo (stages + atividades) personalizado para a criança."
)


def _chapter_input_schema() -> dict:
    """JSON Schema do payload de chapter — compartilhado entre os providers.

    Loose item schema (additionalProperties true) — diferentes tipos têm
    shapes diferentes e queremos flexibilidade.
    """
    return {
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
    }


def _chapter_tool_openai() -> dict:
    return {
        "type": "function",
        "function": {
            "name": _CHAPTER_TOOL_NAME,
            "description": _CHAPTER_TOOL_DESC,
            "parameters": _chapter_input_schema(),
        },
    }


def _chapter_tool_anthropic() -> dict:
    return {
        "name": _CHAPTER_TOOL_NAME,
        "description": _CHAPTER_TOOL_DESC,
        "input_schema": _chapter_input_schema(),
    }


def _to_anthropic_messages(messages: list[dict]) -> tuple[str, list[dict]]:
    """Converte messages OpenAI-style → (system, messages) Anthropic-style.

    Extrai system para fora e colapsa mensagens consecutivas do mesmo role
    (Anthropic exige alternância de user/assistant).
    """
    system = ""
    out: list[dict] = []
    for m in messages:
        role = m["role"]
        content = m["content"]
        if role == "system":
            system = system + "\n\n" + content if system else content
            continue
        if out and out[-1]["role"] == role:
            out[-1]["content"] += "\n\n" + content
        else:
            out.append({"role": role, "content": content})
    return system, out


def _call_openai_chapter(messages: list[dict]) -> dict:
    assert _openai is not None
    resp = _openai.chat.completions.create(
        model=GEN_MODEL,
        messages=messages,
        tools=[_chapter_tool_openai()],
        tool_choice={"type": "function", "function": {"name": _CHAPTER_TOOL_NAME}},
        # 32000 dá folga sobre o pico observado em prod (~17K tokens / 51KB JSON
        # que causava truncamento com cap em 16000).
        max_completion_tokens=32000,
    )
    choice = resp.choices[0]
    if choice.finish_reason == "length":
        raise ValueError(
            "OpenAI truncou em finish_reason=length — tool args provavelmente "
            "incompletos por estouro de max_completion_tokens."
        )
    call = choice.message.tool_calls[0]
    return json.loads(call.function.arguments)


def _call_anthropic_chapter(messages: list[dict]) -> dict:
    assert _anthropic is not None
    system, anth_messages = _to_anthropic_messages(messages)
    msg = _anthropic.messages.create(
        model=ANTHROPIC_MODEL,
        # Mesma folga que o OpenAI — chapter completo cabe em ~17K tokens reais.
        max_tokens=32000,
        system=system,
        messages=anth_messages,
        tools=[_chapter_tool_anthropic()],
        tool_choice={"type": "tool", "name": _CHAPTER_TOOL_NAME},
    )
    for block in msg.content:
        if block.type == "tool_use" and block.name == _CHAPTER_TOOL_NAME:
            return dict(block.input)
    raise ValueError("Anthropic não retornou tool_use estruturado.")


def _call_chapter(messages: list[dict]) -> dict:
    """OpenAI com fallback automático pra Anthropic.

    OpenAI é o caminho primário; qualquer exceção (rate limit, 5xx, erro de
    conexão, timeout do SDK, tool-call vazio) faz cair pra Anthropic. Se a
    OpenAI não estiver configurada, vai direto pra Anthropic.
    """
    if _openai is not None:
        try:
            return _call_openai_chapter(messages)
        except Exception as e:
            print(
                f"[curriculum] OpenAI falhou ({type(e).__name__}: {e}); "
                "caindo pra Anthropic.",
                flush=True,
            )
    if _anthropic is None:
        raise RuntimeError(
            "Sem provedor disponível: OpenAI falhou e ANTHROPIC_API_KEY não está configurada."
        )
    return _call_anthropic_chapter(messages)


def _coerce_chapter_payload(payload: object) -> dict:
    """Saneia payload do LLM antes da validação Pydantic.

    Tool-use no Anthropic não força o input_schema de forma estrita e a OpenAI
    raramente trunca a JSON — os dois jeitos quebram o shape esperado:
    - stages como lista de strings (observado em prod com Anthropic)
    - activities mistas (strings + dicts)
    - payload não-dict no topo

    Filtra só o que é dict-shaped pra não estourar TypeError nos acessos por
    chave em `_generate_chapter`. Se sobrar menos de 5 stages, o retry-com-dica
    em `_generate_chapter` cuida.
    """
    if not isinstance(payload, dict):
        return {"title": "", "description": "", "stages": []}
    raw_stages = payload.get("stages")
    if not isinstance(raw_stages, list):
        payload["stages"] = []
        return payload
    cleaned: list[dict] = []
    for s in raw_stages:
        if not isinstance(s, dict):
            continue
        acts = s.get("activities")
        if isinstance(acts, list):
            s["activities"] = [a for a in acts if isinstance(a, dict)]
        else:
            s["activities"] = []
        cleaned.append(s)
    payload["stages"] = cleaned
    return payload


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
    if _openai is None and _anthropic is None:
        raise RuntimeError(
            "Nenhum provedor LLM configurado — defina OPENAI_API_KEY e/ou ANTHROPIC_API_KEY."
        )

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

    payload = _coerce_chapter_payload(_call_chapter(messages))
    stages_raw = payload["stages"]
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
        payload = _coerce_chapter_payload(_call_chapter(messages))
        stages_raw = payload["stages"]
    # LLMs ignoram com frequência o `maxItems` do tool schema. Cortar antes da
    # validação Pydantic é mais barato que pedir retry do chapter inteiro.
    stages_raw = stages_raw[:7]
    stages: list[GeneratedStage] = []
    for i, s in enumerate(stages_raw):
        s["order"] = i
        # Ensure stage id is unique within chapter even if model returned dups.
        s["id"] = s.get("id") or _slug(s.get("title", f"stage-{i}"))
        s["activities"] = s.get("activities", [])[:3]
        for j, a in enumerate(s["activities"]):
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


_EXTRA_TOOL_NAME = "return_activity"
_EXTRA_TOOL_DESC = "Retorna UMA atividade extra alinhada ao stage."


def _extra_input_schema() -> dict:
    return {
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
    }


def _extra_tool_openai() -> dict:
    return {
        "type": "function",
        "function": {
            "name": _EXTRA_TOOL_NAME,
            "description": _EXTRA_TOOL_DESC,
            "parameters": _extra_input_schema(),
        },
    }


def _extra_tool_anthropic() -> dict:
    return {
        "name": _EXTRA_TOOL_NAME,
        "description": _EXTRA_TOOL_DESC,
        "input_schema": _extra_input_schema(),
    }


def _call_openai_extra(messages: list[dict]) -> dict:
    assert _openai is not None
    resp = _openai.chat.completions.create(
        model=GEN_MODEL,
        messages=messages,
        tools=[_extra_tool_openai()],
        tool_choice={"type": "function", "function": {"name": _EXTRA_TOOL_NAME}},
        max_completion_tokens=2000,
    )
    choice = resp.choices[0]
    if choice.finish_reason == "length":
        raise ValueError(
            "OpenAI truncou em finish_reason=length — tool args provavelmente "
            "incompletos por estouro de max_completion_tokens."
        )
    call = choice.message.tool_calls[0]
    return json.loads(call.function.arguments)


def _call_anthropic_extra(messages: list[dict]) -> dict:
    assert _anthropic is not None
    system, anth_messages = _to_anthropic_messages(messages)
    msg = _anthropic.messages.create(
        model=ANTHROPIC_MODEL,
        max_tokens=2000,
        system=system,
        messages=anth_messages,
        tools=[_extra_tool_anthropic()],
        tool_choice={"type": "tool", "name": _EXTRA_TOOL_NAME},
    )
    for block in msg.content:
        if block.type == "tool_use" and block.name == _EXTRA_TOOL_NAME:
            return dict(block.input)
    raise ValueError("Anthropic não retornou tool_use estruturado.")


def _call_extra(messages: list[dict]) -> dict:
    """OpenAI com fallback automático pra Anthropic (extra-activity)."""
    if _openai is not None:
        try:
            return _call_openai_extra(messages)
        except Exception as e:
            print(
                f"[extra-activity] OpenAI falhou ({type(e).__name__}: {e}); "
                "caindo pra Anthropic.",
                flush=True,
            )
    if _anthropic is None:
        raise RuntimeError(
            "Sem provedor disponível: OpenAI falhou e ANTHROPIC_API_KEY não está configurada."
        )
    return _call_anthropic_extra(messages)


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
    if _openai is None and _anthropic is None:
        raise RuntimeError(
            "Nenhum provedor LLM configurado — defina OPENAI_API_KEY e/ou ANTHROPIC_API_KEY."
        )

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

    a = _call_extra(
        [
            {"role": "system", "content": _EXTRA_SYSTEM + "\n\n" + _ITEM_RULES},
            {"role": "user", "content": user_msg},
        ]
    )
    if not isinstance(a, dict):
        raise ValueError(
            f"LLM retornou payload inválido para extra-activity "
            f"(esperava dict, veio {type(a).__name__})."
        )
    a["id"] = a.get("id") or _slug(a.get("title", "activity"))
    _normalize_activity(a)
    return GeneratedActivity.model_validate(a)
