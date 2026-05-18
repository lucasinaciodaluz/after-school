"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  type Child,
  type OnboardingData,
  TIME_OPTIONS,
  MOMENTS,
  INTERESTS,
  LEVELS,
  GOALS,
  MULTI_CHILD,
  emptyChild,
  ageLabel,
  validateBirthDate,
  MAX_AGE_YEARS,
} from "@after-school/core";
import { saveOnboarding } from "@/lib/onboarding-storage";
import { saveCurriculum } from "@/lib/curriculum-storage";
import { api } from "@/lib/api";
import { Sparkles } from "lucide-react";

type StepId =
  | { kind: "welcome" }
  | { kind: "num-children" }
  | { kind: "time-per-day" }
  | { kind: "best-moments" }
  | { kind: "child-name"; childIndex: number }
  | { kind: "child-birthdate"; childIndex: number }
  | { kind: "child-interests"; childIndex: number }
  | { kind: "child-level"; childIndex: number }
  | { kind: "goal" }
  | { kind: "multi-child" }
  | { kind: "confirmation" };

/* -------------------------------------------------------------------------- */
/* Máquina de steps                                                           */
/* -------------------------------------------------------------------------- */

function buildStepIds(numChildren: number | null): StepId[] {
  const n = numChildren ?? 0;
  const base: StepId[] = [
    { kind: "welcome" },
    { kind: "num-children" },
    { kind: "time-per-day" },
    { kind: "best-moments" },
  ];
  const childSteps: StepId[] = [];
  for (let i = 0; i < n; i++) {
    childSteps.push(
      { kind: "child-name", childIndex: i },
      { kind: "child-birthdate", childIndex: i },
      { kind: "child-interests", childIndex: i },
      { kind: "child-level", childIndex: i },
    );
  }
  const tail: StepId[] = [{ kind: "goal" }];
  if (n > 1) tail.push({ kind: "multi-child" });
  tail.push({ kind: "confirmation" });
  return [...base, ...childSteps, ...tail];
}

function ordinal(index: number): string {
  return ["Primeiro", "Segundo", "Terceiro", "Quarto", "Quinto", "Sexto"][index] ?? `${index + 1}º`;
}

/* -------------------------------------------------------------------------- */
/* Componentes de UI                                                          */
/* -------------------------------------------------------------------------- */

function Shell({
  progress,
  onBack,
  children,
}: {
  progress: number;
  onBack?: () => void;
  children: React.ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 w-full bg-background/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between px-5 py-4">
          <button
            type="button"
            onClick={onBack}
            disabled={!onBack}
            aria-label="Voltar"
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors",
              onBack
                ? "hover:bg-muted hover:text-foreground"
                : "pointer-events-none opacity-0",
            )}
          >
            <ArrowLeft className="size-5" />
          </button>
          <Link
            href="/"
            className="font-serif text-lg tracking-tight text-muted-foreground hover:text-foreground"
          >
            After School
          </Link>
          <div className="size-9" />
        </div>
        <div className="h-1 w-full bg-muted/60">
          <div
            className="h-full rounded-r-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }}
          />
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-16 pt-10 sm:pt-16">
        {children}
      </section>
    </main>
  );
}

function StepTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
      {children}
    </h1>
  );
}

function StepHint({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 text-base leading-relaxed text-muted-foreground">
      {children}
    </p>
  );
}

function StepEyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="mb-4 inline-block text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
      {children}
    </span>
  );
}

function OptionButton({
  label,
  selected,
  onClick,
  compact = false,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-2xl border text-left transition-colors",
        compact ? "px-4 py-3 text-sm" : "px-5 py-4 text-base",
        selected
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border bg-card text-foreground/90 hover:border-primary/40 hover:bg-muted/40",
      )}
      aria-pressed={selected}
    >
      {label}
    </button>
  );
}

function ChipButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-4 py-2.5 text-sm transition-colors",
        selected
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
      aria-pressed={selected}
    >
      {label}
    </button>
  );
}

function PrimaryCTA({
  children,
  disabled,
  onClick,
  type = "button",
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <Button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="h-12 w-full rounded-full text-base"
    >
      {children}
    </Button>
  );
}

/* -------------------------------------------------------------------------- */
/* Página                                                                     */
/* -------------------------------------------------------------------------- */

