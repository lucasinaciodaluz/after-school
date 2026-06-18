"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Camera, Check, X } from "lucide-react";
import {
  ageLabel,
  THEME_META,
  type Theme,
} from "@after-school/core";
import type { GeneratedChapter } from "@after-school/types";
import { loadOnboarding } from "@/lib/onboarding-storage";
import { loadCurriculum } from "@/lib/curriculum-storage";
import {
  getActivityCompletedAt,
  getCompletedActivityIds,
  getCompletedStageIds,
} from "@/lib/chapters/progress";
import {
  listAllPhotosForChild,
  type StoredPhoto,
} from "@/lib/photo-storage";

type CompletedActivity = {
  chapterId: string;
  chapterTitle: string;
  theme: Theme;
  stageId: string;
  stageTitle: string;
  activityId: string;
  activityTitle: string;
  type: string;
  completedAt: number; // 0 = data desconhecida (migrado do formato antigo)
};

export default function HistoricoPage({
  params,
}: {
  params: Promise<{ childId: string }>;
}) {
  const { childId } = use(params);
  const [ready, setReady] = useState(false);
  const [childName, setChildName] = useState("");
  const [childBirth, setChildBirth] = useState("");
  const [chapters, setChapters] = useState<GeneratedChapter[]>([]);
  const [completedByChapter, setCompletedByChapter] = useState<
    Record<string, { stages: Set<string>; activities: number }>
  >({});
  const [allCompleted, setAllCompleted] = useState<CompletedActivity[]>([]);
  const [photos, setPhotos] = useState<StoredPhoto[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [viewer, setViewer] = useState<StoredPhoto | null>(null);

  useEffect(() => {
    const onboarding = loadOnboarding();
    const child = onboarding?.children.find((c) => c.id === childId);
    if (child) {
      setChildName(child.name);
      setChildBirth(child.birthDate);
    }
    const curriculum = loadCurriculum(childId);
    if (!curriculum) {
      setReady(true);
      return;
    }
    setChapters(curriculum.chapters);

    const completionsByChapter: Record<string, { stages: Set<string>; activities: number }> = {};
    const flat: CompletedActivity[] = [];
    for (const ch of curriculum.chapters) {
      const stages = getCompletedStageIds(ch.id);
      let activityCount = 0;
      for (const s of ch.stages) {
        const done = getCompletedActivityIds(ch.id, s.id);
        activityCount += done.size;
        for (const a of s.activities) {
          if (done.has(a.id)) {
            flat.push({
              chapterId: ch.id,
              chapterTitle: ch.title,
              theme: ch.theme,
              stageId: s.id,
              stageTitle: s.title,
              activityId: a.id,
              activityTitle: a.title,
              type: a.type,
              completedAt: getActivityCompletedAt(ch.id, s.id, a.id) ?? 0,
            });
          }
        }
      }
      completionsByChapter[ch.id] = { stages, activities: activityCount };
    }
    setCompletedByChapter(completionsByChapter);
    // Mais recente primeiro; quando o timestamp é 0 (dado migrado), vai pro
    // fim da lista — não tem como ordenar entre eles, então fica em ordem
    // natural do curriculum.
    flat.sort((a, b) => {
      if (a.completedAt === 0 && b.completedAt === 0) return 0;
      if (a.completedAt === 0) return 1;
      if (b.completedAt === 0) return -1;
      return b.completedAt - a.completedAt;
    });
    setAllCompleted(flat);

    listAllPhotosForChild(childId).then(setPhotos);
    setReady(true);
  }, [childId]);

  // Manage object URLs for photo thumbnails.
  useEffect(() => {
    const map: Record<string, string> = {};
    for (const p of photos) map[p.id] = URL.createObjectURL(p.blob);
    setPhotoUrls(map);
    return () => {
      for (const u of Object.values(map)) URL.revokeObjectURL(u);
    };
  }, [photos]);

  const totalActivitiesDone = allCompleted.length;
  const totalStagesDone = Object.values(completedByChapter).reduce(
    (s, x) => s + x.stages.size,
    0,
  );
  const totalActivitiesTotal = useMemo(
    () =>
      chapters.reduce(
        (sum, ch) =>
          sum + ch.stages.reduce((s, st) => s + st.activities.length, 0),
        0,
      ),
    [chapters],
  );

  if (!ready) return null;

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-3xl px-5 pt-10 sm:px-6">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Voltar
        </Link>

        <div className="mt-8">
          <p className="text-xs uppercase tracking-[0.18em] text-primary/80">
            Histórico
          </p>
          <h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
            {childName || "—"}
          </h1>
          {childBirth && (
            <p className="mt-1 text-sm text-muted-foreground">
              {ageLabel(childBirth)}
            </p>
          )}
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <Stat label="Atividades feitas" value={totalActivitiesDone} />
          <Stat
            label="Trilhas concluídas"
            value={totalStagesDone}
          />
          <Stat label="Fotos no registro" value={photos.length} />
        </div>
      </header>

      {chapters.length === 0 && (
        <section className="mx-auto mt-10 w-full max-w-3xl px-5 sm:px-6">
          <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
            Ainda não há curriculum gerado para essa criança.{" "}
            <Link href="/onboarding" className="text-primary underline">
              Refazer onboarding
            </Link>
            .
          </div>
        </section>
      )}

      {chapters.length > 0 && (
        <section className="mx-auto mt-10 w-full max-w-3xl px-5 sm:px-6">
          <h2 className="mb-4 font-serif text-xl">Progresso nas trilhas</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {chapters.map((ch) => {
              const totalAct = ch.stages.reduce(
                (s, st) => s + st.activities.length,
                0,
              );
              const doneAct = completedByChapter[ch.id]?.activities ?? 0;
              const doneStages = completedByChapter[ch.id]?.stages.size ?? 0;
              const meta = THEME_META[ch.theme];
              const pct = totalAct > 0 ? (doneAct / totalAct) * 100 : 0;
              return (
                <Link
                  key={ch.id}
                  href={`/criancas/${childId}/chapters/${ch.id}`}
                  className="group rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-primary/80">
                    {meta.short}
                  </p>
                  <p className="mt-1 font-serif text-base leading-tight">
                    {ch.title}
                  </p>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {doneStages}/{ch.stages.length} trilhas · {doneAct}/{totalAct}{" "}
                    atividades
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {photos.length > 0 && (
        <section className="mx-auto mt-10 w-full max-w-3xl px-5 sm:px-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-serif text-xl">Galeria</h2>
            <span className="text-xs text-muted-foreground">
              {photos.length} fotos
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setViewer(p)}
                className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted/40"
              >
                {photoUrls[p.id] && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={photoUrls[p.id]}
                    alt={`Foto de ${new Date(p.takenAt).toLocaleDateString("pt-BR")}`}
                    className="size-full object-cover transition group-hover:scale-105"
                  />
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {allCompleted.length > 0 && (
        <section className="mx-auto mt-10 w-full max-w-3xl px-5 pb-16 sm:px-6">
          <h2 className="mb-4 font-serif text-xl">Atividades feitas</h2>
          <div className="flex flex-col gap-2">
            {allCompleted.map((it) => (
              <Link
                key={`${it.chapterId}-${it.stageId}-${it.activityId}`}
                href={`/criancas/${childId}/chapters/${it.chapterId}/trilhas/${it.stageId}/atividades/${it.activityId}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-serif text-sm leading-tight">
                      {it.activityTitle}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {it.chapterTitle} · {it.stageTitle}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatRelativeDate(it.completedAt)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {allCompleted.length === 0 && photos.length === 0 && chapters.length > 0 && (
        <section className="mx-auto mt-10 w-full max-w-3xl px-5 pb-16 sm:px-6">
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            <Camera className="mx-auto mb-3 size-6 text-muted-foreground/60" />
            Ainda não há nada por aqui. Quando vocês fizerem uma atividade
            (ou tirarem uma foto), aparece neste histórico.
          </div>
        </section>
      )}

      {viewer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setViewer(null)}
        >
          <div
            className="relative max-h-full max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            {photoUrls[viewer.id] && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={photoUrls[viewer.id]}
                alt=""
                className="max-h-[85vh] max-w-full rounded-xl object-contain"
              />
            )}
            <button
              type="button"
              onClick={() => setViewer(null)}
              className="absolute right-2 top-2 inline-flex size-9 items-center justify-center rounded-full bg-white/90 text-foreground shadow hover:bg-white"
              aria-label="Fechar"
            >
              <X className="size-4" />
            </button>
            <p className="mt-2 text-center text-xs text-white/80">
              {new Date(viewer.takenAt).toLocaleString("pt-BR")}
            </p>
          </div>
        </div>
      )}
    </main>
  );
}

function formatRelativeDate(ts: number): string {
  if (!ts) return "—";
  const diff = Date.now() - ts;
  const day = 86400000;
  if (diff < day) return "hoje";
  if (diff < day * 2) return "ontem";
  if (diff < day * 7) return `há ${Math.floor(diff / day)} dias`;
  return new Date(ts).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 text-center">
      <p className="font-serif text-3xl text-primary">{value}</p>
      <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
    </div>
  );
}
