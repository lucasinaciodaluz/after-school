"""Validação Pydantic dos inputs — não toca nos agents (sem LLM)."""

import pytest


def _valid_child() -> dict:
    return {
        "id": "c1",
        "name": "Lila",
        "birthDate": "2020-01-15",
        "interests": ["animais"],
        "level": "explorando",
    }


# ── /api/curriculum/generate ────────────────────────────────────────────────


def test_curriculum_generate_missing_child_returns_422(raw_client):
    resp = raw_client.post("/api/curriculum/generate", json={})
    assert resp.status_code == 422


def test_curriculum_generate_invalid_child_type_returns_422(raw_client):
    resp = raw_client.post("/api/curriculum/generate", json={"child": "not-an-object"})
    assert resp.status_code == 422


# ── /api/curriculum/extra-activity ──────────────────────────────────────────


def test_extra_activity_invalid_theme_returns_422(raw_client):
    payload = {
        "child": _valid_child(),
        "theme": "fisica-quantica",  # fora do Literal
        "stageId": "s0",
        "stageTitle": "T",
        "stageDescription": "D",
    }
    resp = raw_client.post("/api/curriculum/extra-activity", json=payload)
    assert resp.status_code == 422


def test_extra_activity_invalid_existing_type_returns_422(raw_client):
    payload = {
        "child": _valid_child(),
        "theme": "portugues",
        "stageId": "s0",
        "stageTitle": "T",
        "stageDescription": "D",
        "existingTypes": ["quiz", "tipo-inventado"],
    }
    resp = raw_client.post("/api/curriculum/extra-activity", json=payload)
    assert resp.status_code == 422


# ── /api/agents/suggest-activity ────────────────────────────────────────────


def test_suggest_activity_empty_children_returns_422(raw_client):
    """`children` tem `min_length=1` no schema — lista vazia deve falhar antes do agent."""
    resp = raw_client.post("/api/agents/suggest-activity", json={"children": []})
    assert resp.status_code == 422


# ── Validação de birthDate ──────────────────────────────────────────────────


def test_curriculum_generate_invalid_birthdate_format_returns_422(raw_client):
    """`'13/05/2020'` não é ISO — `@field_validator` rejeita antes do agent."""
    payload = {"child": {**_valid_child(), "birthDate": "13/05/2020"}}
    resp = raw_client.post("/api/curriculum/generate", json=payload)
    assert resp.status_code == 422


def test_curriculum_generate_far_past_birthdate_returns_422(raw_client):
    """Ano 1232 (caso real reportado) — LLM aleija com idade absurda; rejeita."""
    payload = {"child": {**_valid_child(), "birthDate": "1232-03-12"}}
    resp = raw_client.post("/api/curriculum/generate", json=payload)
    assert resp.status_code == 422
    assert "antiga" in resp.json()["detail"][0]["msg"].lower()


def test_curriculum_generate_future_birthdate_returns_422(raw_client):
    payload = {"child": {**_valid_child(), "birthDate": "2099-01-01"}}
    resp = raw_client.post("/api/curriculum/generate", json=payload)
    assert resp.status_code == 422
    assert "futuro" in resp.json()["detail"][0]["msg"].lower()


def test_curriculum_generate_empty_birthdate_is_allowed(raw_client, client, fake_openai):
    """String vazia preserva o comportamento legado (`age_in_months` retorna 0)."""
    from tests.fakes import fake_openai_response, make_chapter_payload

    fake_openai.chat.completions.create.return_value = fake_openai_response(
        make_chapter_payload(n_stages=5)
    )
    payload = {"child": {**_valid_child(), "birthDate": ""}}
    resp = client.post("/api/curriculum/generate", json=payload)
    assert resp.status_code == 200
