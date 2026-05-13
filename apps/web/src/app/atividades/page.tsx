"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  getAllActivities,
  type LibraryActivity,
  type ActivityType,
} from "@after-school/core";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;

const TYPE_LABELS: Record<ActivityType, string> = {
  quiz: "Quiz",
  matching: "Pareamento",
  ordering: "Ordenação",
  fill_blank: "Completar",
  tracing: "Traçado",
  drawing: "Desenho",
  letters: "Letras",
};

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "Fácil",
  medium: "Médio",
  hard: "Difícil",
};

const ALL = "todas";

export default function AtividadesPage() {
  const all = useMemo(() => getAllActivities(), []);
  const [areaFilter, setAreaFilter] = useState<string>(ALL);
  const [typeFilter, setTypeFilter] = useState<string>(ALL);
  const [page, setPage] = useState(1);

  const areas = useMemo(
    () => Array.from(new Set(all.map((a) => a.goal_area))).sort(),
    [all],
  );
  const types = useMemo(
    () => Array.from(new Set(all.map((a) => a.type))),
    [all],
  );

  const filtered = useMemo(() => {
    return all.filter(
      (a) =>
        (areaFilter === ALL || a.goal_area === areaFilter) &&
        (typeFilter === ALL || a.type === typeFilter),
    );
  }, [all, areaFilter, typeFilter]);

  // Reset page when filters change.
  useEffect(() => {
    setPage(1);
  }, [areaFilter, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const grouped = useMemo(() => {
    const m = new Map<string, LibraryActivity[]>();
    for (const a of pageItems) {
      const list = m.get(a.goal_area) ?? [];
      list.push(a);
      m.set(a.goal_area, list);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [pageItems]);

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-3xl px-5 pt-10 sm:px-6">
        <div className="flex items-center justify-between">
          <Link
            href="/home"
            className="font-serif text-lg tracking-tight text-muted-foreground hover:text-foreground"
          >
            ← After School
          </Link>
          <span className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
            {filtered.length > PAGE_SIZE
              ? `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)} de ${filtered.length}`
              : `${filtered.length} atividade${filtered.length === 1 ? "" : "s"}`}
          </span>
        </div>
        <h1 className="mt-8 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
          Biblioteca de
          <br />
          <span className="italic">atividades.</span>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pequenos jogos prontos para fazer com a criança, organizados por área.
        </p>
      </header>

      <section className="mx-auto mt-6 w-full max-w-3xl px-5 sm:px-6">
        <FilterRow
          label="Área"
          values={[ALL, ...areas]}
          current={areaFilter}
          onChange={setAreaFilter}
          labelOf={(v) => (v === ALL ? "Todas" : v)}
        />
        <div className="mt-3">
          <FilterRow
            label="Tipo"
            values={[ALL, ...types]}
            current={typeFilter}
            onChange={setTypeFilter}
            labelOf={(v) =>
              v === ALL ? "Todos" : TYPE_LABELS[v as ActivityType] ?? v
            }
          />
        </div>
      </section>

      <section className="mx-auto mt-10 flex w-full max-w-3xl flex-col gap-10 px-5 sm:px-6">
        {grouped.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">
            Nenhuma atividade com esse filtro.
          </p>
        ) : (
          grouped.map(([area, list]) => (
            <div key={area}>
              <h2 className="mb-3 font-serif text-xl">{area}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {list.map((a) => (
                  <ActivityCard key={a.id} activity={a} />
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      {filtered.length > PAGE_SIZE && (
        <section className="mx-auto mt-8 w-full max-w-3xl px-5 pb-16 sm:px-6">
          <Pagination
            page={safePage}
            totalPages={totalPages}
            onChange={(p) => {
              setPage(p);
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
          />
        </section>
      )}

      {filtered.length <= PAGE_SIZE && <div className="pb-16" />}
    </main>
  );
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
}) {
  // Window of up to 5 page numbers centered on `page`.
  const windowSize = 5;
  const half = Math.floor(windowSize / 2);
  let start = Math.max(1, page - half);
  let end = Math.min(totalPages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const pages: number[] = [];
  for (let p = start; p <= end; p++) pages.push(p);

  return (
    <div className="flex items-center justify-center gap-2">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground/80 transition hover:bg-muted/40 disabled:opacity-40"
        aria-label="Página anterior"
      >
        <ChevronLeft className="size-4" />
      </button>
      {start > 1 && (
        <>
          <PageBtn p={1} current={page} onChange={onChange} />
          {start > 2 && <span className="px-1 text-muted-foreground">…</span>}
        </>
      )}
      {pages.map((p) => (
        <PageBtn key={p} p={p} current={page} onChange={onChange} />
      ))}
      {end < totalPages && (
        <>
          {end < totalPages - 1 && (
            <span className="px-1 text-muted-foreground">…</span>
          )}
          <PageBtn p={totalPages} current={page} onChange={onChange} />
        </>
      )}
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground/80 transition hover:bg-muted/40 disabled:opacity-40"
        aria-label="Próxima página"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}

function PageBtn({
  p,
  current,
  onChange,
}: {
  p: number;
  current: number;
  onChange: (p: number) => void;
}) {
  const active = p === current;
  return (
    <button
      type="button"
      onClick={() => onChange(p)}
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-full border text-sm transition",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground/80 hover:bg-muted/40",
      )}
    >
      {p}
    </button>
  );
}

function FilterRow({
  label,
  values,
  current,
  onChange,
  labelOf,
}: {
  label: string;
  values: string[];
  current: string;
  onChange: (v: string) => void;
  labelOf: (v: string) => string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
        {label}
      </span>
      {values.map((v) => {
        const active = v === current;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            className={cn(
              "rounded-full px-3 py-1 text-xs transition",
              active
                ? "bg-primary text-primary-foreground"
                : "bg-muted/60 text-foreground/80 hover:bg-muted",
            )}
          >
            {labelOf(v)}
          </button>
        );
      })}
    </div>
  );
}

function ActivityCard({ activity }: { activity: LibraryActivity }) {
  return (
    <Link
      href={`/atividades/${activity.id}`}
      className="group flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40 hover:bg-primary/[0.02]"
    >
      <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider">
        <span className="text-primary/80">
          {TYPE_LABELS[activity.type] ?? activity.type}
        </span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">
          {DIFFICULTY_LABELS[activity.metadata.difficulty] ?? activity.metadata.difficulty}
        </span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">
          {activity.metadata.estimated_minutes} min
        </span>
      </div>
      <p className="font-serif text-base leading-tight">
        {activity.title}
      </p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {activity.instructions}
      </p>
    </Link>
  );
}
