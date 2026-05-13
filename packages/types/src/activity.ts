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
  durationMinutes: z.number().int().min(10).max(30),
  activities: z.array(GeneratedActivity).min(2).max(3),
});
export type GeneratedStage = z.infer<typeof GeneratedStage>;

export const GeneratedChapter = z.object({
  id: z.string(),
  theme: Theme,
  title: z.string(),
  description: z.string(),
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
