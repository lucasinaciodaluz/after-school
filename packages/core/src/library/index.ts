import raw from "./data.json";
import type { LibraryActivity } from "./types";

export * from "./types";

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

type RawActivity = Omit<LibraryActivity, "id"> & {
  // Some LLM outputs put the item fields at the activity root instead of
  // nesting them inside items[]. Capture all known root-level extras so we
  // can rebuild items[] consistently.
  pairs?: unknown;
  question?: string;
  options?: string[];
  correct?: number;
  sentence?: string;
  answer?: string;
  correct_order?: number[];
};

function normalizeItems(a: RawActivity): unknown[] {
  if (Array.isArray(a.items) && a.items.length > 0) {
    // ordering with flat string[] + root correct_order
    if (a.type === "ordering" && typeof a.items[0] === "string") {
      return [
        {
          items: a.items,
          correct_order:
            a.correct_order ?? (a.items as unknown[]).map((_, i) => i),
        },
      ];
    }
    return a.items;
  }
  switch (a.type) {
    case "matching":
      if (a.pairs) return [{ pairs: a.pairs }];
      return [];
    case "quiz":
      if (a.question && a.options) {
        return [{ question: a.question, options: a.options, correct: a.correct ?? 0 }];
      }
      return [];
    case "fill_blank":
      if (a.sentence && a.answer !== undefined) {
        return [{ sentence: a.sentence, answer: a.answer }];
      }
      return [];
    case "ordering":
      if (a.correct_order) {
        return [{ items: [], correct_order: a.correct_order }];
      }
      return [];
    default:
      return a.items ?? [];
  }
}

const ACTIVITIES: LibraryActivity[] = (raw as RawActivity[]).map((a, idx) => ({
  ...a,
  items: normalizeItems(a),
  id: `${idx + 1}-${slugify(a.title)}`,
}));

export function getAllActivities(): LibraryActivity[] {
  return ACTIVITIES;
}

export function getActivityById(id: string): LibraryActivity | undefined {
  return ACTIVITIES.find((a) => a.id === id);
}

export function getActivityAreas(): string[] {
  return Array.from(new Set(ACTIVITIES.map((a) => a.goal_area))).sort();
}

export function getActivityTypes(): string[] {
  return Array.from(new Set(ACTIVITIES.map((a) => a.type)));
}
