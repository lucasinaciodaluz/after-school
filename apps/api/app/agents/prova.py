"""Gerador de provas avulso (Claude + tool-use + RAG + ilustrações via OpenAI).

A mãe/tutora informa idade, temas, número de questões, o modo (múltipla escolha,
abertas ou misto) e se quer ilustrações; o agente devolve uma prova com gabarito,
apropriada à faixa etária e ancorada nos livros de referência.

Performance: as questões são geradas em PARALELO, em "jobs" de no máximo
`_MAX_PER_JOB` questões cada (mesmo padrão de `curriculum.py`, que gera os 4
chapters concorrentemente). Assim o tempo de parede fica ~constante com o número
de questões em vez de crescer linear. As ilustrações também são geradas todas em
paralelo. Degrada com elegância: sem OPENAI_API_KEY (ou em falha), volta sem imagem.
"""

import os
from concurrent.futures import ThreadPoolExecutor

import anthropic
from pydantic import BaseModel, Field

from app.rag import (
    format_examples_for_prompt,
    retrieve_book_context,
    retrieve_similar_activities,
)
from app.schemas import GenerateProvaInput, Prova, ProvaQuestion, Theme

THEME_LABELS: dict[str, str] = {
    "portugues": "Português — sons e letras, leitura inicial, escrita, vocabulário, consciência fonológica",
    "matematica": "Matemática — contagem, números, formas, padrões, raciocínio com objetos do cotidiano",
    "mundo": "O mundo perto de mim — natureza, animais, ciências, história, observação do cotidiano",
    "arte": "Arte — cores, música, desenho, dramatização, expressão criativa",
}

THEME_SHORT: dict[str, str] = {
    "portugues": "Português",
    "matematica": "Matemática",
    "mundo": "O mundo",
    "arte": "Arte",
}

MODE_INSTRUCTIONS: dict[str, str] = {
    "multiple_choice": (
        "TODAS as questões devem ser de múltipla escolha (kind='multiple_choice'), "
        "com 3 ou 4 alternativas e apenas uma correta (correctIndex, 0-based)."
    ),
    "open": (
        "TODAS as questões devem ser abertas/dissertativas (kind='open'): sem alternativas "
        "(options vazio, correctIndex null). Preencha expectedAnswer com a resposta esperada. "
        "Use enunciados curtos que a criança consiga responder oralmente ou com poucas palavras."
    ),
    "mixed": (
        "Misture os dois formatos: parte das questões de múltipla escolha (kind='multiple_choice', "
        "com options + correctIndex) e parte abertas (kind='open', options vazio, correctIndex null, "
        "expectedAnswer preenchido)."
    ),
}

DIFFICULTY_INSTRUCTIONS: dict[str, str] = {
    "facil": (
        "Dificuldade FÁCIL: fique na BASE da faixa etária — enunciados curtos e diretos, "
        "números/conceitos menores, alternativas bem diferentes entre si. Objetivo: dar confiança."
    ),
    "medio": (
        "Dificuldade MÉDIA: questões no CENTRO da faixa etária — exatamente o esperado para a idade."
    ),
    "dificil": (
        "Dificuldade DIFÍCIL: puxe para o TOPO da faixa etária (desafio) — mais etapas de raciocínio, "
        "distratores mais próximos da resposta certa e vocabulário um pouco mais rico. SEM sair da faixa etária."
    ),
}

IMAGE_MODEL = "gpt-image-1"
_MAX_PER_JOB = 6  # questões por chamada paralela ao Claude

# ── Rubrica de faixa etária ───────────────────────────────────────────────────
#
# Fonte de verdade INSPECIONÁVEL do que é apropriado por idade e tema. Editável à
# mão, sem mexer no prompt. As faixas são contínuas; `_age_band` mapeia a idade.
# Injetada no prompt de cada job pra calibrar a dificuldade de forma determinística
# (complementa o julgamento do modelo e os exemplos curados do RAG).

_AGE_BANDS: list[tuple[int, int, str]] = [
    (2, 3, "2-3"),
    (4, 5, "4-5"),
    (6, 7, "6-7"),
    (8, 9, "8-9"),
    (10, 12, "10-12"),
]

