"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ageLabel,
  bandForAge,
  interestLabel,
  levelLabel,
  retriever,
  THEME_META,
  type Chapter,
  type Child,
  type OnboardingData,
  type Theme,
} from "@after-school/core";
import type { GeneratedChapter } from "@after-school/types";
import {
  loadOnboarding,
  removeChildFromOnboarding,
  saveOnboarding,
} from "@/lib/onboarding-storage";
import {
  clearCurriculumAndProgress,
  loadCurriculum,
  saveCurriculum,
} from "@/lib/curriculum-storage";
import {
  getCompletedActivityIds,
  getCompletedStageIds,
} from "@/lib/chapters/progress";
import { api } from "@/lib/api";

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

type ChapterView = {
  id: string;
  theme: Theme;
  title: string;
  description: string;
  stagesDone: number;
  stagesTotal: number;
  activitiesDone: number;
  activitiesTotal: number;
};

export default function ChildDashboardPage() {
  const router = useRouter();
  const params = useParams<{ childId: string }>();
  const childId = params?.childId ?? "";

  const [data, setData] = useState<OnboardingData | null>(null);
  const [child, setChild] = useState<Child | null>(null);
  const [chapters, setChapters] = useState<ChapterView[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [regenerating, setRegenerating] = useState<
    | { kind: "idle" }
    | { kind: "loading"; done: number; total: number }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  useEffect(() => {
    const loaded = loadOnboarding();
    if (!loaded || loaded.children.length === 0) {
      router.replace("/onboarding");
      return;
    }
    const found = loaded.children.find((c) => c.id === childId);
    if (!found) {
      router.replace("/home");
      return;
    }
    setData(loaded);
    setChild(found);

    const curriculum = loadCurriculum(childId);
    const themeOrder: Theme[] = ["portugues", "matematica", "mundo", "arte"];
    const generated: Record<string, GeneratedChapter> = {};
    for (const ch of curriculum?.chapters ?? []) generated[ch.theme] = ch;

    // Fallback: para currículos antigos sem geração, mostra os chapters
    // estáticos do retriever (sem expectedOutcomes — não vai ter na nova UI,
    // só a estrutura).
    const staticChapters: Chapter[] = retriever.getChaptersForChild(found);

    const views: ChapterView[] = themeOrder.map((theme) => {
      const gen = generated[theme];
      if (gen) {
        const doneStages = getCompletedStageIds(gen.id).size;
        let actDone = 0;
        let actTotal = 0;
        for (const s of gen.stages) {
          actTotal += s.activities.length;
          actDone += s.activities.filter((a) =>
            getCompletedActivityIds(gen.id, s.id).has(a.id),
          ).length;
        }
        return {
          id: gen.id,
          theme,
          title: gen.title,
          description: gen.description,
          stagesDone: doneStages,
          stagesTotal: gen.stages.length,
          activitiesDone: actDone,
          activitiesTotal: actTotal,
        };
      }
      const stc = staticChapters.find((c) => c.theme === theme);
      return {
        id: stc?.id ?? `${childId}__${theme}`,
        theme,
        title: stc?.title ?? THEME_META[theme].short,
        description: stc?.description ?? "",
        stagesDone: 0,
        stagesTotal: stc?.stages.length ?? 0,
        activitiesDone: 0,
        activitiesTotal: 0,
      };
    });
    setChapters(views);
  }, [childId, router, refreshTick]);

  const regenerate = useCallback(async () => {
    if (!child) return;
    const ok =
      typeof window !== "undefined" &&
      window.confirm(
        `Refazer todos os capítulos e progresso de ${child.name}? As fotos do registro são preservadas.`,
      );
    if (!ok) return;
    setRegenerating({ kind: "loading", done: 0, total: 4 });
    try {
      clearCurriculumAndProgress(child.id);
      const curriculum = await api.generateCurriculumByChapter(
        {
          id: child.id,
          name: child.name,
          birthDate: child.birthDate,
          interests: child.interests,
          level: child.level,
        },
        (done, total) => setRegenerating({ kind: "loading", done, total }),
      );
      saveCurriculum(curriculum);
      setRegenerating({ kind: "idle" });
      setRefreshTick((t) => t + 1);
    } catch (e) {
      setRegenerating({
        kind: "error",
        message: e instanceof Error ? e.message : "Falha ao refazer.",
      });
    }
  }, [child]);

  function handleDeleteChild() {
    if (!child || !data) return;
    const ok = window.confirm(
      `Remover ${child.name} do app? Apaga os capítulos e o progresso. As fotos podem permanecer no dispositivo.`,
    );
    if (!ok) return;
    clearCurriculumAndProgress(child.id);
    removeChildFromOnboarding(child.id);
    // Sincroniza o estado local do onboarding (pra evitar redirect estranho).
    const next = { ...data, children: data.children.filter((c) => c.id !== child.id) };
    saveOnboarding(next);
    if (next.children.length === 0) {
      router.replace("/onboarding");
    } else {
      router.replace("/home");
    }
  }

  if (!data || !child) return null;

  const band = bandForAge(child.birthDate);
  const interests = child.interests
    .map(interestLabel)
    .filter((x): x is string => Boolean(x));

  const totalStages = chapters.reduce((s, c) => s + c.stagesTotal, 0);
  const doneStages = chapters.reduce((s, c) => s + c.stagesDone, 0);
  const overallPct = totalStages > 0 ? (doneStages / totalStages) * 100 : 0;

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
          <Link
            href={`/historico/${child.id}`}
            className="text-xs uppercase tracking-[0.15em] text-muted-foreground hover:text-foreground"
          >
            Histórico
          </Link>
        </div>

        <section className="mt-8 flex items-start gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 font-serif text-xl text-primary">
            {initials(child.name)}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-serif text-3xl leading-tight tracking-tight">
              {child.name}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {ageLabel(child.birthDate) || "idade não informada"}
              {" · "}
              <span className="text-foreground/70">{band.label.toLowerCase()}</span>
            </p>
          </div>
        </section>

        <div className="mt-6 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted/60">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${overallPct}%` }}
            />
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {doneStages} / {totalStages}
          </span>
        </div>

        <section className="mt-5 grid gap-4 sm:grid-cols-2">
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
      </header>

      <section className="mx-auto mt-10 w-full max-w-2xl px-5 sm:px-6">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-serif text-xl">Capítulos</h2>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
            4 temas
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {chapters.map((c) => (
            <ChapterCard key={c.id} childId={child.id} chapter={c} />
          ))}
        </div>
      </section>

      <section className="mx-auto mt-10 w-full max-w-2xl px-5 sm:px-6">
        <div className="rounded-3xl bg-muted/40 p-6">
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
        </div>
      </section>

      <section className="mx-auto mt-10 w-full max-w-2xl px-5 pb-16 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            className="h-11 flex-1 rounded-full"
            onClick={regenerate}
            disabled={regenerating.kind === "loading"}
          >
            <RefreshCw
              className={cn(
                "mr-2 size-4",
                regenerating.kind === "loading" && "animate-spin",
              )}
            />
            {regenerating.kind === "loading" ? "Refazendo..." : "Refazer capítulos"}
          </Button>
          <Button
            variant="outline"
            className="h-11 flex-1 rounded-full border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
            onClick={handleDeleteChild}
          >
            <Trash2 className="mr-2 size-4" />
            Remover {child.name}
          </Button>
        </div>
      </section>

      {regenerating.kind === "loading" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 px-6 backdrop-blur">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-lg">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10">
              <Sparkles className="size-6 animate-pulse text-primary" />
            </div>
            <p className="font-serif text-2xl leading-tight">
              Refazendo os capítulos
              <br />
              <span className="italic">de {child.name}.</span>
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              {regenerating.done} de {regenerating.total} capítulos prontos. As
              fotos do registro são preservadas.
            </p>
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{
                  width: `${(regenerating.done / regenerating.total) * 100}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}
      {regenerating.kind === "error" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 px-6 backdrop-blur">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-lg">
            <p className="font-serif text-2xl">Algo não foi bem.</p>
            <p className="mt-3 text-sm text-muted-foreground">
              {regenerating.message}
            </p>
            <Button
              onClick={() => setRegenerating({ kind: "idle" })}
              className="mt-6"
            >
              Voltar
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

function ChapterCard({
  childId,
  chapter,
}: {
  childId: string;
  chapter: ChapterView;
}) {
  const meta = THEME_META[chapter.theme];
  const pct =
    chapter.stagesTotal > 0
      ? (chapter.stagesDone / chapter.stagesTotal) * 100
      : 0;
  return (
    <Link
      href={`/criancas/${childId}/chapters/${chapter.id}`}
      className="group flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40 hover:bg-primary/[0.02]"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary/80">
          {meta.short}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {chapter.stagesDone}/{chapter.stagesTotal}
        </span>
      </div>
      <p className="font-serif text-base leading-tight text-foreground/90 group-hover:text-foreground">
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
