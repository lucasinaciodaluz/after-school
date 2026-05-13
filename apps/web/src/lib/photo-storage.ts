/**
 * Local photo storage para fotos de conclusão de atividade.
 *
 * Fotos ficam SOMENTE no IndexedDB do navegador (privacidade total: nada vai
 * pro servidor). Cada foto é vinculada a uma atividade pela chave
 * `${chapterId}__${stageId}__${activityId}`.
 */

import { openDB, type IDBPDatabase } from "idb";

type StoredPhoto = {
  id: string;
  activityKey: string;
  blob: Blob;
  takenAt: number; // unix ms
};

const DB_NAME = "after-school";
const DB_VERSION = 1;
const STORE = "activity-photos";

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains(STORE)) {
          const s = d.createObjectStore(STORE, { keyPath: "id" });
          s.createIndex("byActivity", "activityKey", { unique: false });
        }
      },
    });
  }
  return dbPromise;
}

export function activityKey(
  chapterId: string,
  stageId: string,
  activityId: string,
): string {
  return `${chapterId}__${stageId}__${activityId}`;
}

/**
 * Comprime o arquivo pra no máximo 1280px no maior lado, JPEG 0.85. Reduz
 * substancialmente o consumo de IndexedDB sem prejudicar registros caseiros.
 */
export async function compressImage(
  file: Blob,
  maxDim = 1280,
  quality = 0.85,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * ratio);
  const h = Math.round(bitmap.height * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise<Blob>((resolve) => {
    canvas.toBlob(
      (b) => resolve(b ?? file),
      "image/jpeg",
      quality,
    );
  });
}

export async function addPhoto(
  key: string,
  blob: Blob,
): Promise<StoredPhoto> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredPhoto = {
    id,
    activityKey: key,
    blob,
    takenAt: Date.now(),
  };
  const d = await db();
  await d.put(STORE, record);
  return record;
}

export async function listPhotos(key: string): Promise<StoredPhoto[]> {
  const d = await db();
  const all = await d.getAllFromIndex(STORE, "byActivity", key);
  return all.sort((a, b) => b.takenAt - a.takenAt);
}

/**
 * Retorna TODAS as fotos da criança (de qualquer atividade). Usa o fato de
 * que o activityKey começa com `${chapterId}__` e que chapterId começa com
 * `${childId}__` (ver chapterId() em packages/core).
 */
export async function listAllPhotosForChild(
  childId: string,
): Promise<StoredPhoto[]> {
  const d = await db();
  const all: StoredPhoto[] = await d.getAll(STORE);
  return all
    .filter((p) => p.activityKey.startsWith(`${childId}__`))
    .sort((a, b) => b.takenAt - a.takenAt);
}

export async function deletePhoto(id: string): Promise<void> {
  const d = await db();
  await d.delete(STORE, id);
}

export type { StoredPhoto };
