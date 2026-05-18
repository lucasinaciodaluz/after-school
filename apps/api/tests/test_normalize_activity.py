"""Testa `_normalize_activity` — a função que conserta confusões do LLM
entre `items` / `content` / `prompt` antes do Pydantic validar.

Ver [app/agents/curriculum.py:328-368](../app/agents/curriculum.py#L328-L368).
"""

from app.agents.curriculum import _normalize_activity


def test_quiz_clean_input_passes_through():
    a = {
        "type": "quiz",
        "items": [{"question": "Q?", "options": ["a", "b"], "correct": 0}],
    }
    _normalize_activity(a)
    assert a["items"] == [{"question": "Q?", "options": ["a", "b"], "correct": 0}]


def test_matching_with_content_as_dict_moves_to_items():
    """LLM às vezes joga `{"pairs": [...]}` em `content` em vez de `items`."""
    a = {"type": "matching", "content": {"pairs": [{"left": "a", "right": "1"}]}}
    _normalize_activity(a)
    assert a["content"] is None
    assert a["items"] == [{"pairs": [{"left": "a", "right": "1"}]}]


def test_matching_with_pairs_at_root_moves_to_items():
    """LLM coloca `pairs` direto no root da atividade — devemos mover pra items[0]."""
    a = {"type": "matching", "pairs": [{"left": "a", "right": "1"}]}
    _normalize_activity(a)
    assert "pairs" not in a
    assert a["items"] == [{"pairs": [{"left": "a", "right": "1"}]}]


def test_quiz_with_root_question_moves_to_items():
    a = {
        "type": "quiz",
        "question": "Qual é a vogal?",
        "options": ["a", "b", "c"],
        "correct": 0,
    }
    _normalize_activity(a)
    assert "question" not in a
    assert a["items"] == [{"question": "Qual é a vogal?", "options": ["a", "b", "c"], "correct": 0}]


def test_fill_blank_with_root_sentence_moves_to_items():
    a = {"type": "fill_blank", "sentence": "A ___ voa.", "answer": "ave"}
    _normalize_activity(a)
    assert "sentence" not in a
    assert a["items"] == [{"sentence": "A ___ voa.", "answer": "ave"}]


def test_drawing_empty_content_becomes_none():
    a = {"type": "drawing", "prompt": "Desenhe.", "content": "   "}
    _normalize_activity(a)
    assert a["content"] is None
    assert a["prompt"] == "Desenhe."


def test_non_string_prompt_dropped():
    a = {"type": "drawing", "prompt": {"x": 1}}
    _normalize_activity(a)
    assert a["prompt"] is None


def test_letters_preserves_string_content():
    """Em `letters`, content é o texto a traçar — não pode ser zerado."""
    a = {"type": "letters", "content": "ABC", "items": []}
    _normalize_activity(a)
    assert a["content"] == "ABC"


def test_items_default_to_empty_list():
    a = {"type": "drawing", "prompt": "Desenhe."}
    _normalize_activity(a)
    assert a["items"] == []
