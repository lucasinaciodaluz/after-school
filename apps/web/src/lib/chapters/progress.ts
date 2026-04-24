const KEY_PREFIX = "after-school:progress:";

function key(chapterId: string): string {
  return `${KEY_PREFIX}${chapterId}`;
}

type StoredProgress = {
  completedStageIds: string[];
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
  write(chapterId, { completedStageIds: [stageIds[0]] });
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
  const current = getCompletedStageIds(chapterId);
  if (completed) current.add(stageId);
  else current.delete(stageId);
  write(chapterId, { completedStageIds: [...current] });
  return current;
}

export function resetProgress(chapterId: string): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(key(chapterId));
}
