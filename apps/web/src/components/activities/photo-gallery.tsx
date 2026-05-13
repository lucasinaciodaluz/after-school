"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, RefreshCw, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  addPhoto,
  compressImage,
  deletePhoto,
  listPhotos,
  type StoredPhoto,
} from "@/lib/photo-storage";

export function PhotoGallery({ activityKey }: { activityKey: string }) {
  const [photos, setPhotos] = useState<StoredPhoto[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [pendingFile, setPendingFile] = useState<Blob | null>(null);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    listPhotos(activityKey).then((list) => {
      if (cancelled) return;
      setPhotos(list);
    });
    return () => {
      cancelled = true;
    };
  }, [activityKey]);

  // Manage object URLs for stored thumbnails.
  useEffect(() => {
    const map: Record<string, string> = {};
    for (const p of photos) {
      map[p.id] = URL.createObjectURL(p.blob);
    }
    setUrls(map);
    return () => {
      for (const u of Object.values(map)) URL.revokeObjectURL(u);
    };
  }, [photos]);

  function openPicker() {
    fileInputRef.current?.click();
  }

  async function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const compressed = await compressImage(file);
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    setPendingFile(compressed);
    setPendingUrl(URL.createObjectURL(compressed));
  }

  function cancelPending() {
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    setPendingFile(null);
    setPendingUrl(null);
  }

  async function savePending() {
    if (!pendingFile) return;
    setSaving(true);
    try {
      const saved = await addPhoto(activityKey, pendingFile);
      setPhotos((prev) => [saved, ...prev]);
      cancelPending();
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    await deletePhoto(id);
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    if (viewerId === id) setViewerId(null);
  }

  const viewerPhoto = viewerId ? photos.find((p) => p.id === viewerId) : null;

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
            Registro em foto
          </p>
          <p className="mt-1 text-sm text-foreground/80">
            Bata uma foto da criança fazendo a atividade pra guardar de lembrança.
          </p>
        </div>
        <Button
          onClick={openPicker}
          variant="outline"
          className="h-10 rounded-full"
        >
          <Camera className="mr-2 size-4" />
          Tirar foto
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={onFileChosen}
          className="hidden"
        />
      </div>

      {pendingUrl && (
        <div className="mt-4 rounded-xl border border-primary/30 bg-primary/[0.04] p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={pendingUrl}
            alt="Pré-visualização"
            className="mx-auto max-h-80 rounded-lg object-contain"
          />
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={cancelPending}
              disabled={saving}
              className="h-10 rounded-full"
            >
              <RefreshCw className="mr-2 size-4" />
              Refazer
            </Button>
            <Button
              onClick={savePending}
              disabled={saving}
              className="h-10 rounded-full"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="mr-2 size-4" />
                  Salvar foto
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {photos.length > 0 && (
        <div className="mt-5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {photos.length} foto{photos.length === 1 ? "" : "s"} salva
            {photos.length === 1 ? "" : "s"}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setViewerId(p.id)}
                className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted/40"
              >
                {urls[p.id] && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={urls[p.id]}
                    alt={`Foto de ${new Date(p.takenAt).toLocaleDateString("pt-BR")}`}
                    className="size-full object-cover transition group-hover:scale-105"
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {viewerPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setViewerId(null)}
        >
          <div
            className="relative max-h-full max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            {urls[viewerPhoto.id] && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={urls[viewerPhoto.id]}
                alt=""
                className="max-h-[85vh] max-w-full rounded-xl object-contain"
              />
            )}
            <div className="absolute right-2 top-2 flex gap-2">
              <button
                type="button"
                onClick={() => remove(viewerPhoto.id)}
                className="inline-flex size-9 items-center justify-center rounded-full bg-white/90 text-destructive shadow hover:bg-white"
                aria-label="Apagar foto"
              >
                <Trash2 className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewerId(null)}
                className="inline-flex size-9 items-center justify-center rounded-full bg-white/90 text-foreground shadow hover:bg-white"
                aria-label="Fechar"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-white/80">
              {new Date(viewerPhoto.takenAt).toLocaleString("pt-BR")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