RUBRIC: dict[str, dict[str, str]] = {
    "portugues": {
        "2-3": "Nomear figuras, sons de animais, vocabulário do dia a dia, rimas simples ouvidas. SEM leitura.",
        "4-5": "Som inicial das palavras, reconhecer letras (do próprio nome), rimas, vocabulário. Ainda sem leitura fluente.",
        "6-7": "Ler palavras e frases curtas, separar sílabas, som das letras, completar frases simples.",
        "8-9": "Ler textos curtos com interpretação simples, ortografia básica, sinônimos/antônimos, pontuação básica.",
        "10-12": "Interpretação de texto, classes gramaticais (substantivo/verbo/adjetivo), ortografia mais complexa.",
    },
    "matematica": {
        "2-3": "Contar até 3-5, noções de mais/menos e grande/pequeno, reconhecer círculo e quadrado.",
        "4-5": "Contar até 10-20, reconhecer números, comparar quantidades, formas, padrões simples.",
        "6-7": "Somar e subtrair até 20, contar até 100, medidas simples, sequências numéricas.",
        "8-9": "Adição/subtração com dezenas, introdução à multiplicação/divisão, metade/dobro, dinheiro e horas.",
        "10-12": "Multiplicação e divisão, frações e decimais, geometria simples (perímetro/área), problemas de várias etapas.",
    },
    "mundo": {
        "2-3": "Animais e seus sons, partes do corpo, dia e noite, objetos da casa.",
        "4-5": "Animais e onde vivem, plantas, tempo (sol/chuva), família, os cinco sentidos.",
        "6-7": "Estações do ano, ciclo da água simples, seres vivos x não vivos, meios de transporte.",
        "8-9": "Cadeia alimentar simples, corpo humano (sistemas básicos), mapas simples, comunidade.",
        "10-12": "Estados da matéria, sistema solar, meio ambiente, noções de história e geografia, cidadania.",
    },
    "arte": {
        "2-3": "Cores primárias, rabiscos, música e ritmo, texturas.",
        "4-5": "Cores e formas no desenho, instrumentos, canções, colagem.",
        "6-7": "Cores secundárias, padrões, ritmo, desenho representativo, obras simples.",
        "8-9": "Composição, início de perspectiva, gêneros musicais, técnicas (aquarela).",
        "10-12": "Elementos visuais (linha, forma, cor, textura), movimentos artísticos simples, crítica leve.",
    },
}


def _age_band(age_years: int) -> str:
    for lo, hi, label in _AGE_BANDS:
        if lo <= age_years <= hi:
            return label
    return _AGE_BANDS[0][2] if age_years < _AGE_BANDS[0][0] else _AGE_BANDS[-1][2]

SYSTEM = " ".join(
    [
        "Você é uma educadora experiente em educação infantil e pré-alfabetização.",
        "Escreve questões de prova para avaliar, de forma lúdica e sem pressão, o que uma criança sabe.",
        "Tom: acolhedor e claro; enunciados curtos, concretos e adequados à idade — sem jargão pedagógico.",
        "Em múltipla escolha, use 3 ou 4 alternativas plausíveis, com APENAS UMA correta; evite pegadinhas e ambiguidade.",
        "Para crianças pequenas, prefira enunciados que um adulto leria em voz alta e exemplos do dia a dia.",
        "Quando uma ilustração ajudar a entender a questão (contar objetos, reconhecer formas/animais/cores), "
        "preencha imagePrompt com uma descrição visual curta e concreta; deixe vazio quando não fizer sentido.",
        "Nunca preencha imageUrl (o sistema cuida disso). Nunca compare a criança com outras nem prometa resultados.",
    ]
)

_client = anthropic.Anthropic()


def _openai_client():
    if not os.environ.get("OPENAI_API_KEY"):
        return None
    from openai import OpenAI

    return OpenAI(api_key=os.environ["OPENAI_API_KEY"])


_openai = _openai_client()


class _QuestionBatch(BaseModel):
    """Wrapper só pra forçar tool-use que devolve uma lista de questões."""

    questions: list[ProvaQuestion] = Field(min_length=1)


