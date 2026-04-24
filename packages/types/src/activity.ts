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
