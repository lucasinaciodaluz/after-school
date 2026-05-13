"use client";

import { use, useMemo } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActivityById } from "@after-school/core";
import { ActivityPlayer } from "@/components/activities/player";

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

export default function AtividadeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const activity = useMemo(() => getActivityById(id), [id]);
  if (!activity) return notFound();

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-3xl px-5 pt-10 sm:px-6">
        <Link
          href="/atividades"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar
        </Link>
        <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">
            {activity.goal_area}
          </span>
          <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
            {TYPE_LABELS[activity.type] ?? activity.type}
          </span>
          <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
            {DIFF_LABELS[activity.metadata.difficulty] ?? activity.metadata.difficulty}
          </span>
          <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
            {activity.metadata.estimated_minutes} min
          </span>
        </div>
        <h1 className="mt-4 font-serif text-3xl leading-tight tracking-tight">
          {activity.title}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {activity.instructions}
        </p>
      </header>

      <section className="mx-auto mt-8 w-full max-w-3xl px-5 pb-16 sm:px-6">
        <ActivityPlayer activity={activity} />
      </section>
    </main>
  );
}
