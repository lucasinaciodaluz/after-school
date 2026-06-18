"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Download, Printer, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import type {
  DifficultyMix,
  Prova,
  ProvaDifficulty,
  QuestionMode,
  Theme,
} from "@after-school/types";

const THEMES: { value: Theme; label: string }[] = [
  { value: "portugues", label: "Português" },
  { value: "matematica", label: "Matemática" },
  { value: "mundo", label: "O mundo" },
  { value: "arte", label: "Arte" },
];

const MODES: { value: QuestionMode; label: string }[] = [
  { value: "multiple_choice", label: "Múltipla escolha" },
  { value: "open", label: "Abertas" },
  { value: "mixed", label: "Misto" },
];

const DIFFICULTIES: { key: keyof DifficultyMix; label: string }[] = [
  { key: "facil", label: "Fáceis" },
  { key: "medio", label: "Médias" },
  { key: "dificil", label: "Difíceis" },
];

const CONTEXT_PRESETS = [
  "Super-heróis",
  "Dinossauros",
  "Princesas",
  "Futebol",
  "Espaço",
  "Animais da floresta",
];

const DIFF_BADGE: Record<ProvaDifficulty, { label: string; className: string }> = {
  facil: { label: "Fácil", className: "bg-emerald-500/10 text-emerald-700" },
  medio: { label: "Médio", className: "bg-amber-500/10 text-amber-700" },
  dificil: { label: "Difícil", className: "bg-rose-500/10 text-rose-700" },
};