def _generate_image(prompt: str, context: str = "") -> str | None:
    """Gera uma ilustração infantil e devolve um data URL (base64 PNG), ou None."""
    if _openai is None or not prompt.strip():
        return None
    try:
        motif = f"Tema visual: {context}. " if context.strip() else ""
        full_prompt = (
            "Ilustração infantil simples e fofa, estilo de livro educativo, fundo branco limpo, "
            "cores suaves, traços claros, SEM nenhum texto, letra ou número na imagem. "
            f"{motif}Cena: {prompt}"
        )
        resp = _openai.images.generate(
            model=IMAGE_MODEL,
            prompt=full_prompt,
            size="1024x1024",
            quality="low",
            n=1,
        )
        b64 = resp.data[0].b64_json
        return f"data:image/png;base64,{b64}" if b64 else None
    except Exception:
        return None


_DIFF_LABEL = {"facil": "fáceis", "medio": "médias", "dificil": "difíceis"}


def _plan_jobs(inp: GenerateProvaInput) -> list[tuple[Theme, int, dict[str, int]]]:
    """Distribui o total (= soma do difficultyMix) entre os temas, fatia em jobs
    de até _MAX_PER_JOB e atribui a cada job quantas questões de cada dificuldade
    ele deve gerar.

    Retorna tuplas (theme, part_index, breakdown), onde breakdown é
    {'facil': n, 'medio': n, 'dificil': n}. As dificuldades são intercaladas e
    distribuídas pelos jobs, então a proporção total bate com o pedido.
    """
    themes = inp.themes
    mix = inp.difficultyMix
    total = mix.total

    # Quantas questões por tema (o mais equilibrado possível).
    t = len(themes)
    base, rem = divmod(total, t)
    theme_counts = {th: base + (1 if i < rem else 0) for i, th in enumerate(themes)}

    # Pool de dificuldades intercaladas (medio, facil, dificil, repetindo) — espalha
    # os níveis entre os jobs em vez de concentrar.
    buckets = {"facil": mix.facil, "medio": mix.medio, "dificil": mix.dificil}
    pool: list[str] = []
    while sum(buckets.values()) > 0:
        for lvl in ("medio", "facil", "dificil"):
            if buckets[lvl] > 0:
                pool.append(lvl)
                buckets[lvl] -= 1

    jobs: list[tuple[Theme, int, dict[str, int]]] = []
    idx = 0
    for theme in themes:
        count = theme_counts[theme]
        part = 0
        while count > 0:
            n = min(_MAX_PER_JOB, count)
            chunk = pool[idx : idx + n]
            idx += n
            breakdown = {lvl: chunk.count(lvl) for lvl in ("facil", "medio", "dificil")}
            jobs.append((theme, part, breakdown))
            count -= n
            part += 1
    return jobs


