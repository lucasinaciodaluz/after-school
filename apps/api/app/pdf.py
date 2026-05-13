"""Renderiza atividades como PDFs imprimíveis no estilo "educação clássica".

Recebe um GeneratedActivity (já estruturado, sem chamar LLM) e converte para
HTML pergaminho + weasyprint → bytes do PDF.
"""

from __future__ import annotations

from html import escape

from weasyprint import HTML

from app.schemas import GeneratedActivity


_BASE_HTML = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>
  @page {{ size: A4; margin: 1.8cm; }}
  body {{
    font-family: Georgia, 'Palatino Linotype', 'Book Antiqua', Palatino, serif;
    color: #3b2f2f;
    line-height: 1.55;
    background: #fffdf7;
    margin: 0;
  }}
  .page-border {{
    border: 2px solid #8b7355;
    padding: 24px 28px;
    position: relative;
  }}
  .page-border::before {{
    content: "";
    position: absolute;
    top: 6px; left: 6px; right: 6px; bottom: 6px;
    border: 1px solid #c4a96a;
    pointer-events: none;
  }}
  .header {{
    text-align: center;
    padding-bottom: 14px;
    margin-bottom: 22px;
    border-bottom: 1px solid #c4a96a;
  }}
  .header .ornament {{
    font-size: 18px; color: #c4a96a; letter-spacing: 8px; margin-bottom: 6px;
  }}
  .header h1 {{
    font-size: 22px; color: #5c3d2e; margin: 4px 0; font-weight: normal; font-style: italic;
  }}
  .header .subtitle {{
    font-size: 12px; color: #8b7355; font-variant: small-caps; letter-spacing: 2px;
  }}
  .header .child-info {{
    font-size: 12px; color: #7a6652; margin-top: 6px;
  }}

  .instructions {{
    background: #f7f0e3;
    border-left: 3px solid #c4a96a;
    padding: 10px 14px;
    margin-bottom: 20px;
    font-size: 13px; color: #6b5744; font-style: italic;
  }}
  .objective {{
    margin-bottom: 18px;
    font-size: 12px; color: #7a6652;
  }}
  .objective strong {{
    font-variant: small-caps; letter-spacing: 1.5px; color: #5c3d2e;
  }}

  .activity-section h2 {{
    font-size: 15px; color: #5c3d2e;
    font-variant: small-caps; letter-spacing: 1.5px;
    border-bottom: 1px dotted #c4a96a;
    padding-bottom: 4px; margin: 18px 0 12px;
  }}
  .exercise {{
    margin-bottom: 14px;
    padding: 12px 14px;
    border: 1px solid #e0d5c1;
    background: #fefcf6;
  }}
  .exercise-number {{
    font-weight: bold; color: #8b5e3c;
    font-size: 12px; font-variant: small-caps;
  }}
  .question-text {{
    font-size: 14px; margin: 6px 0;
  }}
  ol.options, ul.options {{
    margin: 6px 0 0 22px; padding: 0;
  }}
  ol.options li, ul.options li {{
    margin: 4px 0; font-size: 13px;
  }}
  .blank {{
    display: inline-block;
    border-bottom: 1.5px solid #8b7355;
    min-width: 80px;
    padding: 0 6px;
  }}
  .pair-table {{
    width: 100%; border-collapse: collapse; margin-top: 8px;
  }}
  .pair-table td {{
    padding: 8px 12px;
    border: 1px solid #d4c4a8;
    font-size: 14px;
    vertical-align: middle;
  }}
  .pair-table td.connector {{
    border: none;
    color: #c4a96a;
    text-align: center;
    font-size: 18px;
    letter-spacing: 4px;
  }}
  .ordering-row {{
    display: flex; gap: 8px; flex-wrap: wrap;
    margin: 8px 0;
  }}
  .ordering-row .token {{
    border: 1px solid #c4a96a; padding: 6px 12px;
    background: #fefcf6; font-size: 14px;
  }}
  .answer-boxes {{
    margin-top: 10px;
  }}
  .answer-box {{
    display: inline-block;
    border: 1px dashed #8b7355;
    width: 32px; height: 32px;
    margin: 0 4px;
  }}
  .trace-content {{
    font-size: 56px; color: #ddd3c1; text-align: center;
    letter-spacing: 14px; margin: 18px 0; font-family: Georgia, serif;
  }}
  .trace-lines {{
    margin: 18px 0;
  }}
  .trace-line {{
    border-bottom: 1px solid #c4a96a; height: 38px;
    margin: 0 0 10px;
  }}
  .drawing-box {{
    border: 1.5px solid #c4a96a;
    min-height: 360px;
    margin-top: 10px;
  }}
  .footer {{
    text-align: center; font-size: 10px; color: #b5a48c;
    margin-top: 26px; border-top: 1px solid #e0d5c1;
    padding-top: 8px; font-style: italic;
  }}
