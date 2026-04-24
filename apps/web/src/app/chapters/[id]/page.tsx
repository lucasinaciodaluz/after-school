"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, Flag, MapPin, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ageLabel,
  type Child,
  type OnboardingData,
  retriever,
  parseChapterId,
  THEME_META,
  type Chapter,
  type Stage,
} from "@after-school/core";
import { loadOnboarding } from "@/lib/onboarding-storage";
import {
  ensureSeeded,
  getCompletedStageIds,
  resetProgress,
  setStageCompleted,
} from "@/lib/chapters/progress";

export default function ChapterPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const chapterId = params?.id ?? "";

  const [data, setData] = useState<OnboardingData | null>(null);
  const [child, setChild] = useState<Child | null>(null);
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  useEffect(() => {
    const loaded = loadOnboarding();
    if (!loaded || loaded.children.length === 0) {
      router.replace("/onboarding");
      return;
    }
    const parsed = parseChapterId(chapterId);
    if (!parsed) {
      router.replace("/home");
      return;
    }
    const foundChild = loaded.children.find((c) => c.id === parsed.childId);
    if (!foundChild) {
      router.replace("/home");
      return;
    }
    const ch = retriever.getChapter(foundChild, parsed.theme);
    ensureSeeded(
      ch.id,
      ch.stages.map((s) => s.id),
    );
    const done = getCompletedStageIds(ch.id);
    const firstIncomplete = ch.stages.findIndex((s) => !done.has(s.id));
    setData(loaded);
    setChild(foundChild);
    setChapter(ch);
    setCompleted(done);
    setSelectedIndex(firstIncomplete === -1 ? ch.stages.length - 1 : firstIncomplete);
  }, [chapterId, router]);

  if (!data || !child || !chapter) return null;

  const meta = THEME_META[chapter.theme];
  const totalStages = chapter.stages.length;
  const completedCount = completed.size;
  const currentIndex = chapter.stages.findIndex((s) => !completed.has(s.id));
  const currentStageIndex = currentIndex === -1 ? totalStages - 1 : currentIndex;
  const selectedStage = chapter.stages[selectedIndex];
  const selectedIsCompleted = selectedStage
    ? completed.has(selectedStage.id)
    : false;

  function toggleSelected() {
    if (!chapter || !selectedStage) return;
    const next = setStageCompleted(
      chapter.id,
      selectedStage.id,
      !selectedIsCompleted,
    );
    setCompleted(new Set(next));
  }

  function reset() {
    if (!chapter) return;
    resetProgress(chapter.id);
    ensureSeeded(
      chapter.id,
      chapter.stages.map((s) => s.id),
    );
    const done = getCompletedStageIds(chapter.id);
    setCompleted(done);
    setSelectedIndex(0);
  }

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-2xl px-5 pt-8 sm:px-6">
        <div className="flex items-center justify-between">
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Voltar
          </Link>
          <button
            onClick={reset}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3.5" />
            Reiniciar trilha
          </button>
        </div>

        <div className="mt-8">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary/80">
            {meta.short}
          </p>
          <h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
            {chapter.title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Trilha de {child.name}, {ageLabel(child.birthDate)}. {chapter.description}
          </p>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted/60">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${(completedCount / totalStages) * 100}%` }}
            />
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {completedCount} / {totalStages}
          </span>
        </div>
      </header>

      <section className="mx-auto mt-10 w-full max-w-2xl px-5 sm:px-6">
        <TreasureMap
          stages={chapter.stages}
          completed={completed}
          currentIndex={currentStageIndex}
          selectedIndex={selectedIndex}
          onSelect={setSelectedIndex}
        />
      </section>

      <section className="mx-auto mt-10 w-full max-w-2xl px-5 pb-20 sm:px-6">
        {selectedStage && (
          <StageDetail
            stage={selectedStage}
            index={selectedIndex}
            total={totalStages}
            isCompleted={selectedIsCompleted}
            isCurrent={selectedIndex === currentStageIndex}
            onToggle={toggleSelected}
          />
        )}
      </section>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* Mapa de caça ao tesouro                                                    */
/* -------------------------------------------------------------------------- */

type NodeState = "done" | "current" | "upcoming";

function stateOf(
  index: number,
  completed: Set<string>,
  currentIndex: number,
  stages: Stage[],
): NodeState {
  if (completed.has(stages[index].id)) return "done";
  if (index === currentIndex) return "current";
  return "upcoming";
}

function TreasureMap({
  stages,
  completed,
  currentIndex,
  selectedIndex,
  onSelect,
}: {
  stages: Stage[];
  completed: Set<string>;
  currentIndex: number;
  selectedIndex: number;
  onSelect: (i: number) => void;
}) {
  const points = useMemo(
    () =>
      stages.map((_, i) => ({
        x: i % 2 === 0 ? 22 : 78,
        y: ((i + 0.5) / stages.length) * 100,
      })),
    [stages],
  );

  const pathD = useMemo(() => buildPath(points), [points]);
  const containerHeight = stages.length * 130;

  return (
    <div
      className="relative w-full rounded-3xl border border-border bg-gradient-to-b from-[oklch(0.97_0.02_80)] to-card p-4"
      style={{ height: `${containerHeight}px` }}
    >
      <svg
        className="absolute inset-4 h-[calc(100%-2rem)] w-[calc(100%-2rem)]"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <path
          d={pathD}
          fill="none"
          stroke="currentColor"
          className="text-primary/40"
          strokeWidth="0.6"
          strokeDasharray="1.4 1.8"
          strokeLinecap="round"
        />
      </svg>

      {stages.map((stage, i) => {
        const state = stateOf(i, completed, currentIndex, stages);
        const isSelected = i === selectedIndex;
        const p = points[i];
        return (
          <button
            key={stage.id}
            onClick={() => onSelect(i)}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 focus:outline-none"
            style={{
              left: `calc(${p.x}% + 0px)`,
              top: `${((i + 0.5) / stages.length) * 100}%`,
            }}
          >
            <StageNode index={i} state={state} selected={isSelected} isLast={i === stages.length - 1} />
            <span
              className={cn(
                "max-w-[110px] text-center font-serif text-xs leading-tight",
                state === "done" && "text-foreground/80",
                state === "current" && "text-primary",
                state === "upcoming" && "text-muted-foreground/70",
                isSelected && "underline decoration-dotted underline-offset-4",
              )}
            >
              {stage.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function StageNode({
  index,
  state,
  selected,
  isLast,
}: {
  index: number;
  state: NodeState;
  selected: boolean;
  isLast: boolean;
}) {
  const base =
    "flex size-12 items-center justify-center rounded-full border-2 font-serif text-base transition";
  const styles: Record<NodeState, string> = {
    done: "border-primary bg-primary text-primary-foreground",
    current: "border-primary bg-card text-primary shadow-[0_0_0_4px_oklch(0.52_0.08_155/0.15)]",
    upcoming: "border-border bg-card text-muted-foreground",
  };

  return (
    <span
      className={cn(
        base,
        styles[state],
        selected && "ring-2 ring-primary/40 ring-offset-2 ring-offset-card",
      )}
    >
      {state === "done" ? (
        <Check className="size-5" />
      ) : isLast && state !== "upcoming" ? (
        <Flag className="size-5" />
      ) : state === "current" ? (
        <MapPin className="size-5" />
      ) : (
        <span>{index + 1}</span>
      )}
    </span>
  );
}

function buildPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const midY = (a.y + b.y) / 2;
    d += ` C ${a.x} ${midY}, ${b.x} ${midY}, ${b.x} ${b.y}`;
  }
  return d;
}

/* -------------------------------------------------------------------------- */
/* Detalhe da etapa selecionada                                               */
/* -------------------------------------------------------------------------- */

function StageDetail({
  stage,
  index,
  total,
  isCompleted,
  isCurrent,
  onToggle,
}: {
  stage: Stage;
  index: number;
  total: number;
  isCompleted: boolean;
  isCurrent: boolean;
  onToggle: () => void;
}) {
  return (
    <article className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
          Etapa {index + 1} de {total}
        </span>
        <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
          {stage.durationMinutes} minutos
        </span>
        {isCompleted && (
          <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
            Concluída
          </span>
        )}
        {isCurrent && !isCompleted && (
          <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
            Você está aqui
          </span>
        )}
      </div>

      <h2 className="mt-5 font-serif text-2xl leading-tight tracking-tight sm:text-3xl">
        {stage.title}
      </h2>

      <p className="mt-4 leading-relaxed text-foreground/90">
        {stage.description}
      </p>

      <div className="mt-7">
        <Button
          onClick={onToggle}
          variant={isCompleted ? "outline" : "default"}
          className="h-12 w-full rounded-full sm:w-auto sm:px-8"
        >
          {isCompleted ? "Desmarcar" : "Marcar como feita"}
        </Button>
      </div>
    </article>
  );
}
