"""Smoke ao vivo: valida fallback OpenAI → Anthropic batendo nos provedores REAIS.

Substitui [/tmp/smoke_fallback.py](../../../../../tmp/smoke_fallback.py) por um
teste pytest gated.

Pré-condições (validadas no conftest da pasta):
- `RUN_LIVE_LLM_TESTS=1`
- `ANTHROPIC_API_KEY` real no env

Custa créditos da Anthropic (~30-60s, alguns centavos).

Rodar:

    cd apps/api
    . .venv/bin/activate
    set -a; source .env.local; set +a
    RUN_LIVE_LLM_TESTS=1 pytest tests/live -q
"""

import pytest

pytestmark = pytest.mark.live


def test_anthropic_fallback_generates_real_chapter(monkeypatch):
    """Desliga OpenAI (`_openai = None`) → força o caminho do Anthropic real."""
    from app.agents import curriculum
    from app.schemas import Child, GenerateCurriculumInput

    if curriculum._anthropic is None:
        pytest.fail("ANTHROPIC_API_KEY ausente em runtime — exporte de .env.local.")

    monkeypatch.setattr(curriculum, "_openai", None)
    monkeypatch.setattr(curriculum, "retrieve_book_context", lambda *a, **kw: "")

    inp = GenerateCurriculumInput(
        child=Child(
            id="live-smoke",
            name="Teste",
            birthDate="2020-01-01",
            interests=["animais"],
            level="explorando",
        )
    )

    chapter = curriculum._generate_chapter("portugues", inp)

    assert chapter.title
    assert chapter.theme == "portugues"
    assert 5 <= len(chapter.stages) <= 7
    for stage in chapter.stages:
        assert 2 <= len(stage.activities) <= 3
        for a in stage.activities:
            assert a.type in {
                "quiz", "matching", "ordering", "fill_blank",
                "tracing", "drawing", "letters",
            }
