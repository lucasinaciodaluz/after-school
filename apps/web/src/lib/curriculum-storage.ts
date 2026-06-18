import type {
  Curriculum,
  GeneratedActivity,
  GeneratedChapter,
  Theme,
} from "@after-school/types";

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
 * Apaga curriculum + progresso de TODOS os chapters daquele filho.
 * Útil pro fluxo "Refazer trilhas" — depois disso a chamada de
 * `api.generateCurriculum({ child })` recria do zero.
 *
 * (As fotos no IndexedDB ficam intactas; histórico visual preserva.)
 */
export function clearCurriculumAndProgress(
  childId: string,
  themes: readonly Theme[] = ["portugues", "matematica", "mundo", "arte"],
): void {
  if (typeof window === "undefined") return;
  // Apaga curriculum.
  localStorage.removeItem(STORAGE_KEY(childId));
  // Apaga progresso de cada chapter (chave: 'after-school:progress:{chapterId}').
  for (const theme of themes) {
    localStorage.removeItem(`after-school:progress:${childId}__${theme}`);
  }
}

/**
 * Acha a próxima atividade pendente da criança, varrendo os chapters em ordem
 * fixa (português → matemática → mundo → arte). Dentro de cada chapter, pega
 * o primeiro stage com atividade não concluída, e dentro dele a primeira
 * atividade não concluída.
 *
 * Retorna `null` se tudo está completo ou se não há curriculum.
 *
 * `isActivityDone(chapterId, stageId, activityId)` é injetado pelo caller
 * (vem do progress.ts) pra evitar acoplamento circular entre os módulos.
 */
export type NextPending = {
  childId: string;
  chapterId: string;
  chapterTitle: string;
  chapterTheme: GeneratedChapter["theme"];
  stageId: string;
  stageTitle: string;
  stageDescription: string;
  activity: GeneratedActivity;
};

export function findNextPendingActivity(
  childId: string,
  isActivityDone: (
    chapterId: string,
    stageId: string,
    activityId: string,
  ) => boolean,
): NextPending | null {
  const c = loadCurriculum(childId);
  if (!c) return null;
  const order: GeneratedChapter["theme"][] = [
    "portugues",
    "matematica",
    "mundo",
    "arte",
  ];
  const chaptersInOrder = order
    .map((t) => c.chapters.find((ch) => ch.theme === t))
    .filter((x): x is GeneratedChapter => Boolean(x));
  for (const chapter of chaptersInOrder) {
    for (const stage of chapter.stages) {
      for (const activity of stage.activities) {
        if (!isActivityDone(chapter.id, stage.id, activity.id)) {
          return {
            childId,
            chapterId: chapter.id,
            chapterTitle: chapter.title,
            chapterTheme: chapter.theme,
            stageId: stage.id,
            stageTitle: stage.title,
            stageDescription: stage.description,
            activity,
          };
        }
      }
    }
  }
  return null;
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

/* ─ Exclusões (mãe controla o que sobra no curriculum) ───────────────────── */

/**
 * Remove um chapter inteiro do curriculum + apaga o progresso daquele chapter.
 * Não regenera nada — fica um vazio no lugar; a mãe pode usar "Refazer trilhas"
 * pra reconstruir tudo.
 */
export function deleteChapter(childId: string, chapterId: string): void {
  const c = loadCurriculum(childId);
  if (!c) return;
  c.chapters = c.chapters.filter((ch) => ch.id !== chapterId);
  saveCurriculum(c);
  if (typeof window !== "undefined") {
    localStorage.removeItem(`after-school:progress:${chapterId}`);
  }
}

/** Remove um stage de dentro de um chapter. Progresso do stage também some. */
export function deleteStage(
  childId: string,
  chapterId: string,
  stageId: string,
): void {
  const c = loadCurriculum(childId);
  if (!c) return;
  const chapter = c.chapters.find((ch) => ch.id === chapterId);
  if (!chapter) return;
  chapter.stages = chapter.stages
    .filter((s) => s.id !== stageId)
    .map((s, i) => ({ ...s, order: i }));
  saveCurriculum(c);
  // Remove progresso só do stage (sem mexer no resto do chapter).
  if (typeof window !== "undefined") {
    const key = `after-school:progress:${chapterId}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          stageCompletedAt?: Record<string, number>;
          activityCompletedAt?: Record<string, Record<string, number>>;
        };
        if (parsed.stageCompletedAt) delete parsed.stageCompletedAt[stageId];
        if (parsed.activityCompletedAt) delete parsed.activityCompletedAt[stageId];
        localStorage.setItem(key, JSON.stringify(parsed));
      } catch {
        // ignore corruption
      }
    }
  }
}

/** Remove uma atividade de dentro de um stage. */
export function deleteActivity(
  childId: string,
  chapterId: string,
  stageId: string,
  activityId: string,
): void {
  const c = loadCurriculum(childId);
  if (!c) return;
  const chapter = c.chapters.find((ch) => ch.id === chapterId);
  if (!chapter) return;
  const stage = chapter.stages.find((s) => s.id === stageId);
  if (!stage) return;
  stage.activities = stage.activities.filter((a) => a.id !== activityId);
  saveCurriculum(c);
  if (typeof window !== "undefined") {
    const key = `after-school:progress:${chapterId}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          activityCompletedAt?: Record<string, Record<string, number>>;
        };
        if (parsed.activityCompletedAt?.[stageId]) {
          delete parsed.activityCompletedAt[stageId][activityId];
          localStorage.setItem(key, JSON.stringify(parsed));
        }
      } catch {
        // ignore corruption
      }
    }
  }
}
