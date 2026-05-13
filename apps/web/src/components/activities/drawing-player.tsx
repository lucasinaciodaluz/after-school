"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function DrawingPlayer({ prompt }: { prompt?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [color, setColor] = useState("#3b2f2f");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fffdf7";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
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
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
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
    ctx.fillStyle = "#fffdf7";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const palette = ["#3b2f2f", "#8b5e3c", "#c4a96a", "#5c3d2e", "#7a6652"];

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      {prompt && (
        <p className="mb-4 rounded-xl bg-muted/40 p-3 text-sm italic">{prompt}</p>
      )}
      <canvas
        ref={canvasRef}
        width={800}
        height={500}
        onPointerDown={start}
        onPointerMove={draw}
        onPointerUp={end}
        onPointerLeave={end}
        className="w-full touch-none rounded-xl border border-border"
        style={{ aspectRatio: "8/5" }}
      />
      <div className="mt-4 flex items-center justify-between">
        <div className="flex gap-2">
          {palette.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className="size-6 rounded-full border-2"
              style={{
                backgroundColor: c,
                borderColor: color === c ? "#fff" : "transparent",
                outline: color === c ? `2px solid ${c}` : "none",
              }}
              aria-label={`Cor ${c}`}
            />
          ))}
        </div>
        <Button variant="outline" onClick={clear}>
          Limpar
        </Button>
      </div>
    </div>
  );
}
