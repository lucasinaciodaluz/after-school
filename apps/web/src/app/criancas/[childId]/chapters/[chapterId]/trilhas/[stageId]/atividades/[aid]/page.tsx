"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2, Printer, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseChapterId, type LibraryActivity } from "@after-school/core";
import type { GeneratedActivity } from "@after-school/types";
import {
  appendActivityToStage,
  deleteActivity,
  loadCurriculum,
} from "@/lib/curriculum-storage";
import { loadOnboarding } from "@/lib/onboarding-storage";
import { ActivityPlayer } from "@/components/activities/player";
import { PhotoGallery } from "@/components/activities/photo-gallery";
import { activityKey } from "@/lib/photo-storage";
import { api } from "@/lib/api";
import {
  getCompletedActivityIds,
  setActivityCompleted,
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

const DIFF_LABELS: Record<string, string> = {
  easy: "Fácil",
  medium: "Médio",
  hard: "Difícil",
};

export default function ActivityPage({
  params,
}: {
  params: Promise<{
    childId: string;
    chapterId: string;
    stageId: string;
    aid: string;
  }>;
}) {
  const { childId, chapterId, stageId, aid } = use(params);
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [activity, setActivity] = useState<LibraryActivity | null>(null);
  const [rawActivity, setRawActivity] = useState<GeneratedActivity | null>(null);
  const [stageTitle, setStageTitle] = useState("");
  const [allActivityIds, setAllActivityIds] = useState<string[]>([]);
  const [completed, setCompleted] = useState(false);
  const [parentIntro, setParentIntro] = useState<string | null>(null);
  const [objective, setObjective] = useState<string | null>(null);
  const [extraState, setExtraState] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "error"; message: string }
  >({ kind: "idle" });
  const [printing, setPrinting] = useState(false);
  const [chapterTitle, setChapterTitle] = useState("");
  const [childName, setChildName] = useState("");

  useEffect(() => {
    const parsed = parseChapterId(chapterId);
    if (!parsed || parsed.childId !== childId) {
      router.replace("/home");
      return;
    }
    const curriculum = loadCurriculum(childId);
    const chapter = curriculum?.chapters.find((c) => c.id === chapterId);
    const stage = chapter?.stages.find((s) => s.id === stageId);
    const found = stage?.activities.find((a) => a.id === aid);
    if (!found || !stage) {
      setReady(true);
      return;
    }
    setAllActivityIds(stage.activities.map((a) => a.id));
    setCompleted(getCompletedActivityIds(chapterId, stageId).has(aid));
    setRawActivity(found);
    setActivity({
      id: found.id,
      type: found.type,
      title: found.title,
      instructions: found.instructions,
      items: found.items,
      prompt: found.prompt ?? undefined,
      content: found.content ?? undefined,
      metadata: {
        area: chapter?.title ?? "",
        difficulty: found.difficulty,
        estimated_minutes: found.estimatedMinutes,
      },
      goal_name: stage.title,
      goal_area: chapter?.title ?? "",
    });
    setStageTitle(stage.title);
    setChapterTitle(chapter?.title ?? "");
    setParentIntro(found.parentIntro ?? null);
    setObjective(found.objective ?? null);

    const onb = loadOnboarding();
    const ch = onb?.children.find((c) => c.id === childId);
    if (ch) setChildName(ch.name);

    setReady(true);
  }, [childId, chapterId, stageId, aid, router]);

  const backHref = useMemo(
    () => `/criancas/${childId}/chapters/${chapterId}/trilhas/${stageId}`,
    [childId, chapterId, stageId],
  );

  async function handlePrint() {
    if (!rawActivity) return;
    setPrinting(true);
    try {
      const blob = await api.activityPdf({
        activity: rawActivity,
        chapterTitle,
        stageTitle,
        childName,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${rawActivity.title}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro ao gerar PDF.";
      alert(msg);
    } finally {
      setPrinting(false);
    }
  }

  async function handleGenerateExtra() {
    const parsed = parseChapterId(chapterId);
    if (!parsed) return;
    const c = loadCurriculum(childId);
    const ch = c?.chapters.find((x) => x.id === chapterId);
    const stage = ch?.stages.find((s) => s.id === stageId);
    const onb = loadOnboarding();
    const childRecord = onb?.children.find((cc) => cc.id === childId);
    if (!stage || !ch || !childRecord) {
      setExtraState({ kind: "error", message: "Não consegui localizar o stage atual." });
      return;
    }

    setExtraState({ kind: "loading" });
    try {
      const created = await api.generateExtraActivity({
        child: {
          id: childRecord.id,
          name: childRecord.name,
          birthDate: childRecord.birthDate,
          interests: childRecord.interests ?? [],
          level: childRecord.level ?? "",
        },
        theme: parsed.theme,
        stageId: stage.id,
        stageTitle: stage.title,
        stageDescription: stage.description,
        existingTypes: stage.activities.map((a) => a.type),
        existingTitles: stage.activities.map((a) => a.title),
      });
      const saved = appendActivityToStage(
        childId,
        parsed.theme,
        stage.id,
        created,
      );
      if (!saved) {
        setExtraState({ kind: "error", message: "Falha ao salvar atividade." });
        return;
      }
      router.push(
        `/criancas/${childId}/chapters/${chapterId}/trilhas/${stageId}/atividades/${saved.id}`,
      );
    } catch (e) {
      setExtraState({
        kind: "error",
        message: e instanceof Error ? e.message : "Erro desconhecido.",
      });
    }
  }

  function handleDeleteActivity() {
    const ok = window.confirm("Excluir esta atividade? Volta pra trilha depois.");
    if (!ok) return;
    deleteActivity(childId, chapterId, stageId, aid);
    router.replace(backHref);
  }

  if (!ready) return null;
  if (!activity) return notFound();

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-3xl px-5 pt-10 sm:px-6">
        <Link
          href={backHref}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar à trilha
        </Link>
        <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
            {stageTitle}
          </span>
          <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
            {TYPE_LABELS[activity.type] ?? activity.type}
          </span>
          <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
            {DIFF_LABELS[activity.metadata.difficulty] ??
              activity.metadata.difficulty}
          </span>
          <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
            {activity.metadata.estimated_minutes} min
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl leading-tight tracking-tight">
              {activity.title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {activity.instructions}
            </p>
          </div>
          <Button
            variant="outline"
            className="h-10 shrink-0 rounded-full"
            onClick={handlePrint}
            disabled={printing}
          >
            {printing ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Gerando PDF...
              </>
            ) : (
              <>
                <Printer className="mr-2 size-4" />
                Imprimir
              </>
            )}
          </Button>
        </div>
      </header>

      {(parentIntro || objective) && (
        <section className="mx-auto mt-8 w-full max-w-3xl px-5 sm:px-6">
          <div className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary/80">
              Para a mãe/tutora
            </p>
            {parentIntro && (
              <p className="mt-3 text-sm leading-relaxed text-foreground/90">
                {parentIntro}
              </p>
            )}
            {objective && (
              <div className="mt-4 border-t border-primary/15 pt-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                  Objetivo
                </p>
                <p className="mt-1 text-sm text-foreground/80">{objective}</p>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="mx-auto mt-8 w-full max-w-3xl px-5 sm:px-6">
        <ActivityPlayer activity={activity} />
      </section>

      <section className="mx-auto mt-6 w-full max-w-3xl px-5 sm:px-6">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {completed
              ? "Atividade marcada como feita. Quando todas as atividades da trilha estiverem feitas, a trilha fecha sozinha."
              : "Quando terminarem, marquem como feita pra fechar a trilha."}
          </p>
          <Button
            onClick={() => {
              const next = !completed;
              setActivityCompleted(chapterId, stageId, aid, next, allActivityIds);
              setCompleted(next);
            }}
            variant={completed ? "outline" : "default"}
            className="h-11 rounded-full sm:px-6"
          >
            {completed ? (
              <>
                <Check className="mr-2 size-4" />
                Feita
              </>
            ) : (
              "Marcar como feita"
            )}
          </Button>
        </div>
      </section>

      <section className="mx-auto mt-4 w-full max-w-3xl px-5 sm:px-6">
        <PhotoGallery activityKey={activityKey(chapterId, stageId, aid)} />
      </section>

      <section className="mx-auto mt-4 w-full max-w-3xl px-5 sm:px-6">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
            E agora?
          </p>
          <p className="mt-2 text-sm text-foreground/80">
            Querem mais uma atividade desta trilha, ou voltar pra trilha?
          </p>
          {extraState.kind === "error" && (
            <p className="mt-3 text-sm text-destructive">{extraState.message}</p>
          )}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={handleGenerateExtra}
              disabled={extraState.kind === "loading"}
              className="h-11 rounded-full sm:px-6"
            >
              {extraState.kind === "loading" ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Gerando...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 size-4" />
                  Gerar outra atividade desta trilha
                </>
              )}
            </Button>
            <Link
              href={backHref}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-medium transition hover:bg-muted/40"
            >
              Voltar à trilha
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-4 w-full max-w-3xl px-5 pb-16 sm:px-6">
        <Button
          variant="outline"
          className="h-11 w-full rounded-full border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
          onClick={handleDeleteActivity}
        >
          <Trash2 className="mr-2 size-4" />
          Excluir esta atividade
        </Button>
      </section>
    </main>
  );
}