def _generate_job(
    theme: Theme, part: int, breakdown: dict[str, int], inp: GenerateProvaInput
) -> list[ProvaQuestion]:
    count = sum(breakdown.values())
    band = _age_band(inp.ageYears)
    rubric = RUBRIC.get(theme, {}).get(band, "")
    rubric_block = (
        f"Nível esperado para {inp.ageYears} anos (faixa {band}) em {THEME_SHORT.get(theme, theme)}: "
        f"{rubric} Mantenha as questões dentro desse nível — nem mais fácil, nem mais difícil."
        if rubric
        else ""
    )

    book_context = retrieve_book_context(
        f"prova para criança de {inp.ageYears} anos — {THEME_LABELS.get(theme, theme)}",
        top_k=5,
    )
    context_block = (
        "\n\nContexto dos livros de referência (inspire o nível e os conteúdos; não cite "
        f"os livros nem páginas):\n\n{book_context}\n"
        if book_context
        else ""
    )

    # Exemplos curados marcados por idade (mesmo RAG do currículo) — calibram
    # dificuldade/estilo com conteúdo real da faixa. São ATIVIDADES, não questões:
    # use só como referência de nível, não copie o formato.
    examples = retrieve_similar_activities(theme, inp.ageYears * 12, top_k=2)
    examples_block = format_examples_for_prompt(examples)
    examples_block = (
        "\n\nExemplos curados para essa idade/tema (use como referência de NÍVEL e estilo; "
        f"não copie o formato — você gera questões de prova):\n\n{examples_block}\n"
        if examples_block
        else ""
    )
    variety = (
        f"Esta é a parte {part + 1} deste tema — gere questões DIFERENTES e cubra outros "
        "sub-tópicos, sem repetir o que apareceria em outras partes."
        if part > 0
        else ""
    )
    image_hint = (
        "Para a maioria das questões, preencha imagePrompt com uma ilustração que apoie o enunciado."
        if inp.withImages
        else "Deixe imagePrompt vazio em todas as questões."
    )

    present = [lvl for lvl in ("facil", "medio", "dificil") if breakdown[lvl] > 0]
    diff_counts = ", ".join(f"{breakdown[lvl]} {_DIFF_LABEL[lvl]}" for lvl in present)
    diff_block = (
        f"Distribua estas {count} questões assim por dificuldade: {diff_counts}. "
        "Marque o campo 'difficulty' de cada questão com 'facil', 'medio' ou 'dificil'. "
        + " ".join(DIFFICULTY_INSTRUCTIONS[lvl] for lvl in present)
    )

    context_motif = (
        f"Ambiente TODAS as questões no universo de '{inp.context.strip()}': use personagens, "
        "objetos e situações desse tema nos enunciados, e descreva cenas desse universo em imagePrompt. "
        "IMPORTANTE: é só a roupagem/narrativa — NÃO mude a habilidade avaliada, a dificuldade nem a "
        "adequação à idade. A conta/conceito por trás continua o mesmo."
        if inp.context.strip()
        else ""
    )

    prompt = "\n".join(
        p
        for p in [
            f"Gere EXATAMENTE {count} questões do tema: {THEME_LABELS.get(theme, theme)}.",
            f"Idade da criança: {inp.ageYears} anos. Use theme='{theme}' em todas.",
            rubric_block,
            diff_block,
            context_motif,
            MODE_INSTRUCTIONS.get(inp.questionMode, MODE_INSTRUCTIONS["multiple_choice"]),
            f"Observações da tutora: {inp.notes}" if inp.notes else "",
            variety,
            image_hint,
            context_block,
            examples_block,
        ]
        if p
    )

    tool = {
        "name": "return_questions",
        "description": "Retorna a lista de questões geradas.",
        "input_schema": _QuestionBatch.model_json_schema(),
    }
    msg = _client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=4000,
        system=SYSTEM,
        messages=[{"role": "user", "content": prompt}],
        tools=[tool],
        tool_choice={"type": "tool", "name": "return_questions"},
    )
    for block in msg.content:
        if block.type == "tool_use" and block.name == "return_questions":
            batch = _QuestionBatch.model_validate(block.input)
            for q in batch.questions:
                q.theme = theme  # garante o tema certo
            return batch.questions
    return []


def generate_prova(inp: GenerateProvaInput) -> Prova:
    jobs = _plan_jobs(inp)
    total = inp.difficultyMix.total

    # Questões em paralelo (uma chamada por job).
    with ThreadPoolExecutor(max_workers=min(len(jobs), 8)) as pool:
        results = list(
            pool.map(lambda j: _generate_job(j[0], j[1], j[2], inp), jobs)
        )

    questions: list[ProvaQuestion] = []
    for chunk in results:
        questions.extend(chunk)
    questions = questions[:total]  # nunca devolve mais que o pedido

    for i, q in enumerate(questions, start=1):
        q.number = i
        q.imageUrl = None

    # Ilustrações TODAS em paralelo (cada gpt-image-1 leva ~10-13s).
    if inp.withImages and questions:
        prompts = [q.imagePrompt for q in questions]
        with ThreadPoolExecutor(max_workers=min(len(prompts), 16)) as pool:
            urls = list(pool.map(lambda pr: _generate_image(pr, inp.context), prompts))
        for q, url in zip(questions, urls):
            q.imageUrl = url

    return Prova(
        title="Prova",
        ageYears=inp.ageYears,
        themes=inp.themes,
        context=inp.context.strip(),
        instructions=(
            "Leia cada pergunta em voz alta para a criança e deixe-a responder com calma. "
            "Elogie a participação, sem cobrar acertos."
        ),
        questions=questions,
    )
