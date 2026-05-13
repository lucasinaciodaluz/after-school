"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, Flag, MapPin, Play, RotateCcw } from "lucide-react";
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
import type { GeneratedActivity, GeneratedChapter } from "@after-school/types";
import { loadOnboarding } from "@/lib/onboarding-storage";
import { loadCurriculum } from "@/lib/curriculum-storage";
import {
  ensureSeeded,
  getCompletedActivityIds,
  getCompletedStageIds,
  resetProgress,
  setStageCompleted,
} from "@/lib/chapters/progress";

// Stage no curriculum tem activities embarcadas; mantemos compat com o tipo
// estático original (Stage) e carregamos as activities por id de stage.
type StageWithActivities = Stage & { activities?: GeneratedActivity[] };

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
    // Prefer per-child curriculum (RAG-generated). Fall back to static stages
    // for legacy onboardings that didn't run the generator.
    const curriculum = loadCurriculum(foundChild.id);
    const generated = curriculum?.chapters.find(
      (c: GeneratedChapter) => c.theme === parsed.theme,
    );
    const ch: Chapter = generated
      ? {
          id: chapterId,
          childId: foundChild.id,
          theme: parsed.theme,
          title: generated.title,
          description: generated.description,
          ageBandId: "",
          stages: generated.stages.map((s) => ({
            id: s.id,
            order: s.order,
            title: s.title,
            description: s.description,
            durationMinutes: s.durationMinutes,
            // attached for the StageDetail card below; not in static type
            activities: s.activities,
          } as StageWithActivities)),
        }
      : retriever.getChapter(foundChild, parsed.theme);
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
          theme={chapter.theme}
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
            stage={selectedStage as StageWithActivities}
            chapterId={chapter.id}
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
  theme,
  stages,
  completed,
  currentIndex,
  selectedIndex,
  onSelect,
}: {
  theme: string;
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

  const containerHeight = stages.length * 140;

  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl border border-border"
      style={{
        height: `${containerHeight}px`,
        backgroundImage: `url(/maps/${theme}.png)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      {/* Soft overlay to keep stage labels readable on top of the map. */}
      <div className="pointer-events-none absolute inset-0 bg-card/15" aria-hidden />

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
                "max-w-[120px] rounded-md bg-card/85 px-1.5 py-0.5 text-center font-serif text-xs leading-tight shadow-sm backdrop-blur-sm",
                state === "done" && "text-foreground/80",
                state === "current" && "text-primary",
                state === "upcoming" && "text-foreground/70",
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

/* -------------------------------------------------------------------------- */
/* Detalhe da etapa selecionada                                               */
/* -------------------------------------------------------------------------- */

const TYPE_LABELS: Record<string, string> = {
  quiz: "Quiz",
  matching: "Pareamento",
  ordering: "Ordenação",
  fill_blank: "Completar",
  tracing: "Traçado",
  drawing: "Desenho",
  letters: "Letras",
};

function ActivityCard({
  activity,
  chapterId,
  stageId,
}: {
  activity: GeneratedActivity;
  chapterId: string;
  stageId: string;
}) {
  const done = useMemo(
    () => getCompletedActivityIds(chapterId, stageId).has(activity.id),
    [chapterId, stageId, activity.id],
  );
  return (
    <Link
      href={`/chapters/${chapterId}/stages/${stageId}/${activity.id}`}
      className={cn(
        "group flex items-center justify-between gap-3 rounded-2xl border p-4 transition",
        done
          ? "border-primary/40 bg-primary/[0.04]"
          : "border-border bg-card hover:border-primary/40 hover:bg-primary/[0.02]",
      )}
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
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {activity.instructions}
        </p>
      </div>
      {done ? (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-4" />
        </span>
      ) : (
        <Play className="size-5 shrink-0 text-primary/60 transition group-hover:text-primary" />
      )}
    </Link>
  );
}

function StageDetail({
  stage,
  chapterId,
  index,
  total,
  isCompleted,
  isCurrent,
  onToggle,
}: {
  stage: StageWithActivities;
  chapterId: string;
  index: number;
  total: number;
  isCompleted: boolean;
  isCurrent: boolean;
  onToggle: () => void;
}) {
  const activities = stage.activities ?? [];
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

      {activities.length > 0 && (
        <section className="mt-7">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Atividades desta etapa
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {activities.map((a) => (
              <ActivityCard
                key={a.id}
                activity={a}
                chapterId={chapterId}
                stageId={stage.id}
              />

            ))}
          </div>
        </section>
      )}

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
