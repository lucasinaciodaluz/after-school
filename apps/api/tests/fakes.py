"""Construtores de respostas falsas dos SDKs OpenAI/Anthropic.

A ideia: refletir o shape exato que `_call_openai_*` e `_call_anthropic_*`
em [app/agents/curriculum.py](../app/agents/curriculum.py) acessam — nada
mais. Usamos `SimpleNamespace` em vez de `MagicMock(spec=...)` porque o spec
correto vem das classes Pydantic internas dos SDKs e não temos garantia de
estabilidade entre versões; refletir só os atributos lidos é mais robusto.
"""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any


# ── OpenAI ──────────────────────────────────────────────────────────────────


def fake_openai_response(
    tool_payload: dict[str, Any],
    finish_reason: str = "stop",
) -> SimpleNamespace:
    """Mimics `openai.types.chat.ChatCompletion` para `_call_openai_*`.

    `finish_reason` default = "stop" (sucesso). Passe `"length"` para simular
    truncamento — `_call_openai_*` levanta ValueError nesse caso, acionando
    o fallback Anthropic.
    """
    return SimpleNamespace(
        choices=[
            SimpleNamespace(
                finish_reason=finish_reason,
                message=SimpleNamespace(
                    tool_calls=[
                        SimpleNamespace(
                            function=SimpleNamespace(
                                arguments=json.dumps(tool_payload),
                            ),
                        ),
                    ],
                ),
            ),
        ],
    )


def fake_openai_empty_response() -> SimpleNamespace:
    """`tool_calls=[]` — força `IndexError` em `_call_openai_chapter` e cai pro fallback."""
    return SimpleNamespace(
        choices=[
            SimpleNamespace(finish_reason="stop", message=SimpleNamespace(tool_calls=[])),
        ],
    )


# ── Anthropic ───────────────────────────────────────────────────────────────


def fake_anthropic_response(tool_payload: dict[str, Any], tool_name: str) -> SimpleNamespace:
    """Mimics `anthropic.types.Message` com 1 bloco `tool_use`."""
    return SimpleNamespace(
        content=[
            SimpleNamespace(
                type="tool_use",
                name=tool_name,
                input=tool_payload,
            ),
        ],
    )


# ── Payloads de domínio (chapter / activity / suggestion) ──────────────────


def make_activity_payload(
    activity_id: str = "atv-1",
    activity_type: str = "quiz",
    **overrides: Any,
) -> dict[str, Any]:
    """Atividade válida pra `GeneratedActivity` — items consistentes por tipo."""
    base: dict[str, Any] = {
        "id": activity_id,
        "type": activity_type,
        "title": f"Atividade {activity_id}",
        "instructions": "Faça assim e assado, devagar.",
        "parentIntro": "Convide a criança pra brincar de descobrir sons.",
        "objective": "Trabalhar consciência fonológica.",
        "difficulty": "easy",
        "estimatedMinutes": 10,
    }
    if activity_type == "quiz":
        base["items"] = [
            {"question": "Qual som vem antes?", "options": ["a", "b", "c"], "correct": 0},
        ]
    elif activity_type == "matching":
        base["items"] = [{"pairs": [{"left": "casa", "right": "C"}, {"left": "bola", "right": "B"}]}]
    elif activity_type == "ordering":
        base["items"] = [{"items": ["a", "b", "c"], "correct_order": [0, 1, 2]}]
    elif activity_type == "fill_blank":
        base["items"] = [{"sentence": "A ___ voa.", "answer": "ave"}]
    elif activity_type == "tracing":
        base["items"] = [{"content": "casa pato bola", "type": "words"}]
    elif activity_type == "drawing":
        base["items"] = []
        base["prompt"] = "Desenhe sua família."
    elif activity_type == "letters":
        base["items"] = []
        base["content"] = "ABC"
    base.update(overrides)
    return base


def make_chapter_payload(
    n_stages: int = 5,
    title: str = "Chapter teste",
    description: str = "Descrição do chapter.",
) -> dict[str, Any]:
    """Chapter payload válido com `n_stages` stages × 2 atividades cada."""
    stages = []
    for i in range(n_stages):
        stages.append(
            {
                "id": f"stage-{i}",
                "title": f"Stage {i}",
                "description": f"O que se trabalha no stage {i}.",
                "durationMinutes": 15,
                "activities": [
                    make_activity_payload(activity_id=f"quiz-{i}", activity_type="quiz"),
                    make_activity_payload(activity_id=f"drawing-{i}", activity_type="drawing"),
                ],
            },
        )
    return {"title": title, "description": description, "stages": stages}


def make_suggestion_payload(target: str = "family", **overrides: Any) -> dict[str, Any]:
    """Payload válido pra `Activity` (sugestão diária)."""
    base: dict[str, Any] = {
        "title": "Caça-tesouro de cores",
        "why": "Estimula vocabulário, observação e movimento.",
        "howTo": "Escolha 5 objetos coloridos. Esconda pela casa. Peça pra criança procurar.",
        "durationMinutes": 15,
        "materials": ["caixa", "papel", "lápis colorido"],
        "target": target,
    }
    base.update(overrides)
    return base
