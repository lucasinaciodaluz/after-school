"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ageLabel,
  interestLabel,
  type Child,
  type OnboardingData,
  type Suggestion,
  bandForAge,
  levelLabel,
  retriever,
  THEME_META,
  type Chapter,
} from "@after-school/core";
import { loadOnboarding } from "@/lib/onboarding-storage";
import {
  getActivityCompletedAt,
  getCompletedActivityIds,
  getCompletedStageIds,
} from "@/lib/chapters/progress";
import {
  clearCurriculumAndProgress,
  findNextPendingActivity,
  loadCurriculum,
  saveCurriculum,
  type NextPending,
} from "@/lib/curriculum-storage";
import { api } from "@/lib/api";

function greetingForNow(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function resolveTarget(
  target: string,
  children: Child[],
): { kind: "family" } | { kind: "child"; child: Child } | { kind: "unknown" } {
  if (!target) return { kind: "unknown" };
  if (target.toLowerCase() === "family") return { kind: "family" };
  const match = children.find(
    (c) => c.name.toLowerCase() === target.toLowerCase(),
  );
  return match ? { kind: "child", child: match } : { kind: "unknown" };
}

const WEEK_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function todayWeekdayIndex(): number {
  const d = new Date().getDay();
  return (d + 6) % 7;
}

export default function HomePage() {
  const router = useRouter();
  const [data, setData] = useState<OnboardingData | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [nextPending, setNextPending] = useState<NextPending | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState<
    | { kind: "idle" }
    | { kind: "loading"; childName: string }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  useEffect(() => {
    const loaded = loadOnboarding();
    if (!loaded || loaded.children.length === 0) {
      router.replace("/onboarding");
      return;
    }
    setData(loaded);
    // Tenta achar próxima atividade pendente em qualquer filho.
    for (const child of loaded.children) {
      const np = findNextPendingActivity(child.id, (cid, sid, aid) =>
        getCompletedActivityIds(cid, sid).has(aid),
      );
      if (np) {
        setNextPending(np);
        break;
      }
    }
  }, [router]);

  const fetchSuggestion = useCallback(async () => {
    if (!data) return;
    setLoading(true);
    setError(null);
    try {
      const s = await api.suggestActivity({
        children: data.children.map((c) => ({
          id: c.id,
          name: c.name,
          birthDate: c.birthDate,
          interests: c.interests,
          level: c.level,
        })),
        timePerDay: data.timePerDay,
        bestMoments: data.bestMoments,
        goal: data.goal,
        multiChildMode: data.multiChildMode,
      });
      setSuggestion(s);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro desconhecido.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [data]);

  useEffect(() => {
    // Só chama a API se NÃO há próxima atividade pendente na trilha.
    if (data && !nextPending) {
      void fetchSuggestion();
    } else if (data && nextPending) {
      setLoading(false);
    }
  }, [data, nextPending, fetchSuggestion]);

  async function regenerateForChild(child: Child) {
    const ok =
      typeof window !== "undefined" &&
      window.confirm(
        `Refazer todas as trilhas e progresso de ${child.name}? As fotos do registro são preservadas.`,
      );
    if (!ok) return;
    setRegenerating({ kind: "loading", childName: child.name });
    try {
      clearCurriculumAndProgress(child.id);
      const curriculum = await api.generateCurriculum({
        child: {
          id: child.id,
          name: child.name,
          birthDate: child.birthDate,
          interests: child.interests,
          level: child.level,
        },
      });
      saveCurriculum(curriculum);
      // Recalcula próxima pendente após regenerar.
      const np = findNextPendingActivity(child.id, () => false);
      setNextPending(np);
      setRegenerating({ kind: "idle" });
    } catch (e) {
      setRegenerating({
        kind: "error",
        message: e instanceof Error ? e.message : "Falha ao refazer.",
      });
    }
  }

  if (!data) return null;

  const resolvedTarget = suggestion
    ? resolveTarget(suggestion.target, data.children)
    : null;

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-2xl px-5 pt-10 sm:px-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="font-serif text-lg tracking-tight text-muted-foreground hover:text-foreground"
          >
            After School
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/atividades"
              className="text-xs uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
            >
              Biblioteca
            </Link>
            <span className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
              Semana 1 / 8
            </span>
          </div>
        </div>

        <div className="mt-10">
          <p className="text-sm text-muted-foreground">
            {greetingForNow()}.
          </p>
          <h1 className="mt-1 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
            Sua sugestão
            <br />
            <span className="italic">de hoje.</span>
          </h1>
        </div>

        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${(1 / 8) * 100}%` }}
          />
        </div>
      </header>

      <section className="mx-auto mt-8 w-full max-w-2xl px-5 sm:px-6">
        {nextPending ? (
          <NextStepCard
            pending={nextPending}
            childName={data.children.find((c) => c.id === nextPending.childId)?.name ?? ""}
            onWantFree={() => {
              setNextPending(null);
              void fetchSuggestion();
            }}
          />
        ) : loading ? (
          <LoadingCard />
        ) : error ? (
          <ErrorCard message={error} onRetry={fetchSuggestion} />
        ) : suggestion && resolvedTarget ? (
          <ActivityCard
            suggestion={suggestion}
            target={resolvedTarget}
            onRefresh={fetchSuggestion}
          />
        ) : null}
      </section>

      <section className="mx-auto mt-12 w-full max-w-2xl px-5 sm:px-6">
        <WeekGrid children={data.children} />
      </section>

      <section className="mx-auto mt-12 w-full max-w-2xl px-5 pb-16 sm:px-6">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="font-serif text-xl">Seus filhos</h2>
          <span className="text-xs text-muted-foreground">
            {data.children.length}{" "}
            {data.children.length === 1 ? "criança" : "crianças"}
          </span>
        </div>
        <div className="flex flex-col gap-5">
          {data.children.map((c) => (
            <ChildPanel
              key={c.id}
              child={c}
              onRegenerate={() => void regenerateForChild(c)}
              regenerating={
                regenerating.kind === "loading" &&
                regenerating.childName === c.name
              }
            />
          ))}
        </div>
      </section>

      {regenerating.kind !== "idle" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 px-6 backdrop-blur">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-lg">
            {regenerating.kind === "loading" ? (
              <>
                <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10">
                  <Sparkles className="size-6 animate-pulse text-primary" />
                </div>
                <p className="font-serif text-2xl leading-tight">
                  Refazendo as trilhas
                  <br />
                  <span className="italic">de {regenerating.childName}.</span>
                </p>
                <p className="mt-3 text-sm text-muted-foreground">
                  Costuma levar até 1 minuto. As fotos do registro são preservadas.
                </p>
              </>
            ) : (
              <>
                <p className="font-serif text-2xl">Algo não foi bem.</p>
                <p className="mt-3 text-sm text-muted-foreground">{regenerating.message}</p>
                <Button
                  onClick={() => setRegenerating({ kind: "idle" })}
                  className="mt-6"
                >
                  Voltar
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* Sugestão de hoje                                                           */
/* -------------------------------------------------------------------------- */

function LoadingCard() {
  return (
    <div className="rounded-3xl border border-border bg-card px-6 py-10 text-center">
      <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-primary/10">
        <Sparkles className="size-5 animate-pulse text-primary" />
      </div>
      <p className="font-serif text-lg">Pensando com carinho…</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Montando uma atividade que cabe no dia de vocês.
      </p>
    </div>
  );
}

function ErrorCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-3xl border border-destructive/30 bg-card px-6 py-8">
      <p className="font-serif text-lg">Algo não foi bem.</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      <Button
        onClick={onRetry}
        variant="outline"
        className="mt-5 h-10 rounded-full"
      >
        <RefreshCw className="mr-2 size-4" />
        Tentar de novo
      </Button>
    </div>
  );
}

const TYPE_LABELS: Record<string, string> = {
  quiz: "Quiz",
  matching: "Pareamento",
  ordering: "Ordenação",
  fill_blank: "Completar",
  tracing: "Traçado",
  drawing: "Desenho",
  letters: "Letras",
};

function NextStepCard({
  pending,
  childName,
  onWantFree,
}: {
  pending: NextPending;
  childName: string;
  onWantFree: () => void;
}) {
  const href = `/chapters/${pending.chapterId}/stages/${pending.stageId}/${pending.activity.id}`;
  return (
    <article className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
          {childName ? `Continuar com ${childName}` : "Continuar a trilha"}
        </span>
        <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
          {pending.chapterTitle}
        </span>
        <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
          {pending.activity.estimatedMinutes} min
        </span>
      </div>

      <p className="mt-5 text-xs uppercase tracking-[0.15em] text-muted-foreground">
        Próxima etapa: {pending.stageTitle}
      </p>
      <h3 className="mt-2 font-serif text-3xl leading-tight tracking-tight">
        {pending.activity.title}
      </h3>

      {pending.activity.objective && (
        <section className="mt-5">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Objetivo
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
            {pending.activity.objective}
          </p>
        </section>
      )}

      <section className="mt-5">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
          Sobre a atividade
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
          {pending.activity.instructions}
        </p>
      </section>

      <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-muted/40 px-3 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        {TYPE_LABELS[pending.activity.type] ?? pending.activity.type}
      </div>

      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <Link
          href={href}
          className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
        >
          Começar atividade
        </Link>
        <Button
          variant="outline"
          className="h-12 flex-1 rounded-full"
          onClick={onWantFree}
        >
          <RefreshCw className="mr-2 size-4" />
          Ver sugestão livre
        </Button>
      </div>
    </article>
  );
}

function ActivityCard({
  suggestion,
  target,
  onRefresh,
}: {
  suggestion: Suggestion;
  target:
    | { kind: "family" }
    | { kind: "child"; child: Child }
    | { kind: "unknown" };
  onRefresh: () => void;
}) {
  const targetLabel =
    target.kind === "family"
      ? "Para a família toda"
      : target.kind === "child"
      ? `Para ${target.child.name}, ${ageLabel(target.child.birthDate)}`
      : "Para sua família";

  return (
    <article className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
          {targetLabel}
        </span>
        <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
          {suggestion.durationMinutes} minutos
        </span>
      </div>

      <h3 className="mt-5 font-serif text-3xl leading-tight tracking-tight">
        {suggestion.title}
      </h3>

      <section className="mt-7">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
          Por que essa atividade
        </p>
        <p className="mt-2 leading-relaxed text-foreground/90">
          {suggestion.why}
        </p>
      </section>

      <section className="mt-6">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
          Como fazer
        </p>
        <p className="mt-2 leading-relaxed whitespace-pre-line text-foreground/90">
          {suggestion.howTo}
        </p>
      </section>

      {suggestion.materials.length > 0 && (
        <section className="mt-6">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Materiais
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {suggestion.materials.map((m) => (
              <li
                key={m}
                className="rounded-full bg-muted px-3 py-1 text-sm text-foreground/90"
              >
                {m}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button className="h-12 flex-1 rounded-full">
          Marcar como feita
        </Button>
        <Button
          variant="outline"
          className="h-12 flex-1 rounded-full"
          onClick={onRefresh}
        >
          <RefreshCw className="mr-2 size-4" />
          Sugerir outra
        </Button>
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Painel da semana                                                           */
/* -------------------------------------------------------------------------- */

function startOfWeek(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0=Dom, 1=Seg, ..., 6=Sáb
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return d;
}

function weekdayIndexFromTs(ts: number, weekStart: Date): number | null {
  if (!ts) return null; // timestamp 0 = data desconhecida
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const diff = Math.floor((d.getTime() - weekStart.getTime()) / 86400000);
  if (diff < 0 || diff > 6) return null;
  return diff;
}

function WeekGrid({ children }: { children: Child[] }) {
  const today = todayWeekdayIndex();

  // Conta atividades concluídas por dia da semana (Seg=0..Dom=6) cruzando
  // todas as crianças, chapters, stages e atividades.
  const countsByDay = useMemo(() => {
    const counts = Array(7).fill(0) as number[];
    const weekStart = startOfWeek();
    for (const child of children) {
      const curriculum = loadCurriculum(child.id);
      if (!curriculum) continue;
      for (const chapter of curriculum.chapters) {
        for (const stage of chapter.stages) {
          for (const activity of stage.activities) {
            const ts = getActivityCompletedAt(chapter.id, stage.id, activity.id);
            if (ts === null) continue;
            const idx = weekdayIndexFromTs(ts, weekStart);
            if (idx !== null) counts[idx]++;
          }
        }
      }
    }
    return counts;
  }, [children]);

  const totalThisWeek = countsByDay.reduce((s: number, n: number) => s + n, 0);

  return (
    <div className="rounded-3xl border border-border bg-card p-6">
      <div className="mb-5 flex items-baseline justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Esta semana
          </p>
          <p className="mt-1 font-serif text-xl">
            {totalThisWeek === 0
              ? "Rotina em construção"
              : totalThisWeek === 1
              ? "1 atividade feita"
              : `${totalThisWeek} atividades feitas`}
          </p>
        </div>
        <span className="text-xs text-muted-foreground">Hoje</span>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {WEEK_DAYS.map((label, i) => {
          const isToday = i === today;
          const count = countsByDay[i];
          const hasActivity = count > 0;
          return (
            <div
              key={label}
              className={cn(
                "flex flex-col items-center gap-2 rounded-2xl border px-1 py-3 text-center transition",
                hasActivity
                  ? "border-primary/40 bg-primary/[0.06]"
                  : isToday
                  ? "border-solid border-primary/40 bg-primary/5"
                  : "border-dashed border-border/60 bg-muted/20",
              )}
            >
              <span
                className={cn(
                  "text-[10px] font-medium uppercase tracking-wider",
                  hasActivity
                    ? "text-primary"
                    : isToday
                    ? "text-primary"
                    : "text-muted-foreground",
                )}
              >
                {label}
              </span>
              {hasActivity ? (
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {count}
                </span>
              ) : (
                <span
                  className={cn(
                    "font-serif text-base",
                    isToday ? "text-primary" : "text-muted-foreground/40",
                  )}
                >
                  ·
                </span>
              )}
            </div>
          );
        })}
      </div>

      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        {totalThisWeek === 0
          ? "Quando você começar a marcar atividades como feitas, o ritmo da semana aparece aqui — sem cobrança, só pra você enxergar o que já foi rodando."
          : "Cada bolinha azul é uma atividade feita naquele dia. Sem cobrança — só pra você enxergar o ritmo."}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Painel por filho                                                            */
/* -------------------------------------------------------------------------- */

function ChildPanel({
  child,
  onRegenerate,
  regenerating,
}: {
  child: Child;
  onRegenerate: () => void;
  regenerating: boolean;
}) {
  const band = bandForAge(child.birthDate);
  const interests = child.interests
    .map(interestLabel)
    .filter((x): x is string => Boolean(x));

  return (
    <article className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <header className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 font-serif text-lg text-primary">
          {initials(child.name)}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-serif text-2xl leading-tight tracking-tight">
            {child.name || "—"}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {ageLabel(child.birthDate) || "idade não informada"}
            {" · "}
            <span className="text-foreground/70">{band.label.toLowerCase()}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Link
            href={`/historico/${child.id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs text-foreground/80 transition hover:border-primary/40 hover:text-primary"
          >
            Histórico
          </Link>
          <button
            type="button"
            onClick={onRegenerate}
            disabled={regenerating}
            className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] text-muted-foreground transition hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw
              className={cn("size-3", regenerating && "animate-spin")}
            />
            {regenerating ? "Refazendo..." : "Refazer trilhas"}
          </button>
        </div>
      </header>

      <section className="mt-6 grid gap-5 sm:grid-cols-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Nível informado
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">
            {levelLabel(child.level)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Gosta de
          </p>
          {interests.length > 0 ? (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {interests.map((i) => (
                <li
                  key={i}
                  className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-foreground/90"
                >
                  {i}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-sm text-muted-foreground">
              ainda não mapeado
            </p>
          )}
        </div>
      </section>

      <ChaptersPreview child={child} />

      <section className="mt-7 rounded-2xl bg-muted/40 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            O que esperar nessa idade
          </p>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
            {band.range}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-foreground/90">
          {band.description}
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {band.milestones.map((m) => (
            <div key={m.area}>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary/80">
                {m.area}
              </p>
              <ul className="mt-2 space-y-1.5 text-sm text-foreground/80">
                {m.items.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="mt-[7px] size-1 shrink-0 rounded-full bg-primary/60" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-5 text-xs italic text-muted-foreground">
          Expectativas gerais, não régua — cada criança tem seu próprio ritmo.
        </p>
      </section>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Trilhas (chapters) — preview no painel do filho                            */
/* -------------------------------------------------------------------------- */

function ChaptersPreview({ child }: { child: Child }) {
  const chapters = retriever.getChaptersForChild(child);

  return (
    <section className="mt-7">
      <div className="mb-3 flex items-baseline justify-between">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
          Trilhas
        </p>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
          4 temas
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {chapters.map((ch) => (
          <ChapterCard key={ch.id} chapter={ch} />
        ))}
      </div>
    </section>
  );
}

function ChapterCard({ chapter }: { chapter: Chapter }) {
  const meta = THEME_META[chapter.theme];
  const completed = getCompletedStageIds(chapter.id);
  const total = chapter.stages.length;
  const done = completed.size;
  const pct = total > 0 ? (done / total) * 100 : 0;

  return (
    <Link
      href={`/chapters/${chapter.id}`}
      className="group flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40 hover:bg-primary/[0.02]"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary/80">
          {meta.short}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {done}/{total}
        </span>
      </div>
      <p className="font-serif text-sm leading-tight text-foreground/90 group-hover:text-foreground">
        {chapter.title}
      </p>
      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted/60">
        <div
          className="h-full rounded-full bg-primary/70 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </Link>
  );
}
