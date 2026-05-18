from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


# Cutoff generoso pra um app de educação infantil: rejeita datas absurdas
# (ex: 1232-03-12) antes de gastar tokens de LLM com prompt que o modelo
# inevitavelmente vai aleijar.
_MAX_AGE_YEARS = 15


class Child(BaseModel):
    """Perfil de uma criança cadastrada no onboarding. Base para personalizar
    sugestões diárias e o curriculum completo."""

    id: str = Field(description="ID estável da criança (gerado no cliente).")
    name: str = Field(description="Nome usado nos textos da UI e nos prompts.")
    birthDate: str = Field(description="Data de nascimento em ISO (YYYY-MM-DD). Convertida para meses pra escolher faixa etária.")
    interests: list[str] = Field(default=[], description="Tags de interesse (ex: 'animais', 'matematica'). Vazio = ainda não mapeado.")
    level: str = Field(default="", description="Nível autodeclarado pela mãe: 'explorando' | 'nome' | 'letras' | 'palavras' | 'prefiro-nao-dizer'.")

    @field_validator("birthDate")
    @classmethod
    def _validate_birth_date(cls, v: str) -> str:
        if not v:
            return v  # string vazia é tolerada (age_in_months retorna 0)
        try:
            d = date.fromisoformat(v)
        except ValueError as e:
            raise ValueError(f"birthDate precisa ser ISO YYYY-MM-DD: {v!r}") from e
        today = date.today()
        if d > today:
            raise ValueError(f"birthDate não pode estar no futuro: {v}")
        if (today.year - d.year) > _MAX_AGE_YEARS:
            raise ValueError(
                f"birthDate muito antiga (>{_MAX_AGE_YEARS} anos): {v}. "
                "App é pra educação infantil."
            )
        return v


class SuggestActivityInput(BaseModel):
    """Entrada do endpoint /api/agents/suggest-activity. Define o contexto da
    FAMÍLIA num momento específico (não da criança isoladamente): quanto tempo,
    quando, com que intenção.
    """

    children: list[Child] = Field(min_length=1, description="Filhos cadastrados. Mínimo 1.")
    timePerDay: str = Field(default="", description="Faixa de tempo disponível: 'ate-15' | '15-30' | '30-60' | 'varia'.")
    bestMoments: list[str] = Field(default=[], description="Momentos preferidos: 'manha' | 'antes-escola' | 'depois-escola' | 'antes-dormir' | 'fim-de-semana'.")
    goal: str = Field(default="", description="Intenção da mãe: 'norte' | 'habilidades' | 'rotina' | 'tudo'.")
    multiChildMode: str = Field(default="", description="Preferência sobre irmãos: 'sim' (juntos) | '1a1' | 'depende'.")


class Activity(BaseModel):
    """Sugestão diária retornada pelo agente. NÃO confundir com `GeneratedActivity`
    (interativa, parte do curriculum). Aqui é texto puro: o pai/mãe LÊ e executa
    fora do app (na vida real).
    """

    title: str = Field(description="Título curto e convidativo, em português do Brasil.")
    why: str = Field(description="Por que essa atividade faz sentido: 1-2 frases curtas.")
    howTo: str = Field(description="Passo a passo: 3 a 5 frases em tom caloroso.")
    durationMinutes: int = Field(ge=5, le=30, description="Duração em minutos, respeitando o tempo disponível da família.")
    materials: list[str] = Field(min_length=3, max_length=6, description="3 a 6 materiais simples do cotidiano.")
    target: str = Field(description="Nome exato de UM filho OU 'family' (quando irmãos fazem juntos).")


# ── Curriculum (per-child personalized) ──────────────────────────────────────
#
# Hierarquia: Curriculum → Chapter (4, um por tema) → Stage (5-7, em progressão)
# → Activity (2-3, mistura de tipos interativos). Gerado uma vez ao final do
# onboarding, baseado em RAG sobre "A Mente Bem Treinada" + perfil da criança.


Theme = Literal["portugues", "matematica", "mundo", "arte"]
ActivityType = Literal[
    "quiz", "matching", "ordering", "fill_blank", "tracing", "drawing", "letters"
]
Difficulty = Literal["easy", "medium", "hard"]


