export type Child = {
  id: string;
  name: string;
  birthDate: string;
  interests: string[];
  level: string;
};

export type OnboardingData = {
  numChildren: number | null;
  timePerDay: string;
  bestMoments: string[];
  children: Child[];
  goal: string;
  multiChildMode: string;
};

export type Suggestion = {
  title: string;
  why: string;
  howTo: string;
  durationMinutes: number;
  materials: string[];
  target: string;
};

export const TIME_OPTIONS = [
  { id: "ate-15", label: "Até 15 minutos" },
  { id: "15-30", label: "15 a 30 minutos" },
  { id: "30-60", label: "30 a 60 minutos" },
  { id: "varia", label: "Varia bastante" },
] as const;

export const MOMENTS = [
  { id: "manha", label: "De manhã" },
  { id: "antes-escola", label: "Antes da escola" },
  { id: "depois-escola", label: "Depois da escola" },
  { id: "antes-dormir", label: "Antes de dormir" },
  { id: "fim-de-semana", label: "Fim de semana" },
] as const;

export const INTERESTS = [
  { id: "correr", label: "Correr e escalar" },
  { id: "desenhar", label: "Desenhar e colorir" },
  { id: "historias", label: "Ouvir histórias" },
  { id: "musica", label: "Cantar e dançar" },
  { id: "numeros", label: "Mexer com números" },
  { id: "faz-de-conta", label: "Faz de conta" },
  { id: "natureza", label: "Natureza e bichos" },
  { id: "construir", label: "Construir e encaixar" },
] as const;

export const LEVELS = [
  { id: "explorando", label: "Explorando — ainda curte mais brincar livre" },
  { id: "nome", label: "Reconhece o próprio nome escrito" },
  { id: "letras", label: "Reconhece algumas letras" },
  { id: "palavras", label: "Já lê palavras simples" },
  { id: "prefiro-nao-dizer", label: "Prefiro não dizer" },
] as const;

export const GOALS = [
  { id: "norte", label: "Só ter um norte por onde começar" },
  { id: "habilidades", label: "Acompanhar habilidades de verdade" },
  { id: "rotina", label: "Manter uma rotina leve e consistente" },
  { id: "tudo", label: "Tudo isso acima" },
] as const;

export const MULTI_CHILD = [
  { id: "sim", label: "Sim, quero aprender a fazer com todos juntos" },
  { id: "1a1", label: "Prefiro momentos 1-a-1" },
  { id: "depende", label: "Depende do dia" },
] as const;

export function emptyChild(): Child {
  return {
    id: crypto.randomUUID(),
    name: "",
    birthDate: "",
    interests: [],
    level: "",
  };
}

export function ageInMonths(birthDate: string): number {
  if (!birthDate) return 0;
  const birth = new Date(birthDate);
  const now = new Date();
  const months =
    (now.getFullYear() - birth.getFullYear()) * 12 +
    (now.getMonth() - birth.getMonth());
  return Math.max(0, months);
}

export function ageLabel(birthDate: string): string {
  if (!birthDate) return "";
  const months = ageInMonths(birthDate);
  if (months < 24) return `${months} meses`;
  const years = Math.floor(months / 12);
  return years === 1 ? "1 ano" : `${years} anos`;
}

export const MAX_AGE_YEARS = 15;

export type BirthDateValidation = { ok: true } | { ok: false; reason: string };

// Mirror das regras do backend (`Child._validate_birth_date` em
// `apps/api/app/schemas.py`). Mudou aqui, mude lá também — senão o front
// libera o `Próximo` e o backend devolve 422 na hora de gerar o curriculum.
export function validateBirthDate(birthDate: string): BirthDateValidation {
  if (!birthDate) {
    return { ok: false, reason: "Informe a data de nascimento." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    return { ok: false, reason: "Data inválida." };
  }
  const d = new Date(birthDate + "T00:00:00");
  if (isNaN(d.getTime())) {
    return { ok: false, reason: "Data inválida." };
  }
  const now = new Date();
  if (d > now) {
    return { ok: false, reason: "A data não pode estar no futuro." };
  }
  if (now.getFullYear() - d.getFullYear() > MAX_AGE_YEARS) {
    return {
      ok: false,
      reason: `Idade fora da faixa (até ${MAX_AGE_YEARS} anos).`,
    };
  }
  return { ok: true };
}

export function interestLabel(id: string): string | undefined {
  return INTERESTS.find((x) => x.id === id)?.label;
}