export default function OnboardingPage() {
  const router = useRouter();
  const [data, setData] = useState<OnboardingData>({
    numChildren: null,
    timePerDay: "",
    bestMoments: [],
    children: [],
    goal: "",
    multiChildMode: "",
  });
  const [stepIndex, setStepIndex] = useState(0);
  const [generation, setGeneration] = useState<
    | { kind: "idle" }
    | { kind: "loading"; currentChild: string; doneCount: number; total: number }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  const stepIds = useMemo(() => buildStepIds(data.numChildren), [
    data.numChildren,
  ]);
  const current = stepIds[Math.min(stepIndex, stepIds.length - 1)];
  const progress = stepIds.length > 1 ? stepIndex / (stepIds.length - 1) : 0;

  const goNext = () =>
    setStepIndex((i) => Math.min(i + 1, stepIds.length - 1));
  const goBack = () => setStepIndex((i) => Math.max(i - 1, 0));

  const updateChild = (index: number, patch: Partial<Child>) => {
    setData((d) => {
      const children = [...d.children];
      children[index] = { ...children[index], ...patch };
      return { ...d, children };
    });
  };

  const setNumChildren = (n: number) => {
    setData((d) => {
      const children = Array.from(
        { length: n },
        (_, i) => d.children[i] ?? emptyChild(),
      );
      return { ...d, numChildren: n, children };
    });
  };

  /* -------------------------- Telas -------------------------- */

  const renderStep = (): React.ReactNode => {
    switch (current.kind) {
      case "welcome":
        return (
          <div className="flex flex-1 flex-col justify-center text-center">
            <span className="mb-6 inline-block self-center rounded-full bg-muted px-4 py-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Um método no ritmo da sua família
            </span>
            <StepTitle>
              Vamos montar um caminho
              <br />
              <span className="italic">no ritmo da sua família.</span>
            </StepTitle>
            <StepHint>
              Leva uns 2 minutos. Você pode pausar e voltar quando quiser.
            </StepHint>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext}>Começar</PrimaryCTA>
            </div>
          </div>
        );

      case "num-children":
        return (
          <div>
            <StepEyebrow>Sobre a família · 1 de 3</StepEyebrow>
            <StepTitle>Quantos filhos você quer acompanhar?</StepTitle>
            <StepHint>
              Em idade de pré-alfabetização. Dá para adicionar ou ajustar
              depois.
            </StepHint>
            <div className="mt-8 grid grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setNumChildren(n);
                    goNext();
                  }}
                  className={cn(
                    "flex h-20 items-center justify-center rounded-2xl border font-serif text-2xl transition-colors",
                    data.numChildren === n
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-card text-foreground/90 hover:border-primary/40 hover:bg-muted/40",
                  )}
                  aria-pressed={data.numChildren === n}
                >
                  {n === 4 ? "4+" : n}
                </button>
              ))}
            </div>
          </div>
        );

      case "time-per-day":
        return (
          <div>
            <StepEyebrow>Sobre a família · 2 de 3</StepEyebrow>
            <StepTitle>Quanto tempo por dia é realista para vocês?</StepTitle>
            <StepHint>
              Sem julgar. A gente ajusta as sugestões ao seu tempo de verdade.
            </StepHint>
            <div className="mt-8 space-y-3">
              {TIME_OPTIONS.map((opt) => (
                <OptionButton
                  key={opt.id}
                  label={opt.label}
                  selected={data.timePerDay === opt.id}
                  onClick={() =>
                    setData((d) => ({ ...d, timePerDay: opt.id }))
                  }
                />
              ))}
            </div>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext} disabled={!data.timePerDay}>
                Próximo
              </PrimaryCTA>
            </div>
          </div>
        );

      case "best-moments":
        return (
          <div>
            <StepEyebrow>Sobre a família · 3 de 3</StepEyebrow>
            <StepTitle>Quando costuma funcionar melhor?</StepTitle>
            <StepHint>Pode escolher quantos quiser.</StepHint>
            <div className="mt-8 space-y-3">
              {MOMENTS.map((m) => (
                <OptionButton
                  key={m.id}
                  label={m.label}
                  selected={data.bestMoments.includes(m.id)}
                  onClick={() =>
                    setData((d) => ({
                      ...d,
                      bestMoments: d.bestMoments.includes(m.id)
                        ? d.bestMoments.filter((x) => x !== m.id)
                        : [...d.bestMoments, m.id],
                    }))
                  }
                />
              ))}
            </div>
            <div className="mt-10">
              <PrimaryCTA
                onClick={goNext}
                disabled={data.bestMoments.length === 0}
              >
                Próximo
              </PrimaryCTA>
            </div>
          </div>
        );

      case "child-name": {
        const i = current.childIndex;
        const total = data.numChildren ?? 1;
        const child = data.children[i] ?? emptyChild();
        return (
          <div>
            <StepEyebrow>
              {total > 1 ? `${ordinal(i)} filho · ` : ""}Passo 1 de 4
            </StepEyebrow>
            <StepTitle>Qual o nome desse pequeno?</StepTitle>
            <div className="mt-8">
              <Input
                autoFocus
                value={child.name}
                onChange={(e) => updateChild(i, { name: e.target.value })}
                placeholder="Ex.: Manu"
                className="h-14 rounded-2xl px-4 text-lg"
                autoComplete="off"
              />
            </div>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext} disabled={!child.name.trim()}>
                Próximo
              </PrimaryCTA>
            </div>
          </div>
        );
      }

      case "child-birthdate": {
        const i = current.childIndex;
        const child = data.children[i] ?? emptyChild();
        const validation = validateBirthDate(child.birthDate);
        const showError = !!child.birthDate && !validation.ok;
        const todayIso = new Date().toISOString().slice(0, 10);
        const minIso = `${new Date().getFullYear() - MAX_AGE_YEARS}-01-01`;
        return (
          <div>
            <StepEyebrow>
              {child.name || ordinal(i)} · Passo 2 de 4
            </StepEyebrow>
            <StepTitle>Quando {child.name || "essa criança"} nasceu?</StepTitle>
            <StepHint>
              Usamos para sugerir atividades na faixa etária certa.
            </StepHint>
            <div className="mt-8">
              <Input
                type="date"
                value={child.birthDate}
                min={minIso}
                max={todayIso}
                onChange={(e) => updateChild(i, { birthDate: e.target.value })}
                className="h-14 rounded-2xl px-4 text-lg"
                aria-invalid={showError}
              />
              {showError ? (
                <p className="mt-3 text-sm text-destructive">
                  {!validation.ok ? validation.reason : null}
                </p>
              ) : child.birthDate && validation.ok ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {child.name || "Criança"} tem {ageLabel(child.birthDate)}.
                </p>
              ) : null}
            </div>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext} disabled={!validation.ok}>
                Próximo
              </PrimaryCTA>
            </div>
          </div>
        );
      }

      case "child-interests": {
        const i = current.childIndex;
        const child = data.children[i] ?? emptyChild();
        return (
          <div>
            <StepEyebrow>
              {child.name || ordinal(i)} · Passo 3 de 4
            </StepEyebrow>
            <StepTitle>
              O que {child.name || "essa criança"} mais ama fazer?
            </StepTitle>
            <StepHint>
              Escolha 2 ou 3 que mais combinam. Pode pular se ainda está
              descobrindo.
            </StepHint>
            <div className="mt-8 flex flex-wrap gap-2">
              {INTERESTS.map((opt) => (
                <ChipButton
                  key={opt.id}
                  label={opt.label}
                  selected={child.interests.includes(opt.id)}
                  onClick={() =>
                    updateChild(i, {
                      interests: child.interests.includes(opt.id)
                        ? child.interests.filter((x) => x !== opt.id)
                        : [...child.interests, opt.id],
                    })
                  }
                />
              ))}
            </div>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext}>Próximo</PrimaryCTA>
            </div>
          </div>
        );
      }

      case "child-level": {
        const i = current.childIndex;
        const child = data.children[i] ?? emptyChild();
        return (
          <div>
            <StepEyebrow>
              {child.name || ordinal(i)} · Passo 4 de 4
            </StepEyebrow>
            <StepTitle>
              Onde {child.name || "essa criança"} está hoje?
            </StepTitle>
            <StepHint>
              Sem julgar — só pra gente começar do lugar certo.
            </StepHint>
            <div className="mt-8 space-y-3">
              {LEVELS.map((opt) => (
                <OptionButton
                  key={opt.id}
                  label={opt.label}
                  selected={child.level === opt.id}
                  onClick={() => updateChild(i, { level: opt.id })}
                />
              ))}
            </div>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext} disabled={!child.level}>
                Próximo
              </PrimaryCTA>
            </div>
          </div>
        );
      }

      case "goal":
        return (
          <div>
            <StepEyebrow>Quase lá</StepEyebrow>
            <StepTitle>
              O que faria você sentir &ldquo;dever cumprido&rdquo;?
            </StepTitle>
            <StepHint>
              A gente usa sua resposta pra calibrar o tom das sugestões.
            </StepHint>
            <div className="mt-8 space-y-3">
              {GOALS.map((opt) => (
                <OptionButton
                  key={opt.id}
                  label={opt.label}
                  selected={data.goal === opt.id}
                  onClick={() => setData((d) => ({ ...d, goal: opt.id }))}
                />
              ))}
            </div>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext} disabled={!data.goal}>
                Próximo
              </PrimaryCTA>
            </div>
          </div>
        );

      case "multi-child":
        return (
          <div>
            <StepEyebrow>Última pergunta</StepEyebrow>
            <StepTitle>Topa fazer atividades com todos juntos?</StepTitle>
            <StepHint>
              Muitas atividades cabem bem para irmãos de idades diferentes —
              isso economiza tempo da mãe.
            </StepHint>
            <div className="mt-8 space-y-3">
              {MULTI_CHILD.map((opt) => (
                <OptionButton
                  key={opt.id}
                  label={opt.label}
                  selected={data.multiChildMode === opt.id}
                  onClick={() =>
                    setData((d) => ({ ...d, multiChildMode: opt.id }))
                  }
                />
              ))}
            </div>
            <div className="mt-10">
              <PrimaryCTA onClick={goNext} disabled={!data.multiChildMode}>
                Próximo
              </PrimaryCTA>
            </div>
          </div>
        );

      case "confirmation": {
        const timeLabel =
          TIME_OPTIONS.find((o) => o.id === data.timePerDay)?.label ?? "";
        const momentLabels = MOMENTS.filter((m) =>
          data.bestMoments.includes(m.id),
        ).map((m) => m.label);
        return (
          <div>
            <StepEyebrow>Tudo pronto</StepEyebrow>
            <StepTitle>
              Seu primeiro ciclo<br />
              <span className="italic">começa hoje.</span>
            </StepTitle>
            <StepHint>
              Abaixo, como vamos montar as sugestões para sua família.
            </StepHint>

            <div className="mt-8 space-y-3">
              {data.children.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-4"
                >
                  <div>
                    <p className="font-serif text-lg">{c.name || "Sem nome"}</p>
                    <p className="text-sm text-muted-foreground">
                      {ageLabel(c.birthDate) || "—"}
                      {c.interests.length > 0 && (
                        <>
                          {" · "}
                          {c.interests
                            .map(
                              (id) =>
                                INTERESTS.find((x) => x.id === id)?.label,
                            )
                            .filter(Boolean)
                            .slice(0, 2)
                            .join(", ")}
                        </>
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 space-y-2 rounded-2xl bg-muted/40 p-5 text-sm text-muted-foreground">
              <p>
                <span className="text-foreground/80">Tempo:</span> {timeLabel}
              </p>
              {momentLabels.length > 0 && (
                <p>
                  <span className="text-foreground/80">Momentos:</span>{" "}
                  {momentLabels.join(", ")}
                </p>
              )}
            </div>

            <div className="mt-10">
              <PrimaryCTA
                onClick={async () => {
                  saveOnboarding(data);
                  const total = data.children.length;
                  if (total === 0) {
                    router.push("/home");
                    return;
                  }
                  setGeneration({
                    kind: "loading",
                    currentChild: data.children[0]?.name || "",
                    doneCount: 0,
                    total,
                  });
                  try {
                    for (let i = 0; i < data.children.length; i++) {
                      const child = data.children[i];
                      setGeneration({
                        kind: "loading",
                        currentChild: child.name || `Filho ${i + 1}`,
                        doneCount: i,
                        total,
                      });
                      const curriculum = await api.generateCurriculum({ child });
                      saveCurriculum(curriculum);
                    }
                    router.push("/home");
                  } catch (e) {
                    setGeneration({
                      kind: "error",
                      message:
                        e instanceof Error ? e.message : "Falha ao gerar.",
                    });
                  }
                }}
              >
                Montar trilhas e atividades
              </PrimaryCTA>
            </div>
          </div>
        );
      }
    }
  };

  return (
    <Shell
      progress={progress}
      onBack={stepIndex > 0 ? goBack : undefined}
    >
      {renderStep()}
      {generation.kind !== "idle" && (
        <GenerationOverlay
          state={generation}
          onRetry={() => setGeneration({ kind: "idle" })}
        />
      )}
    </Shell>
  );
}

function GenerationOverlay({
  state,
  onRetry,
}: {
  state:
    | { kind: "loading"; currentChild: string; doneCount: number; total: number }
    | { kind: "error"; message: string };
  onRetry: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 px-6 backdrop-blur">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-lg">
        {state.kind === "loading" ? (
          <>
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10">
              <Sparkles className="size-6 animate-pulse text-primary" />
            </div>
            <p className="font-serif text-2xl leading-tight">
              Montando as trilhas
              <br />
              <span className="italic">de {state.currentChild}.</span>
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              Personalizando atividades com base na idade, nível e interesses.
              Costuma levar até 1 minuto por criança.
            </p>
            <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{
                  width: `${Math.max(((state.doneCount + 0.4) / state.total) * 100, 8)}%`,
                }}
              />
            </div>
            <p className="mt-3 text-xs uppercase tracking-wider text-muted-foreground">
              {state.doneCount + 1} de {state.total}
            </p>
          </>
        ) : (
          <>
            <p className="font-serif text-2xl">Algo não foi bem.</p>
            <p className="mt-3 text-sm text-muted-foreground">{state.message}</p>
            <Button onClick={onRetry} className="mt-6">
              Voltar e tentar de novo
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
