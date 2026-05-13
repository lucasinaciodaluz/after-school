"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TracingPlayer({
  content,
  variant,
}: {
  content: string;
  variant?: "words" | "letters" | "numbers";
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);

  useEffect(() => {
    clear();
  }, []);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    drawing.current = true;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = pos(e);
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#5c3d2e";
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function end() {
    drawing.current = false;
  }

  function clear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="mb-3 text-xs uppercase tracking-wider text-muted-foreground">
        Trace por cima das {variant === "numbers" ? "números" : variant === "letters" ? "letras" : "palavras"}
      </p>
      <div className="relative w-full" style={{ aspectRatio: "8/3" }}>
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 flex items-center justify-center font-serif text-center text-[#ddd3c1]",
            variant === "letters" ? "text-7xl tracking-widest" : "text-5xl",
          )}
        >
          {content}
        </div>
        <canvas
          ref={canvasRef}
          width={800}
          height={300}
          onPointerDown={start}
          onPointerMove={draw}
          onPointerUp={end}
          onPointerLeave={end}
          className="absolute inset-0 size-full touch-none rounded-xl border border-border bg-transparent"
        />
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="outline" onClick={clear}>
          Limpar
        </Button>
      </div>
    </div>
  );
}
