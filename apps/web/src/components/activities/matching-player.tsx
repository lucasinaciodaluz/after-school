"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MatchingItem } from "@after-school/core";

export function MatchingPlayer({ items }: { items: MatchingItem[] }) {
  const first = items[0];
  const pairs = first?.pairs ?? [];

  const rights = useMemo(() => {
    const arr = pairs.map((p) => p.right);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [pairs]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  function tryMatch(right: string) {
    if (selectedLeft === null) return;
    setMatches((m) => ({ ...m, [selectedLeft]: right }));
    setSelectedLeft(null);
  }

  function check() {
    setDone(true);
  }

  const correctCount = pairs.filter((p) => matches[p.left] === p.right).length;

  if (pairs.length === 0) {
    return <p className="text-sm text-muted-foreground">Sem pareamentos.</p>;
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">
        Toque numa palavra à esquerda e depois no par correto à direita.
      </p>
      <div className="mt-5 grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          {pairs.map((p) => {
            const matched = matches[p.left];
            const isCorrect = done && matched === p.right;
            const isWrong = done && matched && matched !== p.right;
            return (
              <button
                key={p.left}
                type="button"
                onClick={() => !done && setSelectedLeft(p.left)}
                disabled={done}
                className={cn(
                  "rounded-xl border px-3 py-2 text-left transition",
                  selectedLeft === p.left && "border-primary bg-primary/10",
                  matched && !done && "border-primary/40 bg-muted/40",
                  isCorrect && "border-green-500 bg-green-50 text-green-900",
                  isWrong && "border-red-500 bg-red-50 text-red-900",
                  !matched && selectedLeft !== p.left && "border-border",
                )}
              >
                <div>{p.left}</div>
                {matched && (
                  <div className="text-xs text-muted-foreground">→ {matched}</div>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-2">
          {rights.map((r) => {
            const used = Object.values(matches).includes(r);
            return (
              <button
                key={r}
                type="button"
                onClick={() => !done && tryMatch(r)}
                disabled={done || used || selectedLeft === null}
                className={cn(
                  "rounded-xl border px-3 py-2 text-left transition disabled:opacity-40",
                  selectedLeft !== null && !used
                    ? "border-primary/40 hover:bg-primary/5"
                    : "border-border",
                )}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-5 flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          {Object.keys(matches).length}/{pairs.length} feito
        </span>
        <Button
          onClick={check}
          disabled={done || Object.keys(matches).length < pairs.length}
        >
          {done ? `${correctCount}/${pairs.length} corretas` : "Verificar"}
        </Button>
      </div>
    </div>
  );
}
