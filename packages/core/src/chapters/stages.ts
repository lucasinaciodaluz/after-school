import type { Theme } from "./types";
import generated from "./stages.json";

export type StageTemplate = {
  title: string;
  description: string;
  durationMinutes: number;
};

type ThemeStages = Record<string, StageTemplate[]>;
const STAGES = generated as Record<Theme, ThemeStages>;

const BAND_ORDER = ["0-2", "2-3", "3-4", "4-5", "5-6", "6+"];

/**
 * Retorna os 6 stages gerados para o tema/faixa. Faixas faltando caem
 * pra faixa imediatamente próxima (uma pra cada lado), com fallback final
 * pra qualquer faixa do tema.
 */
export function stagesFor(theme: Theme, bandId: string): StageTemplate[] {
  const themeStages = STAGES[theme] ?? {};
  if (themeStages[bandId]) return themeStages[bandId];

  const idx = BAND_ORDER.indexOf(bandId);
  if (idx >= 0) {
    for (let off = 1; off < BAND_ORDER.length; off++) {
      const lo = BAND_ORDER[idx - off];
      const hi = BAND_ORDER[idx + off];
      if (lo && themeStages[lo]) return themeStages[lo];
      if (hi && themeStages[hi]) return themeStages[hi];
    }
  }

  const first = Object.values(themeStages)[0];
  return first ?? [];
}
