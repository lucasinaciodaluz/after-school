"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OrderingItem } from "@after-school/core";

export function OrderingPlayer({ items }: { items: OrderingItem[] }) {
  const [idx, setIdx] = useState(0);
  const [order, setOrder] = useState<number[]>(() => shuffleInitial(items[0]));
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);

  const item = items[idx];
  if (!item) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-center">
        <p className="font-serif text-2xl">{score} de {items.length}</p>
      </div>
    );
  }

  function shuffleInitial(it: OrderingItem | undefined): number[] {
    if (!it) return [];
    const arr = it.items.map((_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[from], next[to]] = [next[to], next[from]];
    setOrder(next);
  }

  function check() {
    const target = item.correct_order;
    const ok = order.every((v, i) => v === target[i]);
    if (ok) setScore((s) => s + 1);
    setChecked(true);
  }

  function next() {
    setIdx((i) => i + 1);
    setOrder(shuffleInitial(items[idx + 1]));
    setChecked(false);
  }

  const correct = checked && order.every((v, i) => v === item.correct_order[i]);
  const isLast = idx === items.length - 1;

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="mb-4 text-xs uppercase tracking-wider text-muted-foreground">
        Item {idx + 1} de {items.length}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {order.map((origIdx, pos) => (
          <div
            key={pos}
            className={cn(
              "flex items-center gap-1 rounded-xl border px-3 py-2 font-serif text-lg",
              checked && correct && "border-green-500 bg-green-50",
              checked && !correct && "border-red-500 bg-red-50",
              !checked && "border-border",
            )}
          >
            <button
              type="button"
              onClick={() => move(pos, pos - 1)}
              disabled={checked || pos === 0}
              className="text-xs text-muted-foreground disabled:opacity-30"
            >
              ◀
            </button>
            <span className="min-w-[1.5em] text-center">{item.items[origIdx]}</span>
            <button
              type="button"
              onClick={() => move(pos, pos + 1)}
              disabled={checked || pos === order.length - 1}
              className="text-xs text-muted-foreground disabled:opacity-30"
            >
              ▶
            </button>
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        {!checked ? (
          <Button onClick={check}>Verificar</Button>
        ) : (
          <Button onClick={next}>{isLast ? "Ver resultado" : "Próxima"}</Button>
        )}
      </div>
    </div>
  );
}
