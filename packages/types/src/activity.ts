import { z } from "zod";

export const ChildInput = z.object({
  id: z.string(),
  name: z.string(),
  birthDate: z.string(),
  interests: z.array(z.string()).default([]),
  level: z.string().optional().default(""),
});
export type ChildInput = z.infer<typeof ChildInput>;

export const SuggestActivityInput = z.object({
  children: z.array(ChildInput).min(1),
  timePerDay: z.string().optional().default(""),
  bestMoments: z.array(z.string()).default([]),
  goal: z.string().optional().default(""),
  multiChildMode: z.string().optional().default(""),
});
export type SuggestActivityInput = z.infer<typeof SuggestActivityInput>;

// ── Curriculum (curriculum personalizado da criança) ────────────────────────

export const ActivityTypeEnum = z.enum([
  "quiz",
  "matching",
  "ordering",
  "fill_blank",
  "tracing",
  "drawing",
  "letters",
]);
export type ActivityTypeEnum = z.infer<typeof ActivityTypeEnum>;

export const Difficulty = z.enum(["easy", "medium", "hard"]);
export type Difficulty = z.infer<typeof Difficulty>;

export const Theme = z.enum(["portugues", "matematica", "mundo", "arte"]);
export type Theme = z.infer<typeof Theme>;

export const GeneratedActivity = z.object({
  id: z.string(),
  type: ActivityTypeEnum,
  title: z.string(),
  instructions: z.string(),
  parentIntro: z.string().nullable().optional(),
  objective: z.string().nullable().optional(),
  items: z.array(z.unknown()).default([]),
  prompt: z.string().nullable().optional(),
  content: z.string().nullable().optional(),
  difficulty: Difficulty.default("easy"),
  estimatedMinutes: z.number().int().min(3).max(20),
});
export type GeneratedActivity = z.infer<typeof GeneratedActivity>;

export const GeneratedStage = z.object({
  id: z.string(),
  order: z.number().int().min(0),
  title: z.string(),
  description: z.string(),
  expectedOutcomes: z.array(z.string()).default([]),
  durationMinutes: z.number().int().min(10).max(30),
  activities: z.array(GeneratedActivity).min(2).max(3),
});
export type GeneratedStage = z.infer<typeof GeneratedStage>;

export const GeneratedChapter = z.object({
  id: z.string(),
  theme: Theme,
  title: z.string(),
  description: z.string(),
  expectedOutcomes: z.array(z.string()).default([]),
  stages: z.array(GeneratedStage).min(5).max(7),
});
export type GeneratedChapter = z.infer<typeof GeneratedChapter>;

export const Curriculum = z.object({
  childId: z.string(),
  chapters: z.array(GeneratedChapter).length(4),
});
export type Curriculum = z.infer<typeof Curriculum>;

export const GenerateCurriculumInput = z.object({
  child: ChildInput,
});
export type GenerateCurriculumInput = z.infer<typeof GenerateCurriculumInput>;

export const GenerateExtraActivityInput = z.object({
  child: ChildInput,
  theme: Theme,
  stageId: z.string(),
  stageTitle: z.string(),
  stageDescription: z.string(),
  existingTypes: z.array(ActivityTypeEnum).default([]),
  existingTitles: z.array(z.string()).default([]),
});
export type GenerateExtraActivityInput = z.infer<typeof GenerateExtraActivityInput>;

// ── Prova (gerador de provas avulso) ────────────────────────────────────────

export const ProvaQuestionKind = z.enum(["multiple_choice", "open"]);
export type ProvaQuestionKind = z.infer<typeof ProvaQuestionKind>;

export const QuestionMode = z.enum(["multiple_choice", "open", "mixed"]);
export type QuestionMode = z.infer<typeof QuestionMode>;

export const ProvaDifficulty = z.enum(["facil", "medio", "dificil"]);
export type ProvaDifficulty = z.infer<typeof ProvaDifficulty>;

export const DifficultyMix = z.object({
  facil: z.number().int().min(0).max(30).default(0),
  medio: z.number().int().min(0).max(30).default(8),
  dificil: z.number().int().min(0).max(30).default(0),
});
export type DifficultyMix = z.infer<typeof DifficultyMix>;

export const ProvaQuestion = z.object({
  number: z.number().int(),
  theme: Theme,
  kind: ProvaQuestionKind.default("multiple_choice"),
  difficulty: ProvaDifficulty.default("medio"),
  statement: z.string(),
  options: z.array(z.string()).max(5).default([]),
  correctIndex: z.number().int().min(0).nullable().default(null),
  expectedAnswer: z.string().optional().default(""),
  explanation: z.string(),
  imagePrompt: z.string().optional().default(""),
  imageUrl: z.string().nullable().optional().default(null),
});
export type ProvaQuestion = z.infer<typeof ProvaQuestion>;

export const Prova = z.object({
  title: z.string(),
  ageYears: z.number().int(),
  themes: z.array(Theme),
  context: z.string().optional().default(""),
  instructions: z.string(),
  questions: z.array(ProvaQuestion).min(1),
});
export type Prova = z.infer<typeof Prova>;

export const GenerateProvaInput = z.object({
  ageYears: z.number().int().min(2).max(12),
  themes: z.array(Theme).min(1),
  questionMode: QuestionMode.default("multiple_choice"),
  difficultyMix: DifficultyMix,
  withImages: z.boolean().default(false),
  context: z.string().max(120).optional().default(""),
  notes: z.string().optional().default(""),
});
export type GenerateProvaInput = z.infer<typeof GenerateProvaInput>;

export const Activity = z.object({
  title: z
    .string()
    .describe("Título curto e convidativo, em português do Brasil."),
  why: z
    .string()
    .describe(
      "Por que essa atividade faz sentido para a(s) criança(s): 1-2 frases curtas ligando aos interesses, idade ou habilidade trabalhada. Evite jargão pedagógico.",
    ),
  howTo: z
    .string()
    .describe(
      "Passo a passo claro para o pai/mãe executar. 3 a 5 frases em tom caloroso e direto. Sem gerúndio em excesso.",
    ),
  durationMinutes: z
    .number()
    .describe(
      "Duração sugerida em minutos, como número inteiro entre 5 e 30 (inclusive). Respeite a preferência de tempo da família.",
    ),
  materials: z
    .array(z.string())
    .describe(
      "Lista de 3 a 6 materiais simples que a maioria das famílias tem em casa.",
    ),
  target: z
    .string()
    .describe(
      "Para quem é a atividade. Use o nome exato de UM dos filhos informados, OU a palavra 'family' se a atividade funciona para a família toda (irmãos juntos).",
    ),
});
export type Activity = z.infer<typeof Activity>;
