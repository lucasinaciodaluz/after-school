import anthropic

from app.rag import retrieve_book_context
from app.schemas import Activity, SuggestActivityInput
from app.utils.age import age_in_months

TIME_LABELS = {
    "ate-15": "até 15 minutos por dia",
    "15-30": "entre 15 e 30 minutos por dia",
    "30-60": "entre 30 e 60 minutos por dia",
    "varia": "tempo variável a cada dia",
}

MOMENT_LABELS = {
    "manha": "manhã",
    "antes-escola": "antes da escola",
    "depois-escola": "depois da escola",
    "antes-dormir": "antes de dormir",
    "fim-de-semana": "fim de semana",
}

GOAL_LABELS = {
    "norte": "a mãe quer apenas um norte inicial, sem cobrança",
    "habilidades": "a mãe quer acompanhar habilidades de verdade",
    "rotina": "a mãe quer manter uma rotina leve e consistente",
    "tudo": "a mãe quer um pouco de cada coisa",
}

MULTI_LABELS = {
    "sim": "prefere atividades que juntam todos os filhos",
    "1a1": "prefere momentos 1-a-1 com cada filho",
    "depende": "aceita atividades mistas conforme o dia",
}

SYSTEM = " ".join(
    [
        "Você é uma educadora experiente em pré-alfabetização e desenvolvimento infantil.",
        "Sugere UMA atividade simples para pais fazerem em casa, complementar à escola.",
        "Tom: acolhedor, seguro, sem jargão pedagógico, sem infantilizar os pais.",
        "Princípios: linguagem, ritmo, imaginação, coordenação fina, consciência fonológica — sempre de forma lúdica.",
        "Evite tecnologia. Prefira materiais do cotidiano.",
        "Nunca prometa resultados. Evite prazos ou comparações com outras crianças.",
        "Se a família tem mais de 1 filho E prefere atividades conjuntas, priorize uma atividade que acomode irmãos de idades diferentes (target: 'family').",
        "Caso contrário, escolha 1 filho específico para a atividade de hoje (target: nome do filho).",
    ]
)

_client = anthropic.Anthropic()


def _build_rag_query(inp: SuggestActivityInput) -> str:
    ages = [str(age_in_months(c.birthDate) // 12) for c in inp.children if c.birthDate]
    age_part = f"crianças de {', '.join(ages)} anos" if ages else "criança"
    interests = sorted({i for c in inp.children for i in (c.interests or [])})
    interests_part = f"interesses: {', '.join(interests)}" if interests else ""
    levels = sorted({c.level for c in inp.children if c.level})
    level_part = f"nível: {', '.join(levels)}" if levels else ""
    return " — ".join(
        p for p in [
            "atividade educativa em casa",
            age_part,
            interests_part,
            level_part,
            "leitura escrita matemática consciência fonológica",
        ] if p
    )


def suggest_activity(inp: SuggestActivityInput) -> Activity:
    children_lines: list[str] = []
    for c in inp.children:
        months = age_in_months(c.birthDate)
        interests = (
            f"gosta de {', '.join(c.interests)}"
            if c.interests
            else "interesses ainda não mapeados"
        )
        level = f"nível: {c.level}" if c.level else "nível não informado"
        children_lines.append(f"- {c.name}, {months} meses — {interests}; {level}.")

    moments_text = (
        ", ".join(MOMENT_LABELS.get(m, m) for m in inp.bestMoments)
        if inp.bestMoments
        else "sem preferência declarada"
    )

    book_context = retrieve_book_context(_build_rag_query(inp), top_k=6)
    context_block = (
        f"\n\nContexto do livro \"A Mente Bem Treinada\" (use como inspiração, sem citar o livro nem páginas):\n\n{book_context}\n"
        if book_context
        else ""
    )

    prompt = "\n".join(
        [
            f"Família com {len(inp.children)} filho(s):",
            *children_lines,
            "",
            f"Tempo disponível: {TIME_LABELS.get(inp.timePerDay, 'não informado')}.",
            f"Momentos preferidos: {moments_text}.",
            f"Intenção da mãe: {GOAL_LABELS.get(inp.goal, 'não informada')}.",
            f"Preferência sobre irmãos juntos: {MULTI_LABELS.get(inp.multiChildMode, 'não informada')}.",
            context_block,
            "Sugira UMA atividade apropriada para HOJE que respeite tempo, momento e intenção descritos.",
        ]
    )

    tool = {
        "name": "return_activity",
        "description": "Retorna a atividade sugerida para a família.",
        "input_schema": Activity.model_json_schema(),
    }
    msg = _client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        system=SYSTEM,
        messages=[{"role": "user", "content": prompt}],
        tools=[tool],
        tool_choice={"type": "tool", "name": "return_activity"},
    )
    for block in msg.content:
        if block.type == "tool_use" and block.name == "return_activity":
            return Activity.model_validate(block.input)
    raise ValueError("Modelo não retornou tool_use estruturado.")
