const KEY_PREFIX = "after-school:progress:";

function key(chapterId: string): string {
  return `${KEY_PREFIX}${chapterId}`;
}

/**
 * Formato persistido por chapter. Mapas de id → unix ms (quando foi marcado).
 * Timestamp 0 = concluído mas data desconhecida (vem da migração do formato
 * antigo, que só guardava o id).
 */
type StoredProgress = {
  stageCompletedAt: Record<string, number>;
  activityCompletedAt: Record<string, Record<string, number>>;
};

type LegacyStoredProgress = {
  completedStageIds?: string[];
  completedActivitiesByStage?: Record<string, string[]>;
};

function empty(): StoredProgress {
  return { stageCompletedAt: {}, activityCompletedAt: {} };
}

function read(chapterId: string): StoredProgress {
  if (typeof window === "undefined") return empty();
  const raw = localStorage.getItem(key(chapterId));
  if (!raw) return empty();
  try {
    const parsed = JSON.parse(raw) as Partial<StoredProgress> &
      LegacyStoredProgress;
    if (parsed.stageCompletedAt || parsed.activityCompletedAt) {
      return {
        stageCompletedAt: parsed.stageCompletedAt ?? {},
        activityCompletedAt: parsed.activityCompletedAt ?? {},
      };
    }
    // Migrate from the legacy id-only shape — timestamp 0 = data desconhecida.
    const stageCompletedAt: Record<string, number> = {};
    for (const id of parsed.completedStageIds ?? []) {
      stageCompletedAt[id] = 0;
    }
    const activityCompletedAt: Record<string, Record<string, number>> = {};
    for (const [sid, ids] of Object.entries(
      parsed.completedActivitiesByStage ?? {},
    )) {
      activityCompletedAt[sid] = {};
      for (const id of ids) activityCompletedAt[sid][id] = 0;
    }
    return { stageCompletedAt, activityCompletedAt };
  } catch {
    return empty();
  }
}

function write(chapterId: string, value: StoredProgress): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(key(chapterId), JSON.stringify(value));
}

/**
 * Semeia o progresso na primeira visita: marca a primeira etapa como concluída
 * pra demonstrar visualmente como o mapa fica em andamento. Só roda 1 vez por
 * chapter. Timestamp 0 (não conta como evento real no histórico).
 */
export function ensureSeeded(chapterId: string, stageIds: string[]): void {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(key(chapterId))) return;
  if (stageIds.length === 0) return;
  write(chapterId, {
    stageCompletedAt: { [stageIds[0]]: 0 },
    activityCompletedAt: {},
  });
}

export function getCompletedStageIds(chapterId: string): Set<string> {
  return new Set(Object.keys(read(chapterId).stageCompletedAt));
}

export function getStageCompletedAt(
  chapterId: string,
  stageId: string,
): number | null {
  const ts = read(chapterId).stageCompletedAt[stageId];
  return ts === undefined ? null : ts;
}

export function setStageCompleted(
  chapterId: string,
  stageId: string,
  completed: boolean,
): Set<string> {
  const stored = read(chapterId);
  if (completed) stored.stageCompletedAt[stageId] = Date.now();
  else delete stored.stageCompletedAt[stageId];
  write(chapterId, stored);
  return new Set(Object.keys(stored.stageCompletedAt));
}

export function getCompletedActivityIds(
  chapterId: string,
  stageId: string,
): Set<string> {
  const map = read(chapterId).activityCompletedAt[stageId] ?? {};
  return new Set(Object.keys(map));
}

export function getActivityCompletedAt(
  chapterId: string,
  stageId: string,
  activityId: string,
): number | null {
  const ts = read(chapterId).activityCompletedAt[stageId]?.[activityId];
  return ts === undefined ? null : ts;
}

/**
 * Marca/desmarca uma atividade como concluída. Se a marcação fizer todas as
 * atividades do stage ficarem completas, o stage também é marcado como
 * concluído automaticamente. Não desmarca o stage automaticamente.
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
  const stored = read(chapterId);
  const map = { ...(stored.activityCompletedAt[stageId] ?? {}) };
  const now = Date.now();
  if (completed) map[activityId] = now;
  else delete map[activityId];
  stored.activityCompletedAt[stageId] = map;

  const allDone =
    allActivityIdsInStage.length > 0 &&
    allActivityIdsInStage.every((id) => map[id] !== undefined);
  if (completed && allDone) {
    stored.stageCompletedAt[stageId] = now;
  }

  write(chapterId, stored);
  return new Set(Object.keys(map));
}

export function resetProgress(chapterId: string): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(key(chapterId));
}
