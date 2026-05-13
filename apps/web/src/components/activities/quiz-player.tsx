"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { QuizItem } from "@after-school/core";

export function QuizPlayer({ items }: { items: QuizItem[] }) {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);

  const item = items[idx];
  if (!item) return <p className="text-sm text-muted-foreground">Sem perguntas.</p>;

  const isLast = idx === items.length - 1;

  function check() {
    if (selected === null) return;
    if (selected === item.correct) setCorrectCount((c) => c + 1);
    setChecked(true);
  }

  function next() {
    setIdx((i) => i + 1);
    setSelected(null);
    setChecked(false);
  }

  if (idx >= items.length) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-center">
        <p className="font-serif text-2xl">Você acertou {correctCount} de {items.length}!</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {correctCount === items.length ? "Tudo certo, parabéns!" : "Bom trabalho!"}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="mb-4 text-xs uppercase tracking-wider text-muted-foreground">
        Pergunta {idx + 1} de {items.length}
      </div>
      <p className="font-serif text-xl">{item.question}</p>
      <div className="mt-5 flex flex-col gap-2">
        {item.options.map((opt, i) => {
          const isSel = selected === i;
          const isCorrect = checked && i === item.correct;
          const isWrong = checked && isSel && i !== item.correct;
          return (
            <button
              key={i}
              type="button"
              onClick={() => !checked && setSelected(i)}
              disabled={checked}
              className={cn(
                "rounded-xl border px-4 py-3 text-left transition",
                isCorrect && "border-green-500 bg-green-50 text-green-900",
                isWrong && "border-red-500 bg-red-50 text-red-900",
                !checked && isSel && "border-primary bg-primary/10",
                !checked && !isSel && "border-border hover:border-primary/40",
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        {!checked ? (
          <Button onClick={check} disabled={selected === null}>
            Verificar
          </Button>
        ) : (
          <Button onClick={next}>{isLast ? "Ver resultado" : "Próxima"}</Button>
        )}
      </div>
    </div>
  );
}
