"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ageLabel,
  type Child,
  parseChapterId,
  THEME_META,
  type Theme,
} from "@after-school/core";
import type { GeneratedChapter, GeneratedStage } from "@after-school/types";
import { loadOnboarding } from "@/lib/onboarding-storage";
import { deleteChapter, loadCurriculum } from "@/lib/curriculum-storage";
import {
  getCompletedActivityIds,
  getCompletedStageIds,
} from "@/lib/chapters/progress";

type StageProgress = {
  stage: GeneratedStage;
  activitiesDone: number;
  activitiesTotal: number;
  completed: boolean;
};

export default function ChapterPage() {
  const router = useRouter();
  const params = useParams<{ childId: string; chapterId: string }>();
  const childId = params?.childId ?? "";
  const chapterId = params?.chapterId ?? "";

  const [child, setChild] = useState<Child | null>(null);
  const [chapter, setChapter] = useState<GeneratedChapter | null>(null);
  const [stages, setStages] = useState<StageProgress[]>([]);
  const [theme, setTheme] = useState<Theme | null>(null);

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
    const ch = curriculum?.chapters.find(
      (c) => c.theme === parsed.theme && c.id === chapterId,
    );
    if (!ch) {
      router.replace(`/criancas/${childId}`);
      return;
    }
    setChild(foundChild);
    setTheme(parsed.theme);
    setChapter(ch);
    const completedStageIds = getCompletedStageIds(chapterId);
    setStages(
      ch.stages.map((s) => {
        const doneIds = getCompletedActivityIds(chapterId, s.id);
        return {
          stage: s,
          activitiesDone: s.activities.filter((a) => doneIds.has(a.id)).length,
          activitiesTotal: s.activities.length,
          completed: completedStageIds.has(s.id),
        };
      }),
    );
  }, [childId, chapterId, router]);

  function handleDeleteChapter() {
    if (!chapter) return;
    const ok = window.confirm(
      `Excluir o capítulo "${chapter.title}"? Todas as trilhas e atividades dentro são apagadas — a mãe pode usar "Refazer capítulos" pra reconstruir tudo.`,
    );
    if (!ok) return;
    deleteChapter(childId, chapterId);
    router.replace(`/criancas/${childId}`);
  }

  if (!child || !chapter || !theme) return null;

  const meta = THEME_META[theme];
  const doneStages = stages.filter((s) => s.completed).length;
  const totalStages = stages.length;
  const pct = totalStages > 0 ? (doneStages / totalStages) * 100 : 0;

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-2xl px-5 pt-8 sm:px-6">
        <Link
          href={`/criancas/${childId}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Voltar
        </Link>

        <div className="mt-8">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary/80">
            {meta.short}
          </p>
          <h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
            {chapter.title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Capítulo de {child.name}, {ageLabel(child.birthDate)}. {chapter.description}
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
            {doneStages} / {totalStages}
          </span>
        </div>
      </header>

      {chapter.expectedOutcomes && chapter.expectedOutcomes.length > 0 && (
        <section className="mx-auto mt-8 w-full max-w-2xl px-5 sm:px-6">
          <div className="rounded-3xl border border-primary/20 bg-primary/[0.04] p-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary/80">
              O que é esperado neste capítulo
            </p>
            <ul className="mt-3 space-y-2">
              {chapter.expectedOutcomes.map((o) => (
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
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-serif text-xl">Trilhas</h2>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
            {totalStages} {totalStages === 1 ? "trilha" : "trilhas"}
          </span>
        </div>
        <div className="flex flex-col gap-3">
          {stages.map((sp, i) => (
            <StageRow
              key={sp.stage.id}
              childId={childId}
              chapterId={chapterId}
              index={i}
              progress={sp}
            />
          ))}
        </div>
      </section>

      <section className="mx-auto mt-10 w-full max-w-2xl px-5 pb-16 sm:px-6">
        <Button
          variant="outline"
          className="h-11 w-full rounded-full border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
          onClick={handleDeleteChapter}
        >
          <Trash2 className="mr-2 size-4" />
          Excluir este capítulo
        </Button>
      </section>
    </main>
  );
}

function StageRow({
  childId,
  chapterId,
  index,
  progress,
}: {
  childId: string;
  chapterId: string;
  index: number;
  progress: StageProgress;
}) {
  const { stage, activitiesDone, activitiesTotal, completed } = progress;
  const pct = activitiesTotal > 0 ? (activitiesDone / activitiesTotal) * 100 : 0;
  return (
    <Link
      href={`/criancas/${childId}/chapters/${chapterId}/trilhas/${stage.id}`}
      className={cn(
        "group flex items-center gap-4 rounded-2xl border p-4 transition",
        completed
          ? "border-primary/40 bg-primary/[0.04]"
          : "border-border bg-card hover:border-primary/40 hover:bg-primary/[0.02]",
      )}
    >
      <div
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full border-2 font-serif text-sm transition",
          completed
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-card text-muted-foreground",
        )}
      >
        {completed ? <Check className="size-5" /> : index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-serif text-base leading-tight text-foreground/90 group-hover:text-foreground">
          {stage.title}
        </p>
        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
          {stage.description}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted/60">
            <div
              className="h-full rounded-full bg-primary/70 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-muted-foreground">
            {activitiesDone}/{activitiesTotal}
          </span>
        </div>
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground/50 transition group-hover:text-primary" />
    </Link>
  );
}
