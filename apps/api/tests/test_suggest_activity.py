"""Testa `/api/agents/suggest-activity` — endpoint Anthropic puro, sem fallback."""

import json

import pytest

from tests.fakes import fake_anthropic_response, make_suggestion_payload


def _suggest_body(**overrides) -> dict:
    """Body válido com 1 filho. `overrides` permite trocar campos do top-level."""
    body = {
        "children": [
            {
                "id": "c1",
                "name": "Lila",
                "birthDate": "2020-01-15",
                "interests": ["animais"],
                "level": "explorando",
            }
        ],
        "timePerDay": "15-30",
        "bestMoments": ["depois-escola"],
        "goal": "rotina",
        "multiChildMode": "1a1",
    }
    body.update(overrides)
    return body


def test_happy_path_returns_activity(client, fake_anthropic):
    payload = make_suggestion_payload(target="Lila")
    fake_anthropic.messages.create.return_value = fake_anthropic_response(payload, "return_activity")

    resp = client.post("/api/agents/suggest-activity", json=_suggest_body())

    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["title"] == payload["title"]
    assert body["target"] == "Lila"
    assert 5 <= body["durationMinutes"] <= 30
    assert 3 <= len(body["materials"]) <= 6

    # Verifica que o Anthropic foi chamado com tool_use forçado
    fake_anthropic.messages.create.assert_called_once()
    kwargs = fake_anthropic.messages.create.call_args.kwargs
    assert kwargs["tool_choice"]["name"] == "return_activity"


def test_returns_500_when_no_tool_use_block(client, fake_anthropic):
    """Anthropic retorna só texto (sem tool_use) → ValueError → HTTPException 500."""
    from types import SimpleNamespace

    fake_anthropic.messages.create.return_value = SimpleNamespace(
        content=[SimpleNamespace(type="text", text="só texto, sem tool_use")]
    )

    resp = client.post("/api/agents/suggest-activity", json=_suggest_body())
    assert resp.status_code == 500
    assert "tool_use" in resp.json()["detail"]


def test_returns_500_when_anthropic_raises(client, fake_anthropic):
    fake_anthropic.messages.create.side_effect = RuntimeError("anthropic down")
    resp = client.post("/api/agents/suggest-activity", json=_suggest_body())
    assert resp.status_code == 500
    assert "anthropic down" in resp.json()["detail"]


def test_materials_below_min_fails_validation(client, fake_anthropic):
    """LLM retorna apenas 2 materiais → Pydantic falha no response_model → 500.

    Documenta o gap: ideal seria pedir retry ou sanitizar antes; hoje é 500 cru.
    """
    bad = make_suggestion_payload(target="Lila", materials=["caixa", "papel"])
    fake_anthropic.messages.create.return_value = fake_anthropic_response(bad, "return_activity")

    resp = client.post("/api/agents/suggest-activity", json=_suggest_body())
    assert resp.status_code == 500
    assert "materials" in resp.json()["detail"].lower() or "validation" in resp.json()["detail"].lower()


def test_duration_above_max_fails_validation(client, fake_anthropic):
    """`durationMinutes` tem `le=30` no schema — 45 min vira 500."""
    bad = make_suggestion_payload(target="Lila", durationMinutes=45)
    fake_anthropic.messages.create.return_value = fake_anthropic_response(bad, "return_activity")

    resp = client.post("/api/agents/suggest-activity", json=_suggest_body())
    assert resp.status_code == 500
