from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator


class Child(BaseModel):
    """Perfil de uma criança cadastrada no onboarding. Base para personalizar
    sugestões diárias e o curriculum completo."""

    id: str = Field(description="ID estável da criança (gerado no cliente).")
    name: str = Field(description="Nome usado nos textos da UI e nos prompts.")
    birthDate: str = Field(description="Data de nascimento em ISO (YYYY-MM-DD). Convertida para meses pra escolher faixa etária.")
    interests: list[str] = Field(default=[], description="Tags de interesse (ex: 'animais', 'matematica'). Vazio = ainda não mapeado.")
    level: str = Field(default="", description="Nível autodeclarado pela mãe: 'explorando' | 'nome' | 'letras' | 'palavras' | 'prefiro-nao-dizer'.")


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
    estimatedMinutes: int = Field(ge=3, le=20, description="Tempo médio para concluir, em minutos.")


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
    expectedOutcomes: list[str] = Field(
        default=[],
        description=(
            "2 a 4 bullets curtos descrevendo o que a criança será capaz de fazer "
            "ao final desta trilha (não 'aprenderá X' mas 'reconhece o som inicial "
            "de palavras simples'). Mostrados pra mãe na tela do stage."
        ),
    )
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
    expectedOutcomes: list[str] = Field(
        default=[],
        description=(
            "3 a 5 bullets curtos descrevendo o que a criança deve saber/saber-fazer "
            "ao terminar este chapter, considerando a idade. Baseado em 'A Mente Bem "
            "Treinada'. Mostrados pra mãe na home da criança e na tela do chapter."
        ),
    )
    stages: list[GeneratedStage] = Field(
        min_length=5,
        max_length=7,
        description="5 a 7 stages em progressão.",
    )


class ActivityPdfInput(BaseModel):
    """Entrada do endpoint /api/curriculum/activity-pdf.

    O frontend envia a atividade que está vendo (já está no localStorage do
    navegador) + contexto pra capa do PDF. Nada precisa ser regenerado por LLM
    — o renderer só formata o que recebeu.
    """

    activity: GeneratedActivity
    chapterTitle: str = ""
    stageTitle: str = ""
    childName: str = ""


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


class GenerateChapterInput(BaseModel):
    """Entrada do endpoint /api/curriculum/chapter — gera UM capítulo (tema).

    O front chama isso uma vez por tema, mostrando progresso e montando o
    Curriculum no cliente. Cada request gera só um capítulo, evitando uma única
    requisição longa (compatível com o limite de duração da Vercel).
    """

    child: Child
    theme: Theme


class ActivitySource(BaseModel):
    """Metadados sobre a origem do exemplo (livro/página/modelo extrator),
    pra rastreabilidade no Qdrant e curadoria humana.
    """

    kind: Literal["manual", "pdf"] = Field(
        description="`manual` = digitado à mão; `pdf` = extraído automaticamente de PDF via vision LLM."
    )
    book: str = Field(
        default="",
        description="Nome amigável da fonte (ex: 'Singapore Math 1A', 'Mente Bem Treinada').",
    )
    file: str = Field(
        default="",
        description="Caminho relativo do arquivo de origem (PDF ou JSON), dentro de apps/api/data/.",
    )
    page: int | None = Field(
        default=None,
        description="Página do PDF de origem (1-indexada). Vazio quando kind='manual'.",
    )
    extractedBy: str = Field(
        default="",
        description="Modelo+versão que extraiu (ex: 'gpt-5.4-mini@2026-05'). Vazio em entradas manuais.",
    )
    extractedAt: str = Field(
        default="",
        description="ISO8601 do momento da extração, pra invalidar/regerar quando o prompt mudar.",
    )


class ActivityExample(BaseModel):
    """Atividade curatorial de referência (não gerada pelo agent de currículo).
    Mora em `apps/api/data/activity_examples/*.json`, é indexada no Qdrant via
    `scripts/ingest_examples.py`, e o agent puxa os exemplos mais similares
    (por tema + idade) pra usar como few-shot no prompt.

    O `activity` é uma GeneratedActivity completa e válida (mesma shape do
    que o agent produz). O `source` carrega rastreabilidade pra auditoria.
    O resto é metadata pra recuperação por similaridade.
    """

    theme: Literal["portugues", "matematica", "mundo", "arte"] = Field(
        description="Tema do app a que essa atividade pertence."
    )
    ageRange: str = Field(
        pattern=r"^\d+-\d+$",
        description="Faixa etária em anos, formato 'min-max' (ex: '4-5', '2-3').",
    )
    tags: list[str] = Field(
        default=[],
        description="Habilidades/conceitos cobertos (ex: 'rima', 'contagem-1-10').",
    )
    notes: str = Field(
        default="",
        description="Observações livres da curadora — por que essa atividade funciona, quando usar, o que evitar.",
    )
    source: ActivitySource = Field(
        default_factory=lambda: ActivitySource(kind="manual"),
        description="De onde veio esse exemplo. Default = manual.",
    )
    activity: GeneratedActivity = Field(
        description="A atividade em si, no mesmo formato que o agent gera."
    )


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


# ── Prova (gerador de provas avulso) ──────────────────────────────────────────
#
# Ferramenta independente do onboarding/curriculum: a mãe/tutora informa a idade
# da criança, os temas e quantas questões quer, e o backend gera uma prova de
# múltipla escolha (com gabarito) apropriada à faixa etária, ancorada nos livros
# de referência via RAG.


