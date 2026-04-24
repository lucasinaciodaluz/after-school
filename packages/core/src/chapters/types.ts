export type Theme = "portugues" | "matematica" | "mundo" | "arte";

export type ThemeMeta = {
  id: Theme;
  label: string;
  short: string;
  blurb: string;
};

export const THEMES: Theme[] = ["portugues", "matematica", "mundo", "arte"];

export const THEME_META: Record<Theme, ThemeMeta> = {
  portugues: {
    id: "portugues",
    label: "Sons e letras",
    short: "Letras",
    blurb: "Ritmo, rimas e o caminho até ler a primeira palavra.",
  },
  matematica: {
    id: "matematica",
    label: "Números e formas",
    short: "Números",
    blurb: "Contar, comparar, enxergar padrões no mundo ao redor.",
  },
  mundo: {
    id: "mundo",
    label: "O mundo perto de mim",
    short: "Mundo",
    blurb: "Natureza, animais e os porquês das coisas do dia a dia.",
  },
  arte: {
    id: "arte",
    label: "Cores, sons e histórias",
    short: "Arte",
    blurb: "Expressão por desenho, música, teatro e invenção.",
  },
};

export type Stage = {
  id: string;
  order: number;
  title: string;
  description: string;
  durationMinutes: number;
};

export type Chapter = {
  id: string;
  childId: string;
  theme: Theme;
  title: string;
  description: string;
  ageBandId: string;
  stages: Stage[];
};
