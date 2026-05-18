"""Testa `/api/curriculum/generate` — endpoint com OpenAI primário + fallback Anthropic.

Casos cobertos:
- happy path (TestClient → 4 chapters em paralelo via OpenAI)
- truncated retry (<5 stages → 2ª chamada com mais contexto)
- fallback OpenAI → Anthropic
- empty tool_calls (também cai pro fallback)
- ambos providers falham (500)
- normalize_activity salvando confusão de shape (content-as-dict)
"""

from __future__ import annotations

from app.agents.curriculum import _generate_chapter

from tests.fakes import (
    fake_anthropic_response,
    fake_openai_empty_response,
    fake_openai_response,
    make_activity_payload,
    make_chapter_payload,
)


# ── Happy path via TestClient ───────────────────────────────────────────────


def test_happy_path_returns_4_chapters(client, fake_openai):
    """OpenAI retorna chapter válido pra cada um dos 4 temas em paralelo."""
    payload = make_chapter_payload(n_stages=5)
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    body = {
        "child": {
            "id": "child-1",
            "name": "Lila",
            "birthDate": "2020-01-15",
            "interests": ["animais"],
            "level": "explorando",
        }
    }
    resp = client.post("/api/curriculum/generate", json=body)
    assert resp.status_code == 200, resp.text

    curriculum = resp.json()
    assert curriculum["childId"] == "child-1"
    assert len(curriculum["chapters"]) == 4

    themes = {c["theme"] for c in curriculum["chapters"]}
    assert themes == {"portugues", "matematica", "mundo", "arte"}

    for chapter in curriculum["chapters"]:
        assert chapter["id"].startswith("child-1__")
        assert 5 <= len(chapter["stages"]) <= 7
        for stage in chapter["stages"]:
            assert 2 <= len(stage["activities"]) <= 3

    # 4 chamadas paralelas pra OpenAI — uma por theme
    assert fake_openai.chat.completions.create.call_count == 4


# ── Cenários diretos em `_generate_chapter` (mais determinísticos) ──────────


def test_truncated_stages_triggers_retry(
    patch_curriculum_clients, curriculum_input, fake_openai
):
    """1ª chamada retorna 3 stages → código pede retry → 2ª retorna 5 stages."""
    short = make_chapter_payload(n_stages=3)
    full = make_chapter_payload(n_stages=5)
    fake_openai.chat.completions.create.side_effect = [
        fake_openai_response(short),
        fake_openai_response(full),
    ]

    chapter = _generate_chapter("portugues", curriculum_input)

    assert len(chapter.stages) == 5
    assert fake_openai.chat.completions.create.call_count == 2

    # 2ª chamada deve ter a mensagem de retry pedindo 5-7 stages
    second_call_msgs = fake_openai.chat.completions.create.call_args_list[1].kwargs["messages"]
    assert any("apenas 3 stage" in m["content"] for m in second_call_msgs if m["role"] == "user")


def test_openai_failure_falls_back_to_anthropic(
    patch_curriculum_clients, curriculum_input, fake_openai, fake_anthropic
):
    """OpenAI raise → Anthropic atende → chapter retornado com dados do Anthropic."""
    fake_openai.chat.completions.create.side_effect = RuntimeError("openai 503")
    payload = make_chapter_payload(n_stages=5, title="Vindo da Anthropic")
    fake_anthropic.messages.create.return_value = fake_anthropic_response(
        payload, "return_chapter"
    )

    chapter = _generate_chapter("portugues", curriculum_input)

    assert chapter.title == "Vindo da Anthropic"
    fake_openai.chat.completions.create.assert_called_once()
    fake_anthropic.messages.create.assert_called_once()


def test_empty_openai_tool_calls_falls_back_to_anthropic(
    patch_curriculum_clients, curriculum_input, fake_openai, fake_anthropic
):
    """OpenAI retorna `tool_calls=[]` → IndexError → cai pra Anthropic."""
    fake_openai.chat.completions.create.return_value = fake_openai_empty_response()
    payload = make_chapter_payload(n_stages=5, title="Salvou pela Anthropic")
    fake_anthropic.messages.create.return_value = fake_anthropic_response(
        payload, "return_chapter"
    )

    chapter = _generate_chapter("portugues", curriculum_input)
    assert chapter.title == "Salvou pela Anthropic"


def test_both_providers_fail_returns_500(client, fake_openai, fake_anthropic):
    fake_openai.chat.completions.create.side_effect = RuntimeError("openai down")
    fake_anthropic.messages.create.side_effect = RuntimeError("anthropic down")

    body = {
        "child": {
            "id": "c1",
            "name": "Lila",
            "birthDate": "2020-01-15",
            "interests": [],
            "level": "explorando",
        }
    }
    resp = client.post("/api/curriculum/generate", json=body)
    assert resp.status_code == 500


