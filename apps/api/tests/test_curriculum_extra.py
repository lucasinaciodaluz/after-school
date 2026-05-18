"""Testa `/api/curriculum/extra-activity` — geração sob demanda de UMA atividade."""

from tests.fakes import (
    fake_anthropic_response,
    fake_openai_empty_response,
    fake_openai_response,
    make_activity_payload,
)


def _extra_body() -> dict:
    return {
        "child": {
            "id": "c1",
            "name": "Lila",
            "birthDate": "2020-01-15",
            "interests": ["animais"],
            "level": "explorando",
        },
        "theme": "portugues",
        "stageId": "s0",
        "stageTitle": "Sons iniciais",
        "stageDescription": "Brincar com o som que começa cada palavra.",
        "existingTypes": ["quiz", "drawing"],
        "existingTitles": ["Quiz dos sons"],
    }


def test_extra_activity_happy_path(client, fake_openai):
    payload = make_activity_payload(activity_id="matching-pares", activity_type="matching")
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    resp = client.post("/api/curriculum/extra-activity", json=_extra_body())
    assert resp.status_code == 200, resp.text

    body = resp.json()
    assert body["type"] == "matching"
    assert body["id"] == "matching-pares"
    assert 3 <= body["estimatedMinutes"] <= 20


def test_extra_activity_falls_back_to_anthropic(client, fake_openai, fake_anthropic):
    fake_openai.chat.completions.create.side_effect = RuntimeError("openai 503")
    payload = make_activity_payload(activity_id="anthropic-saved", activity_type="quiz")
    fake_anthropic.messages.create.return_value = fake_anthropic_response(
        payload, "return_activity"
    )

    resp = client.post("/api/curriculum/extra-activity", json=_extra_body())
    assert resp.status_code == 200
    assert resp.json()["id"] == "anthropic-saved"


def test_extra_activity_empty_tool_calls_falls_back(client, fake_openai, fake_anthropic):
    fake_openai.chat.completions.create.return_value = fake_openai_empty_response()
    payload = make_activity_payload(activity_id="anthropic-saved-2", activity_type="ordering")
    fake_anthropic.messages.create.return_value = fake_anthropic_response(
        payload, "return_activity"
    )

    resp = client.post("/api/curriculum/extra-activity", json=_extra_body())
    assert resp.status_code == 200
    assert resp.json()["id"] == "anthropic-saved-2"


def test_extra_activity_both_providers_fail_returns_500(client, fake_openai, fake_anthropic):
    fake_openai.chat.completions.create.side_effect = RuntimeError("down")
    fake_anthropic.messages.create.side_effect = RuntimeError("down too")

    resp = client.post("/api/curriculum/extra-activity", json=_extra_body())
    assert resp.status_code == 500


def test_extra_activity_normalizes_pairs_in_content(client, fake_openai):
    """Atividade extra do tipo matching com pairs em content — deve ser salva."""
    payload = {
        "id": "matching-confuso",
        "type": "matching",
        "title": "Pares confusos",
        "instructions": "Ligue.",
        "parentIntro": "Mostre os pares.",
        "objective": "Associar.",
        "difficulty": "easy",
        "estimatedMinutes": 8,
        "content": {"pairs": [{"left": "a", "right": "1"}]},
    }
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    resp = client.post("/api/curriculum/extra-activity", json=_extra_body())
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["content"] is None
    assert body["items"] == [{"pairs": [{"left": "a", "right": "1"}]}]
