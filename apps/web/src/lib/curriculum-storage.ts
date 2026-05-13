import type { Curriculum, GeneratedActivity, Theme } from "@after-school/types";

// One curriculum per child. Persisted in localStorage so generation is
// one-time per browser (until the user clears storage or re-onboards).
const STORAGE_KEY = (childId: string) => `after-school:curriculum:${childId}`;

export function saveCurriculum(c: Curriculum): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY(c.childId), JSON.stringify(c));
}

export function loadCurriculum(childId: string): Curriculum | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(STORAGE_KEY(childId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Curriculum;
  } catch {
    return null;
  }
}

export function clearCurriculum(childId: string): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY(childId));
}

/**
 * Anexa uma atividade extra a um stage existente do curriculum. Mantém id único
 * (se colidir, gera sufixo). Retorna a atividade salva (com o id final).
 */
export function appendActivityToStage(
  childId: string,
  theme: Theme,
  stageId: string,
  activity: GeneratedActivity,
): GeneratedActivity | null {
  const c = loadCurriculum(childId);
  if (!c) return null;
  const chapter = c.chapters.find((ch) => ch.theme === theme);
  if (!chapter) return null;
  const stage = chapter.stages.find((s) => s.id === stageId);
  if (!stage) return null;

  const existing = new Set(stage.activities.map((a) => a.id));
  let id = activity.id || "extra";
  if (existing.has(id)) {
    let n = 2;
    while (existing.has(`${id}-${n}`)) n++;
    id = `${id}-${n}`;
  }
  const saved = { ...activity, id };
  stage.activities.push(saved);
  saveCurriculum(c);
  return saved;
}
