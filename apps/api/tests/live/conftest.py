"""Conftest local da pasta `live/` — gate por env var pra não rodar no script
de deploy. Pra rodar manualmente:

    RUN_LIVE_LLM_TESTS=1 pytest tests/live -q

Sem a flag, todos os testes da pasta são pulados.
"""

import os

import pytest

if not os.getenv("RUN_LIVE_LLM_TESTS"):
    pytest.skip(
        "Testes live precisam de RUN_LIVE_LLM_TESTS=1 (custam créditos de LLM).",
        allow_module_level=True,
    )