# ── Normalização de shape do LLM (regressão dos sintomas históricos) ────────


def test_normalize_recovers_matching_with_pairs_in_content(
    patch_curriculum_clients, curriculum_input, fake_openai
):
    """LLM colocou `{"pairs": [...]}` em `content` em vez de `items` na atividade.

    Sem o `_normalize_activity` em [curriculum.py:328-368](../app/agents/curriculum.py#L328-L368)
    isto quebraria a validação Pydantic (content esperaria string).
    """
    payload = make_chapter_payload(n_stages=5)
    # Sabotar a 1ª atividade do 1º stage: matching com content-as-dict
    payload["stages"][0]["activities"][0] = {
        "id": "matching-1",
        "type": "matching",
        "title": "Pares de sons",
        "instructions": "Ligue cada som à letra.",
        "parentIntro": "Mostre as letras e os sons.",
        "objective": "Associar som a letra.",
        "difficulty": "easy",
        "estimatedMinutes": 8,
        "content": {"pairs": [{"left": "casa", "right": "C"}]},
    }
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    chapter = _generate_chapter("portugues", curriculum_input)

    fixed = chapter.stages[0].activities[0]
    assert fixed.type == "matching"
    assert fixed.content is None
    assert fixed.items == [{"pairs": [{"left": "casa", "right": "C"}]}]


def test_normalize_recovers_quiz_with_question_at_root(
    patch_curriculum_clients, curriculum_input, fake_openai
):
    payload = make_chapter_payload(n_stages=5)
    payload["stages"][0]["activities"][0] = {
        "id": "quiz-1",
        "type": "quiz",
        "title": "Letras",
        "instructions": "Escolha a letra correta.",
        "parentIntro": "Mostre as letras.",
        "objective": "Identificar letras.",
        "difficulty": "easy",
        "estimatedMinutes": 8,
        "question": "Qual é a vogal?",
        "options": ["B", "A", "T"],
        "correct": 1,
    }
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    chapter = _generate_chapter("portugues", curriculum_input)

    fixed = chapter.stages[0].activities[0]
    assert fixed.type == "quiz"
    assert len(fixed.items) == 1
    assert fixed.items[0]["question"] == "Qual é a vogal?"
    assert fixed.items[0]["correct"] == 1


def test_chapter_id_is_built_from_child_and_theme(
    patch_curriculum_clients, curriculum_input, fake_openai
):
    payload = make_chapter_payload(n_stages=5)
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    chapter = _generate_chapter("matematica", curriculum_input)

    assert chapter.id == "child-1__matematica"
    assert chapter.theme == "matematica"


def test_clips_activities_when_llm_returns_more_than_3(
    patch_curriculum_clients, curriculum_input, fake_openai
):
    """LLM ignora `maxItems: 3` do tool schema e devolve 4 atividades em um stage.

    Sem o clip em `_generate_chapter`, o `GeneratedStage(max_length=3)` falha:
    `"List should have at most 3 items after validation, not 4"`.
    """
    payload = make_chapter_payload(n_stages=5)
    payload["stages"][0]["activities"] = [
        make_activity_payload(activity_id=f"a-{i}", activity_type="quiz") for i in range(4)
    ]
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    chapter = _generate_chapter("portugues", curriculum_input)
    assert len(chapter.stages[0].activities) == 3


def test_clips_stages_when_llm_returns_more_than_7(
    patch_curriculum_clients, curriculum_input, fake_openai
):
    """LLM devolve 8 stages → cap pra 7 (max do `GeneratedChapter`)."""
    payload = make_chapter_payload(n_stages=8)
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    chapter = _generate_chapter("portugues", curriculum_input)
    assert len(chapter.stages) == 7


def test_all_activity_types_validate_via_make_activity(
    patch_curriculum_clients, curriculum_input, fake_openai
):
    """Cada `ActivityType` deve passar Pydantic com a fábrica de atividades.

    Cobre quiz/matching/ordering/fill_blank/tracing/drawing/letters de uma vez.
    """
    types_in_order = ["quiz", "matching", "ordering", "fill_blank", "tracing"]
    payload = make_chapter_payload(n_stages=5)
    for i, t in enumerate(types_in_order):
        # 2 atividades por stage (min_length=2): substitui as 2
        payload["stages"][i]["activities"] = [
            make_activity_payload(activity_id=f"a-{i}-1", activity_type=t),
            make_activity_payload(activity_id=f"a-{i}-2", activity_type="drawing"),
        ]
    fake_openai.chat.completions.create.return_value = fake_openai_response(payload)

    chapter = _generate_chapter("portugues", curriculum_input)

    seen_types = [a.type for s in chapter.stages for a in s.activities]
    for t in types_in_order:
        assert t in seen_types, f"Tipo {t} sumiu da validação"