ProvaQuestionKind = Literal["multiple_choice", "open"]
QuestionMode = Literal["multiple_choice", "open", "mixed"]
ProvaDifficulty = Literal["facil", "medio", "dificil"]


class ProvaQuestion(BaseModel):
    """Uma questão da prova. Pode ser de múltipla escolha ou aberta (dissertativa),
    opcionalmente com uma ilustração gerada por IA."""

    number: int = Field(description="Número da questão (1-indexado), na ordem da prova.")
    theme: Theme = Field(description="Tema desta questão — um dos 4 do app.")
    kind: ProvaQuestionKind = Field(
        default="multiple_choice",
        description="'multiple_choice' = alternativas; 'open' = resposta livre/dissertativa.",
    )
    difficulty: ProvaDifficulty = Field(
        default="medio",
        description="Dificuldade desta questão dentro da faixa etária: 'facil' | 'medio' | 'dificil'.",
    )
    statement: str = Field(description="Enunciado da questão, claro e adequado à idade, em PT-BR.")
    options: list[str] = Field(
        default=[],
        max_length=5,
        description="Alternativas (3 ou 4) quando kind='multiple_choice'. VAZIO quando kind='open'. Sem letras/numeração no texto — a UI numera.",
    )
    correctIndex: int | None = Field(
        default=None,
        description="Índice (0-based) da alternativa correta em `options` quando kind='multiple_choice'. null quando kind='open'.",
    )
    expectedAnswer: str = Field(
        default="",
        description="Resposta esperada/modelo para a questão aberta (gabarito). Vazio em múltipla escolha.",
    )
    explanation: str = Field(description="Por que a resposta está correta, em 1-2 frases, para a mãe/tutora corrigir.")
    imagePrompt: str = Field(
        default="",
        description=(
            "Descrição visual curta e concreta (PT-BR) de uma ilustração infantil que ajude a entender "
            "a questão (ex: 'três maçãs vermelhas sobre uma mesa'). VAZIO quando uma imagem não fizer sentido."
        ),
    )
    imageUrl: str | None = Field(
        default=None,
        description="Data URL (base64) da ilustração — preenchido pelo BACKEND. Deixe null; não invente.",
    )


class Prova(BaseModel):
    """Prova gerada. Saída do endpoint /api/prova/generate."""

    title: str = Field(description="Título curto da prova, em PT-BR.")
    ageYears: int = Field(description="Idade-alvo em anos, ecoada da entrada.")
    themes: list[Theme] = Field(description="Temas cobertos, ecoados da entrada.")
    context: str = Field(default="", description="Tema/contexto lúdico usado, ecoado da entrada (vazio se nenhum).")
    instructions: str = Field(description="Orientações curtas para quem aplica a prova (1-2 frases).")
    questions: list[ProvaQuestion] = Field(
        min_length=1,
        description="Questões na ordem de aplicação. A quantidade deve bater com a pedida.",
    )


class DifficultyMix(BaseModel):
    """Quantas questões de cada dificuldade a prova terá. A SOMA é o total da prova.

    Ex: facil=5, medio=10, dificil=12 → prova de 27 questões. As dificuldades modulam
    DENTRO da faixa etária (fácil = base da faixa; difícil = topo/desafio).
    """

    facil: int = Field(default=0, ge=0, le=30, description="Quantidade de questões fáceis.")
    medio: int = Field(default=8, ge=0, le=30, description="Quantidade de questões médias.")
    dificil: int = Field(default=0, ge=0, le=30, description="Quantidade de questões difíceis.")

    @property
    def total(self) -> int:
        return self.facil + self.medio + self.dificil


class GenerateProvaInput(BaseModel):
    """Entrada do endpoint /api/prova/generate. O total de questões é a SOMA do
    `difficultyMix` (não há campo separado de quantidade)."""

    ageYears: int = Field(ge=2, le=12, description="Idade da criança em anos.")
    themes: list[Theme] = Field(
        min_length=1,
        description="Temas a cobrir na prova (1 a 4). As questões são distribuídas entre eles.",
    )
    questionMode: QuestionMode = Field(
        default="multiple_choice",
        description="'multiple_choice' (só alternativas), 'open' (só abertas) ou 'mixed' (mistura das duas).",
    )
    difficultyMix: DifficultyMix = Field(
        default_factory=DifficultyMix,
        description="Contagem de questões por dificuldade. A soma vira o total da prova (1 a 40).",
    )
    withImages: bool = Field(
        default=False,
        description="Se true, gera uma ilustração por questão via IA. Mais lento e com custo por imagem.",
    )
    context: str = Field(
        default="",
        max_length=120,
        description="Tema/contexto lúdico que ambienta enunciados E imagens (ex: 'super-heróis', 'dinossauros'). Só a roupagem muda — não a habilidade, dificuldade ou adequação à idade.",
    )
    notes: str = Field(default="", description="Observações livres (ex: 'focar em rimas', 'evitar números acima de 20').")

    @model_validator(mode="after")
    def _check_total(self) -> "GenerateProvaInput":
        total = self.difficultyMix.total
        if total < 1:
            raise ValueError("A prova precisa de pelo menos 1 questão (some o difficultyMix).")
        if total > 40:
            raise ValueError("Máximo de 40 questões por prova (some do difficultyMix).")
        return self


class ProvaPdfInput(BaseModel):
    """Entrada do endpoint /api/prova/pdf. O frontend manda a prova que já tem
    (nada é regenerado por LLM) + se deve incluir o gabarito."""

    prova: Prova
    withAnswers: bool = Field(default=False, description="Se true, marca as respostas certas e mostra o gabarito.")
