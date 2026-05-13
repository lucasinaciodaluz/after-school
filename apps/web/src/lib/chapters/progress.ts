const KEY_PREFIX = "after-school:progress:";

function key(chapterId: string): string {
  return `${KEY_PREFIX}${chapterId}`;
}

type StoredProgress = {
  completedStageIds: string[];
  // Atividades concluídas dentro de cada stage. Chave = stageId, valor = ids.
  completedActivitiesByStage?: Record<string, string[]>;
};

function read(chapterId: string): StoredProgress | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(key(chapterId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredProgress;
  } catch {
    return null;
  }
}

function write(chapterId: string, value: StoredProgress): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(key(chapterId), JSON.stringify(value));
}

/**
 * Semeia o progresso na primeira visita: marca a primeira etapa como concluída
 * pra demonstrar visualmente como o mapa fica em andamento. Só roda 1 vez
 * por chapter.
 */
export function ensureSeeded(chapterId: string, stageIds: string[]): void {
  if (typeof window === "undefined") return;
  const existing = read(chapterId);
  if (existing) return;
  if (stageIds.length === 0) return;
  write(chapterId, {
    completedStageIds: [stageIds[0]],
    completedActivitiesByStage: {},
  });
}

export function getCompletedStageIds(chapterId: string): Set<string> {
  const stored = read(chapterId);
  return new Set(stored?.completedStageIds ?? []);
}

export function setStageCompleted(
  chapterId: string,
  stageId: string,
  completed: boolean,
): Set<string> {
  const stored = read(chapterId) ?? { completedStageIds: [] };
  const stages = new Set(stored.completedStageIds);
  if (completed) stages.add(stageId);
  else stages.delete(stageId);
  write(chapterId, {
    ...stored,
    completedStageIds: [...stages],
  });
  return stages;
}

export function getCompletedActivityIds(
  chapterId: string,
  stageId: string,
): Set<string> {
  const stored = read(chapterId);
  return new Set(stored?.completedActivitiesByStage?.[stageId] ?? []);
}

/**
 * Marca/desmarca uma atividade como concluída. Se a marcação fizer todas as
 * atividades do stage ficarem completas, o stage também é marcado como concluído
 * automaticamente. (Não desmarca o stage automaticamente — pra evitar "perder"
 * progresso quando a pessoa desmarca uma atividade.)
 *
 * Retorna o novo conjunto de atividades concluídas naquele stage.
 */
export function setActivityCompleted(
  chapterId: string,
  stageId: string,
  activityId: string,
  completed: boolean,
  allActivityIdsInStage: string[],
): Set<string> {
  const stored = read(chapterId) ?? { completedStageIds: [] };
  const map = { ...(stored.completedActivitiesByStage ?? {}) };
  const cur = new Set(map[stageId] ?? []);
  if (completed) cur.add(activityId);
  else cur.delete(activityId);
  map[stageId] = [...cur];

  const stages = new Set(stored.completedStageIds);
  if (
    completed &&
    allActivityIdsInStage.length > 0 &&
    allActivityIdsInStage.every((id) => cur.has(id))
  ) {
    stages.add(stageId);
  }

  write(chapterId, {
    completedStageIds: [...stages],
    completedActivitiesByStage: map,
  });
  return cur;
}

export function resetProgress(chapterId: string): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(key(chapterId));
}