class GeneratedActivity(BaseModel):
    """Atividade interativa concreta para a criança fazer.

    O conteúdo de `items` varia por `type`:
      - quiz:       [{ "question": str, "options": [str], "correct": int }]
      - matching:   [{ "pairs": [{ "left": str, "right": str }] }]
      - ordering:   [{ "items": [str], "correct_order": [int] }]
      - fill_blank: [{ "sentence": str (com ___), "answer": str }]
      - tracing:    [{ "content": str, "type": "words"|"letters"|"numbers" }]
      - drawing:    [] (a instrução está em `prompt`)
      - letters:    [] (o conteúdo a traçar está em `content`)
    """

    id: str = Field(description="Slug único da atividade dentro do stage (ex: 'quiz-sons-iniciais').")
    type: ActivityType = Field(description="Tipo do player que renderiza a atividade.")
    title: str = Field(description="Título curto e convidativo em PT-BR.")
    instructions: str = Field(description="Instrução clara para a criança ler/ouvir antes de começar.")
    parentIntro: str | None = Field(
        default=None,
        description=(
            "Roteiro curto (2-4 frases) para a mãe/tutora ler ANTES de mostrar a atividade "
            "para a criança. Tom de conversa: o que dizer, como introduzir o tema, o que "
            "observar. Sem jargão pedagógico."
        ),
    )
    objective: str | None = Field(
        default=None,
        description=(
            "1 frase explicando, para a mãe/tutora, qual habilidade/conceito a criança "
            "está trabalhando aqui (ex: 'reconhecer o som inicial das palavras')."
        ),
    )
    items: list[Any] = Field(default=[], description="Itens da atividade — shape depende do `type` (ver docstring da classe).")
    prompt: str | None = Field(default=None, description="Usado por `drawing`: o que a criança deve desenhar.")
    content: str | None = Field(default=None, description="Usado por `letters`/`tracing`: texto que aparece grande para a criança traçar por cima.")
    difficulty: Difficulty = Field(default="easy", description="Dificuldade percebida da atividade.")
    estimatedMinutes: int = Field(default=10, ge=3, le=20, description="Tempo médio para concluir, em minutos.")


class GeneratedStage(BaseModel):
    """Uma etapa da trilha (chapter). Conjunto pequeno de atividades + descrição
    do que está sendo trabalhado nessa etapa.

    Os stages dentro de um chapter devem formar PROGRESSÃO: o primeiro é a porta
    de entrada (mais simples, mais brincadeira); os últimos pedem mais autonomia
    ou complexidade.
    """

    id: str = Field(description="Slug único do stage dentro do chapter (ex: 'sons-iniciais').")
    order: int = Field(ge=0, description="Posição do stage na progressão (0 = primeiro).")
    title: str = Field(description="Título curto do stage.")
    description: str = Field(description="1-2 frases explicando o que a criança trabalha nessa etapa, sem jargão.")
    durationMinutes: int = Field(ge=10, le=30, description="Soma estimada das atividades do stage, em minutos.")
    activities: list[GeneratedActivity] = Field(
        min_length=2,
        max_length=3,
        description="2 a 3 atividades interativas que cobrem o stage. Misture tipos quando fizer sentido.",
    )


class GeneratedChapter(BaseModel):
    """Uma trilha temática personalizada para a criança. Há um chapter por tema
    do app (português, matemática, mundo, arte), com 5-7 stages cada.

    O conteúdo precisa estar adequado à idade, nível e interesses da criança
    informados no onboarding, e baseado no que o livro "A Mente Bem Treinada"
    indica como apropriado para essa faixa.
    """

    id: str = Field(description="Identificador estável do chapter para essa criança (ex: '{childId}__portugues').")
    theme: Theme = Field(description="Tema do chapter — um dos 4 fixos do app.")
    title: str = Field(description="Título personalizado para a criança (ex: 'Sons e letras para o Pedro').")
    description: str = Field(description="1-2 frases descrevendo a meta da trilha para essa criança.")
    stages: list[GeneratedStage] = Field(
        min_length=5,
        max_length=7,
        description="5 a 7 stages em progressão.",
    )


class GenerateExtraActivityInput(BaseModel):
    """Entrada do endpoint /api/curriculum/extra-activity.

    Usado quando a mãe pede "outra atividade desta etapa". O backend recebe o
    contexto do stage que ela está fazendo (tema, título, descrição), os tipos
    de atividade que já existem nesse stage (pra evitar repetir o mesmo tipo
    quando possível) e o perfil da criança, e devolve UMA nova GeneratedActivity.
    """

    child: Child
    theme: Theme = Field(description="Tema da trilha (chapter) onde a atividade vive.")
    stageId: str = Field(description="ID do stage atual.")
    stageTitle: str = Field(description="Título do stage — orienta o conteúdo.")
    stageDescription: str = Field(description="Descrição do stage — diz o que se trabalha aqui.")
    existingTypes: list[ActivityType] = Field(
        default=[],
        description="Tipos já presentes no stage; o modelo deve preferir um tipo diferente quando possível.",
    )
    existingTitles: list[str] = Field(
        default=[],
        description="Títulos das atividades existentes — pra evitar gerar duplicata.",
    )


class GenerateCurriculumInput(BaseModel):
    """Entrada do endpoint /api/curriculum/generate.

    O `child` é o perfil cadastrado no onboarding. O backend usa idade, nível
    e interesses para personalizar o curriculum inteiro.
    """

    child: Child


class Curriculum(BaseModel):
    """Curriculum personalizado completo para UMA criança. Saída do endpoint
    /api/curriculum/generate. Pode ser persistido no cliente (localStorage)
    ou em DB; é a fonte de verdade para a navegação trilha → stage → atividade.
    """

    childId: str = Field(description="Identifica a criança dona desse curriculum.")
    chapters: list[GeneratedChapter] = Field(
        min_length=4,
        max_length=4,
        description="Um chapter por tema do app (português, matemática, mundo, arte).",
    )