export default function GerarProvaPage() {
  const [age, setAge] = useState(5);
  const [themes, setThemes] = useState<Theme[]>(["portugues", "matematica"]);
  const [mix, setMix] = useState<DifficultyMix>({ facil: 3, medio: 4, dificil: 1 });
  const [mode, setMode] = useState<QuestionMode>("multiple_choice");
  const [withImages, setWithImages] = useState(false);
  const [context, setContext] = useState("");
  const [notes, setNotes] = useState("");

  const total = mix.facil + mix.medio + mix.dificil;

  function setDiff(key: keyof DifficultyMix, value: number) {
    setMix((prev) => ({ ...prev, [key]: Math.min(30, Math.max(0, value)) }));
  }

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prova, setProva] = useState<Prova | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [pdfLoading, setPdfLoading] = useState<"prova" | "gabarito" | null>(null);

  function toggleTheme(t: Theme) {
    setThemes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  }

  async function handleGenerate() {
    if (themes.length === 0) {
      setError("Escolha pelo menos um tema.");
      return;
    }
    if (total < 1) {
      setError("Defina pelo menos 1 questão na proporção.");
      return;
    }
    if (total > 40) {
      setError("Máximo de 40 questões por prova.");
      return;
    }
    setLoading(true);
    setError(null);
    setShowAnswers(false);
    try {
      const result = await api.generateProva({
        ageYears: age,
        themes,
        questionMode: mode,
        difficultyMix: mix,
        withImages,
        context: context.trim(),
        notes: notes.trim(),
      });
      setProva(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar a prova.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDownloadPdf(withAnswers: boolean) {
    if (!prova) return;
    setPdfLoading(withAnswers ? "gabarito" : "prova");
    try {
      const blob = await api.provaPdf({ prova, withAnswers });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${prova.title}${withAnswers ? " (gabarito)" : ""}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar o PDF.");
    } finally {
      setPdfLoading(null);
    }
  }

  const themeLabel = (t: Theme) =>
    THEMES.find((x) => x.value === t)?.label ?? t;

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto w-full max-w-2xl px-5 pt-10 sm:px-6">
        <div className="flex items-center justify-between">
          <Link
            href="/home"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Voltar
          </Link>
          <Link
            href="/"
            className="font-serif text-lg tracking-tight text-muted-foreground hover:text-foreground"
          >
            After School
          </Link>
        </div>

        <div className="mt-10">
          <p className="text-sm text-muted-foreground">Avaliação rápida.</p>
          <h1 className="mt-1 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">
            Gerar prova
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Diga a idade da criança e os temas. Montamos uma prova com gabarito,
            baseada nos nossos livros de referência.
          </p>
        </div>
      </header>

      <section className="mx-auto mt-8 w-full max-w-2xl px-5 sm:px-6">
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
          {/* Idade */}
          <label className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Idade da criança
          </label>
          <div className="mt-3 flex items-center gap-3">
            <input
              type="number"
              min={2}
              max={12}
              value={age}
              onChange={(e) =>
                setAge(Math.min(12, Math.max(2, Number(e.target.value) || 2)))
              }
              className="h-11 w-24 rounded-xl border border-border bg-background px-4 text-center text-lg tabular-nums outline-none focus:border-primary"
            />
            <span className="text-sm text-muted-foreground">anos</span>
          </div>

          {/* Temas */}
          <label className="mt-7 block text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Temas
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            {THEMES.map((t) => {
              const active = themes.includes(t.value);
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => toggleTheme(t.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition",
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-muted",
                  )}
                >
                  {active && <Check className="size-3.5" />}
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Tipo de questão */}
          <label className="mt-7 block text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Tipo de questão
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setMode(m.value)}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm transition",
                  mode === m.value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:bg-muted",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Proporção por dificuldade */}
          <div className="mt-7 flex items-baseline justify-between">
            <label className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
              Questões por dificuldade
            </label>
            <span className="text-xs text-muted-foreground">
              {total} {total === 1 ? "questão" : "questões"} no total
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {DIFFICULTIES.map((d) => (
              <div
                key={d.key}
                className="flex flex-col items-center gap-2 rounded-xl border border-border bg-background p-3"
              >
                <span className="text-xs text-muted-foreground">{d.label}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`menos ${d.label}`}
                    onClick={() => setDiff(d.key, mix[d.key] - 1)}
                    className="flex size-7 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:bg-muted"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={mix[d.key]}
                    onChange={(e) => setDiff(d.key, Number(e.target.value) || 0)}
                    className="h-8 w-12 rounded-lg border border-border bg-background text-center text-base tabular-nums outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    aria-label={`mais ${d.label}`}
                    onClick={() => setDiff(d.key, mix[d.key] + 1)}
                    className="flex size-7 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:bg-muted"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Fácil = base da faixa etária · Difícil = desafio no topo da faixa. A idade
            define o nível; a dificuldade modula dentro dele.
          </p>

          {/* Ilustrações */}
          <button
            type="button"
            onClick={() => setWithImages((v) => !v)}
            className="mt-7 flex w-full items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3 text-left transition hover:bg-muted"
          >
            <span>
              <span className="text-sm font-medium">Gerar ilustrações</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Uma imagem por questão, criada por IA. Deixa a geração mais lenta.
              </span>
            </span>
            <span
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition",
                withImages ? "bg-primary" : "bg-muted-foreground/30",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-5 rounded-full bg-background transition-all",
                  withImages ? "left-[22px]" : "left-0.5",
                )}
              />
            </span>
          </button>

          {/* Tema / contexto lúdico */}
          <label className="mt-7 block text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Tema da prova <span className="normal-case">(opcional)</span>
          </label>
          <p className="mt-1 text-xs text-muted-foreground">
            Ambienta as perguntas e as imagens num universo — sem mudar o que é avaliado.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CONTEXT_PRESETS.map((c) => {
              const active = context.trim().toLowerCase() === c.toLowerCase();
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setContext(active ? "" : c)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm transition",
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-muted",
                  )}
                >
                  {c}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Ou escreva outro: piratas, fundo do mar, fazenda…"
            maxLength={120}
            className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"
          />

          {/* Observações */}
          <label className="mt-7 block text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Observações <span className="normal-case">(opcional)</span>
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: focar em rimas; evitar números acima de 20."
            rows={2}
            className="mt-3 w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"
          />

          <Button
            onClick={handleGenerate}
            disabled={loading}
            className="mt-7 h-12 w-full rounded-full"
          >
            {loading ? (
              <>
                <Sparkles className="mr-2 size-4 animate-pulse" />
                {withImages ? "Montando e ilustrando…" : "Montando a prova…"}
              </>
            ) : (
              <>
                <Sparkles className="mr-2 size-4" />
                Gerar prova
              </>
            )}
          </Button>

          {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
        </div>
      </section>

      {prova && (
        <section className="mx-auto mt-10 w-full max-w-2xl px-5 pb-20 sm:px-6">
          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl leading-tight tracking-tight">
                  {prova.title}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {prova.ageYears} anos ·{" "}
                  {prova.themes.map(themeLabel).join(", ")} ·{" "}
                  {prova.questions.length} questões
                  {prova.context ? ` · tema: ${prova.context}` : ""}
                </p>
              </div>
              <Button
                variant="outline"
                className="h-9 rounded-full"
                onClick={() => setShowAnswers((s) => !s)}
              >
                {showAnswers ? "Ocultar gabarito" : "Mostrar gabarito"}
              </Button>
            </div>

            {/* Ações de PDF */}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="h-9 rounded-full"
                onClick={() => handleDownloadPdf(false)}
                disabled={pdfLoading !== null}
              >
                <Download className="mr-2 size-4" />
                {pdfLoading === "prova" ? "Gerando…" : "PDF (prova)"}
              </Button>
              <Button
                variant="outline"
                className="h-9 rounded-full"
                onClick={() => handleDownloadPdf(true)}
                disabled={pdfLoading !== null}
              >
                <Download className="mr-2 size-4" />
                {pdfLoading === "gabarito" ? "Gerando…" : "PDF (com gabarito)"}
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-9 rounded-full"
                onClick={() => window.print()}
                aria-label="Imprimir"
              >
                <Printer className="size-4" />
              </Button>
            </div>

            {prova.instructions && (
              <p className="mt-4 rounded-2xl bg-muted/50 px-4 py-3 text-sm text-foreground/80">
                {prova.instructions}
              </p>
            )}

            <ol className="mt-6 flex flex-col gap-6">
              {prova.questions.map((q) => (
                <li key={q.number} className="border-t border-border pt-5">
                  <div className="flex items-baseline gap-2">
                    <span className="font-serif text-lg text-primary tabular-nums">
                      {q.number}.
                    </span>
                    <p className="flex-1 text-[0.95rem] leading-relaxed">
                      {q.statement}
                    </p>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                        DIFF_BADGE[q.difficulty].className,
                      )}
                    >
                      {DIFF_BADGE[q.difficulty].label}
                    </span>
                  </div>

                  {q.imageUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={q.imageUrl}
                      alt=""
                      className="mt-3 ml-6 max-h-60 rounded-2xl border border-border"
                    />
                  )}

                  {q.kind === "multiple_choice" && q.options.length > 0 ? (
                    <ul className="mt-3 flex flex-col gap-2 pl-6">
                      {q.options.map((opt, i) => {
                        const correct =
                          showAnswers && i === q.correctIndex;
                        return (
                          <li
                            key={i}
                            className={cn(
                              "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm",
                              correct
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border",
                            )}
                          >
                            <span className="font-medium tabular-nums text-muted-foreground">
                              {String.fromCharCode(97 + i)})
                            </span>
                            <span className="flex-1">{opt}</span>
                            {correct && <Check className="size-4" />}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="mt-3 pl-6">
                      <div className="h-7 border-b border-dashed border-border" />
                      <div className="mt-3 h-7 border-b border-dashed border-border" />
                      {showAnswers && q.expectedAnswer && (
                        <p className="mt-3 rounded-xl bg-primary/10 px-3 py-2 text-sm text-primary">
                          <span className="font-medium">Resposta esperada: </span>
                          {q.expectedAnswer}
                        </p>
                      )}
                    </div>
                  )}

                  {showAnswers && q.explanation && (
                    <p className="mt-2 pl-6 text-xs text-muted-foreground">
                      {q.explanation}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-6 flex justify-center">
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={handleGenerate}
              disabled={loading}
            >
              <RefreshCw className="mr-2 size-4" />
              Gerar outra prova
            </Button>
          </div>
        </section>
      )}
    </main>
  );
}
