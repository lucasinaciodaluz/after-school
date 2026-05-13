"use client";

import type {
  FillBlankItem,
  LibraryActivity,
  MatchingItem,
  OrderingItem,
  QuizItem,
  TracingItem,
} from "@after-school/core";
import { QuizPlayer } from "./quiz-player";
import { MatchingPlayer } from "./matching-player";
import { OrderingPlayer } from "./ordering-player";
import { FillBlankPlayer } from "./fill-blank-player";
import { DrawingPlayer } from "./drawing-player";
import { TracingPlayer } from "./tracing-player";

export function ActivityPlayer({ activity }: { activity: LibraryActivity }) {
  switch (activity.type) {
    case "quiz":
      return <QuizPlayer items={activity.items as QuizItem[]} />;
    case "matching":
      return <MatchingPlayer items={activity.items as MatchingItem[]} />;
    case "ordering":
      return <OrderingPlayer items={activity.items as OrderingItem[]} />;
    case "fill_blank":
      return <FillBlankPlayer items={activity.items as FillBlankItem[]} />;
    case "drawing":
      return <DrawingPlayer prompt={activity.prompt} />;
    case "tracing": {
      const it = (activity.items as TracingItem[])[0];
      return (
        <TracingPlayer
          content={it?.content ?? activity.content ?? ""}
          variant={it?.type}
        />
      );
    }
    case "letters":
      return (
        <TracingPlayer
          content={activity.content ?? ""}
          variant="letters"
        />
      );
    default:
      return (
        <p className="text-sm text-muted-foreground">
          Tipo de atividade ainda não suportado.
        </p>
      );
  }
}
