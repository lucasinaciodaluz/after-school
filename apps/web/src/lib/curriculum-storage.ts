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