</style>
</head>
<body>
<div class="page-border">
  <div class="header">
    <div class="ornament">❧ ✦ ❧</div>
    <h1>{title}</h1>
    <div class="subtitle">{chapter_title} · {stage_title}</div>
    <div class="child-info">{child_info}</div>
  </div>

  <div class="instructions">{instructions}</div>
  {objective_block}

  <div class="activity-section">
    <h2>{section_title}</h2>
    {body}
  </div>

  <div class="footer">After School · A Mente Bem Treinada · {date_line}</div>
</div>
</body>
</html>"""


def _ol_options(options: list[str]) -> str:
    items = "".join(f"<li>{escape(opt)}</li>" for opt in options)
    return f"<ol class='options' type='A'>{items}</ol>"


def _render_quiz(activity: GeneratedActivity) -> tuple[str, str]:
    blocks: list[str] = []
    for i, item in enumerate(activity.items or [], start=1):
        if not isinstance(item, dict):
            continue
        q = escape(str(item.get("question", "")))
        opts = [str(o) for o in item.get("options", [])]
        blocks.append(
            f"<div class='exercise'>"
            f"<div class='exercise-number'>Pergunta {i}</div>"
            f"<div class='question-text'>{q}</div>"
            f"{_ol_options(opts)}"
            f"</div>"
        )
    return "Marque a resposta certa", "".join(blocks) or "<p>(sem perguntas)</p>"


def _render_matching(activity: GeneratedActivity) -> tuple[str, str]:
    first = activity.items[0] if activity.items else {}
    pairs = first.get("pairs", []) if isinstance(first, dict) else []
    rows = ""
    for p in pairs:
        if not isinstance(p, dict):
            continue
        left = escape(str(p.get("left", "")))
        right = escape(str(p.get("right", "")))
        rows += (
            f"<tr><td>{left}</td>"
            f"<td class='connector'>· · · · ·</td>"
            f"<td>{right}</td></tr>"
        )
    body = (
        "<p style='font-size:13px;color:#6b5744;'>Ligue cada item da coluna esquerda ao par certo na direita.</p>"
        f"<table class='pair-table'>{rows}</table>"
    )
    return "Ligue os pares", body


def _render_ordering(activity: GeneratedActivity) -> tuple[str, str]:
    blocks: list[str] = []
    for i, item in enumerate(activity.items or [], start=1):
        if not isinstance(item, dict):
            continue
        tokens = item.get("items", [])
        tok_html = "".join(
            f"<span class='token'>{escape(str(t))}</span>" for t in tokens
        )
        boxes = "".join("<span class='answer-box'></span>" for _ in tokens)
        blocks.append(
            f"<div class='exercise'>"
            f"<div class='exercise-number'>Item {i}</div>"
            f"<div class='ordering-row'>{tok_html}</div>"
            f"<div class='answer-boxes'>Ordem certa: {boxes}</div>"
            f"</div>"
        )
    return "Coloque na ordem", "".join(blocks) or "<p>(sem itens)</p>"


def _render_fill_blank(activity: GeneratedActivity) -> tuple[str, str]:
    blocks: list[str] = []
    for i, item in enumerate(activity.items or [], start=1):
        if not isinstance(item, dict):
            continue
        sentence = str(item.get("sentence", ""))
        # Replace any run of underscores with a styled blank.
        parts = sentence.split("_")
        joined: list[str] = []
        prev_was_underscore_run = False
        for idx, p in enumerate(parts):
            joined.append(escape(p))
            if idx < len(parts) - 1 and (p != "" or not prev_was_underscore_run):
                joined.append("<span class='blank'>&nbsp;</span>")
                prev_was_underscore_run = True
            else:
                prev_was_underscore_run = False
        # Simpler: just collapse any "___" group into ONE blank.
        rendered = ""
        i_pos = 0
        text = sentence
        while i_pos < len(text):
            ch = text[i_pos]
            if ch == "_":
                while i_pos < len(text) and text[i_pos] == "_":
                    i_pos += 1
                rendered += "<span class='blank'>&nbsp;</span>"
            else:
                rendered += escape(ch)
                i_pos += 1
        blocks.append(
            f"<div class='exercise'>"
            f"<div class='exercise-number'>Frase {i}</div>"
            f"<div class='question-text'>{rendered}</div>"
            f"</div>"
        )
    return "Complete as frases", "".join(blocks) or "<p>(sem frases)</p>"


def _render_tracing(activity: GeneratedActivity) -> tuple[str, str]:
    first = activity.items[0] if activity.items else {}
    content = (
        first.get("content")
        if isinstance(first, dict)
        else None
    ) or activity.content or ""
    lines = "".join("<div class='trace-line'></div>" for _ in range(4))
    body = (
        f"<div class='trace-content'>{escape(content)}</div>"
        f"<p style='font-size:12px;color:#7a6652;'>Trace por cima das letras claras. Depois, copie nas linhas.</p>"
        f"<div class='trace-lines'>{lines}</div>"
    )
    return "Hora de traçar", body


def _render_drawing(activity: GeneratedActivity) -> tuple[str, str]:
    prompt = escape(activity.prompt or activity.instructions or "")
    body = (
        f"<p style='font-size:14px;color:#5c3d2e;'>{prompt}</p>"
        f"<div class='drawing-box'></div>"
    )
    return "Hora de desenhar", body


def _render_letters(activity: GeneratedActivity) -> tuple[str, str]:
    content = activity.content or ""
    lines = "".join("<div class='trace-line'></div>" for _ in range(5))
    body = (
        f"<div class='trace-content'>{escape(content)}</div>"
        f"<p style='font-size:12px;color:#7a6652;'>Passe o dedo, leia em voz alta, depois pratique nas linhas.</p>"
        f"<div class='trace-lines'>{lines}</div>"
    )
    return "Letras", body


_RENDERERS = {
    "quiz": _render_quiz,
    "matching": _render_matching,
    "ordering": _render_ordering,
    "fill_blank": _render_fill_blank,
    "tracing": _render_tracing,
    "drawing": _render_drawing,
    "letters": _render_letters,
}


def render_activity_pdf(
    activity: GeneratedActivity,
    chapter_title: str,
    stage_title: str,
    child_name: str = "",
) -> bytes:
    """Renderiza UMA atividade como PDF. Retorna bytes."""
    from datetime import date

    renderer = _RENDERERS.get(activity.type)
    if renderer is None:
        section_title, body = "Atividade", f"<p>{escape(activity.instructions)}</p>"
    else:
        section_title, body = renderer(activity)

    objective_block = (
        f"<div class='objective'><strong>Objetivo:</strong> {escape(activity.objective)}</div>"
        if activity.objective
        else ""
    )

    html_str = _BASE_HTML.format(
        title=escape(activity.title),
        chapter_title=escape(chapter_title),
        stage_title=escape(stage_title),
        child_info=escape(child_name) if child_name else "",
        instructions=escape(activity.instructions),
        objective_block=objective_block,
        section_title=section_title,
        body=body,
        date_line=date.today().strftime("%d/%m/%Y"),
    )
    return HTML(string=html_str).write_pdf()
