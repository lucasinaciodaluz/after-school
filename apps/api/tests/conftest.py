"""Fixtures globais da suíte.

Carregamento crítico: precisamos garantir que `OPENAI_API_KEY` e
`ANTHROPIC_API_KEY` estejam no env ANTES do import de `app.*` — em
[app/agents/curriculum.py](../app/agents/curriculum.py) os clientes `_openai`
e `_anthropic` são instanciados no módulo, e em
[app/agents/suggest_activity.py](../app/agents/suggest_activity.py) o
`anthropic.Anthropic()` levanta se a key não existir.

`VERCEL=1` impede [app/main.py](../app/main.py) de carregar `.env.local` real
da máquina (que tem keys de produção).
"""

from __future__ import annotations

import os
from unittest.mock import MagicMock

# IMPORTANTE: setado antes de qualquer import de `app.*`.
# Quando RUN_LIVE_LLM_TESTS=1, o usuário exportou keys reais via .env.local —
# não sobrescrevemos pra não estragar o smoke ao vivo.
if not os.getenv("RUN_LIVE_LLM_TESTS"):
    os.environ["VERCEL"] = "1"
    os.environ.setdefault("OPENAI_API_KEY", "sk-test-openai")
    os.environ.setdefault("ANTHROPIC_API_KEY", "sk-ant-test")
    os.environ.setdefault("ALLOWED_ORIGINS", "http://localhost:3000")

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas import Child, GenerateCurriculumInput, GenerateExtraActivityInput, SuggestActivityInput


# ── Fixtures de clientes mockados ───────────────────────────────────────────


@pytest.fixture
def fake_openai() -> MagicMock:
    """Mock do cliente OpenAI usado em curriculum.py.

    Por padrão a chamada `chat.completions.create` retorna `None` — cada teste
    deve sobrescrever `.return_value` ou `.side_effect`.
    """
    client = MagicMock()
    client.chat.completions.create.return_value = None
    return client


@pytest.fixture
def fake_anthropic() -> MagicMock:
    """Mock do cliente Anthropic — compartilhado entre curriculum e suggest_activity."""
    client = MagicMock()
    client.messages.create.return_value = None
    return client


@pytest.fixture
def patch_curriculum_clients(monkeypatch, fake_openai, fake_anthropic):
    """Substitui `_openai` e `_anthropic` no módulo curriculum + zera RAG."""
    monkeypatch.setattr("app.agents.curriculum._openai", fake_openai)
    monkeypatch.setattr("app.agents.curriculum._anthropic", fake_anthropic)
    monkeypatch.setattr("app.agents.curriculum.retrieve_book_context", lambda *a, **kw: "")
    return fake_openai, fake_anthropic


@pytest.fixture
def patch_suggest_clients(monkeypatch, fake_anthropic):
    """Substitui o `_client` Anthropic do agent suggest_activity + zera RAG."""
    monkeypatch.setattr("app.agents.suggest_activity._client", fake_anthropic)
    monkeypatch.setattr("app.agents.suggest_activity.retrieve_book_context", lambda *a, **kw: "")
    return fake_anthropic


@pytest.fixture
def client(patch_curriculum_clients, patch_suggest_clients) -> TestClient:
    """TestClient com TODOS os agents mockados — uso geral em testes de endpoint."""
    return TestClient(app)


@pytest.fixture
def raw_client() -> TestClient:
    """TestClient SEM mocks aplicados — pra testar validação Pydantic de input
    (não chega a tocar nos agents)."""
    return TestClient(app)


# ── Fixtures de payloads de domínio ─────────────────────────────────────────


@pytest.fixture
def sample_child() -> Child:
    return Child(
        id="child-1",
        name="Lila",
        birthDate="2020-01-15",
        interests=["animais", "música"],
        level="explorando",
    )


@pytest.fixture
def curriculum_input(sample_child) -> GenerateCurriculumInput:
    return GenerateCurriculumInput(child=sample_child)


@pytest.fixture
def extra_input(sample_child) -> GenerateExtraActivityInput:
    return GenerateExtraActivityInput(
        child=sample_child,
        theme="portugues",
        stageId="stage-0",
        stageTitle="Sons iniciais",
        stageDescription="Brincar com o som que começa cada palavra.",
        existingTypes=["quiz", "drawing"],
        existingTitles=["Quiz dos sons"],
    )


@pytest.fixture
def suggest_input(sample_child) -> SuggestActivityInput:
    return SuggestActivityInput(
        children=[sample_child],
        timePerDay="15-30",
        bestMoments=["depois-escola"],
        goal="rotina",
        multiChildMode="1a1",
    )
