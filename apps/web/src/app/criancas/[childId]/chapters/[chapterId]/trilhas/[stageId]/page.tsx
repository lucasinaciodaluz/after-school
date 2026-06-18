"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, Flag, MapPin, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ageLabel,
  type Child,
  parseChapterId,
  THEME_META,
  type Theme,
} from "@after-school/core";
import type {
  GeneratedActivity,
  GeneratedChapter,
  GeneratedStage,
} from "@after-school/types";
import { loadOnboarding } from "@/lib/onboarding-storage";
import {
  deleteActivity,
  deleteStage,
  loadCurriculum,
} from "@/lib/curriculum-storage";
import {
  getCompletedActivityIds,
  setStageCompleted,
} from "@/lib/chapters/progress";

const TYPE_LABELS: Record<string, string> = {
  quiz: "Quiz",
  matching: "Pareamento",
  ordering: "Ordenação",
  fill_blank: "Completar",
  tracing: "Traçado",
  drawing: "Desenho",
  letters: "Letras",
};

export default function StagePage() {
  const router = useRouter();
  const params = useParams<{
    childId: string;
    chapterId: string;
    stageId: string;
  }>();
  const childId = params?.childId ?? "";
  const chapterId = params?.chapterId ?? "";
  const stageId = params?.stageId ?? "";

  const [child, setChild] = useState<Child | null>(null);
  const [chapter, setChapter] = useState<GeneratedChapter | null>(null);
  const [stage, setStage] = useState<GeneratedStage | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [doneActivities, setDoneActivities] = useState<Set<string>>(new Set());

  useEffect(() => {
    const onb = loadOnboarding();
    if (!onb || onb.children.length === 0) {
      router.replace("/onboarding");
      return;
    }
    const foundChild = onb.children.find((c) => c.id === childId);
    if (!foundChild) {
      router.replace("/home");
      return;
    }
    const parsed = parseChapterId(chapterId);
    if (!parsed || parsed.childId !== childId) {
      router.replace(`/criancas/${childId}`);
      return;
    }
    const curriculum = loadCurriculum(childId);
    const ch = curriculum?.chapters.find((c) => c.id === chapterId);
    const st = ch?.stages.find((s) => s.id === stageId);
    if (!ch || !st) {
      router.replace(`/criancas/${childId}/chapters/${chapterId}`);
      return;
    }
    setChild(foundChild);
    setTheme(parsed.theme);
    setChapter(ch);
    setStage(st);
    setDoneActivities(getCompletedActivityIds(chapterId, stageId));
  }, [childId, chapterId, stageId, router]);

  function handleDeleteStage() {
    if (!stage) return;
    const ok = window.confirm(
      `Excluir a trilha "${stage.title}"? As atividades dentro também são apagadas.`,
    );
    if (!ok) return;
    deleteStage(childId, chapterId, stageId);
    router.replace(`/criancas/${childId}/chapters/${chapterId}`);
  }

  function handleDeleteActivity(activityId: string) {
    if (!stage) return;
    const ok = window.confirm("Excluir esta atividade?");
    if (!ok) return;
    deleteActivity(childId, chapterId, stageId, activityId);
    // Atualiza stage local sem recarregar tudo.
    setStage({
      ...stage,
      activities: stage.activities.filter((a) => a.id !== activityId),
    });
  }

  function toggleStageDone() {
    if (!stage) return;
    const isDone = stage.activities.length > 0 &&
      stage.activities.every((a) => doneActivities.has(a.id));
    setStageCompleted(chapterId, stageId, !isDone);
  }

  if (!child || !chapter || !stage || !theme) return null;

  const meta = THEME_META[theme];
  const total = stage.activities.length;
  const done = stage.activities.filter((a) => doneActivities.has(a.id)).length;
  const pct = total > 0 ? (done / total) * 100 : 0;
  const stageDone = total > 0 && done === total;

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-2xl px-5 pt-8 sm:px-6">
        <Link
          href={`/criancas/${childId}/chapters/${chapterId}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Voltar
        </Link>

        <div className="mt-8">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary/80">
            {meta.short} · {chapter.title}
          </p>
          <h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
            {stage.title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {stage.description}
          </p>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted/60">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {done} / {total}
          </span>
        </div>

        <div className="mt-4 text-xs text-muted-foreground">
          Para {child.name}, {ageLabel(child.birthDate)} · {stage.durationMinutes} min
        </div>
      </header>

      {stage.expectedOutcomes && stage.expectedOutcomes.length > 0 && (
        <section className="mx-auto mt-8 w-full max-w-2xl px-5 sm:px-6">
          <div className="rounded-3xl border border-primary/20 bg-primary/[0.04] p-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary/80">
              O que é esperado nesta trilha
            </p>
            <ul className="mt-3 space-y-2">
              {stage.expectedOutcomes.map((o) => (
                <li key={o} className="flex gap-2 text-sm text-foreground/85">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary/70" />
                  <span className="leading-relaxed">{o}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="mx-auto mt-8 w-full max-w-2xl px-5 sm:px-6">
        <ActivitiesMap
          theme={theme}
          activities={stage.activities}
          done={doneActivities}
          childId={childId}
          chapterId={chapterId}
          stageId={stage.id}
        />
      </section>

      <section className="mx-auto mt-6 w-full max-w-2xl px-5 sm:px-6">
        <div className="flex flex-col gap-3">
          {stage.activities.map((a) => (
            <ActivityRow
              key={a.id}
              activity={a}
              childId={childId}
              chapterId={chapterId}
              stageId={stage.id}
              done={doneActivities.has(a.id)}
              onDelete={() => handleDeleteActivity(a.id)}
            />
          ))}
        </div>
      </section>

      <section className="mx-auto mt-8 w-full max-w-2xl px-5 sm:px-6">
        <Button
          onClick={toggleStageDone}
          variant={stageDone ? "outline" : "default"}
          className="h-12 w-full rounded-full"
        >
          {stageDone ? "Desmarcar trilha" : "Marcar trilha como feita"}
        </Button>
      </section>

      <section className="mx-auto mt-6 w-full max-w-2xl px-5 pb-16 sm:px-6">
        <Button
          variant="outline"
          className="h-11 w-full rounded-full border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
          onClick={handleDeleteStage}
        >
          <Trash2 className="mr-2 size-4" />
          Excluir esta trilha
        </Button>
      </section>
    </main>
  );
}

/* ─ Mapa de atividades ─────────────────────────────────────────────────── */

function ActivitiesMap({
  theme,
  activities,
  done,
  childId,
  chapterId,
  stageId,
}: {
  theme: Theme;
  activities: GeneratedActivity[];
  done: Set<string>;
  childId: string;
  chapterId: string;
  stageId: string;
}) {
  const points = useMemo(
    () =>
      activities.map((_, i) => ({
        x: i % 2 === 0 ? 22 : 78,
        y: ((i + 0.5) / Math.max(activities.length, 1)) * 100,
      })),
    [activities],
  );
  const firstIncomplete = activities.findIndex((a) => !done.has(a.id));
  const currentIndex = firstIncomplete === -1 ? activities.length - 1 : firstIncomplete;
  const height = Math.max(activities.length * 130, 260);
  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl border border-border"
      style={{
        height: `${height}px`,
        backgroundImage: `url(/maps/${theme}.png)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-card/15" aria-hidden />
      {activities.map((a, i) => {
        const state: "done" | "current" | "upcoming" = done.has(a.id)
          ? "done"
          : i === currentIndex
            ? "current"
            : "upcoming";
        const p = points[i];
        const isLast = i === activities.length - 1;
        return (
          <Link
            key={a.id}
            href={`/criancas/${childId}/chapters/${chapterId}/trilhas/${stageId}/atividades/${a.id}`}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 focus:outline-none"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            <span
              className={cn(
                "flex size-12 items-center justify-center rounded-full border-2 font-serif text-base transition",
                state === "done" &&
                  "border-primary bg-primary text-primary-foreground",
                state === "current" &&
                  "border-primary bg-card text-primary shadow-[0_0_0_4px_oklch(0.52_0.08_155/0.15)]",
                state === "upcoming" && "border-border bg-card text-muted-foreground",
              )}
            >
              {state === "done" ? (
                <Check className="size-5" />
              ) : isLast && state !== "upcoming" ? (
                <Flag className="size-5" />
              ) : state === "current" ? (
                <MapPin className="size-5" />
              ) : (
                <span>{i + 1}</span>
              )}
            </span>
            <span
              className={cn(
                "max-w-[140px] rounded-md bg-card/85 px-1.5 py-0.5 text-center font-serif text-xs leading-tight shadow-sm backdrop-blur-sm",
                state === "current" ? "text-primary" : "text-foreground/80",
              )}
            >
              {a.title}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function ActivityRow({
  activity,
  childId,
  chapterId,
  stageId,
  done,
  onDelete,
}: {
  activity: GeneratedActivity;
  childId: string;
  chapterId: string;
  stageId: string;
  done: boolean;
  onDelete: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border p-4 transition",
        done
          ? "border-primary/40 bg-primary/[0.04]"
          : "border-border bg-card",
      )}
    >
      <Link
        href={`/criancas/${childId}/chapters/${chapterId}/trilhas/${stageId}/atividades/${activity.id}`}
        className="flex flex-1 items-center gap-3 min-w-0"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider">
            <span className="text-primary/80">
              {TYPE_LABELS[activity.type] ?? activity.type}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">
              {activity.estimatedMinutes} min
            </span>
          </div>
          <p className="mt-1 font-serif text-base leading-tight">
            {activity.title}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground line-clamp-2">
            {activity.instructions}
          </p>
        </div>
      </Link>
      <button
        type="button"
        onClick={onDelete}
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground/60 transition hover:bg-destructive/10 hover:text-destructive"
        aria-label="Excluir atividade"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
