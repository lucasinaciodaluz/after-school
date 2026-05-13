"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { FillBlankItem } from "@after-school/core";

function normalize(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "");
}

export function FillBlankPlayer({ items }: { items: FillBlankItem[] }) {
  const [idx, setIdx] = useState(0);
  const [value, setValue] = useState("");
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);

  const item = items[idx];

  if (idx >= items.length) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-center">
        <p className="font-serif text-2xl">{score} de {items.length}</p>
      </div>
    );
  }
  if (!item) return null;

  const correct = checked && normalize(value) === normalize(item.answer);
  const wrong = checked && !correct;
  const isLast = idx === items.length - 1;

  function check() {
    if (normalize(value) === normalize(item.answer)) setScore((s) => s + 1);
    setChecked(true);
  }

  function next() {
    setIdx((i) => i + 1);
    setValue("");
    setChecked(false);
  }

  const sentenceParts = item.sentence.split(/_+/);

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="mb-4 text-xs uppercase tracking-wider text-muted-foreground">
        Frase {idx + 1} de {items.length}
      </div>
      <div className="font-serif text-xl leading-loose">
        {sentenceParts.map((part, i) => (
          <span key={i}>
            {part}
            {i < sentenceParts.length - 1 && (
              <Input
                value={value}
                onChange={(e) => !checked && setValue(e.target.value)}
                disabled={checked}
                className={cn(
                  "mx-1 inline-block w-32",
                  correct && "border-green-500 bg-green-50",
                  wrong && "border-red-500 bg-red-50",
                )}
              />
            )}
          </span>
        ))}
      </div>
      {wrong && (
        <p className="mt-3 text-sm text-muted-foreground">
          Resposta correta: <strong>{item.answer}</strong>
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        {!checked ? (
          <Button onClick={check} disabled={!value.trim()}>
            Verificar
          </Button>
        ) : (
          <Button onClick={next}>{isLast ? "Ver resultado" : "Próxima"}</Button>
        )}
      </div>
    </div>
  );
}
