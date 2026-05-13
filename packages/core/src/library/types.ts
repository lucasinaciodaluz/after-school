export type ActivityType =
  | "quiz"
  | "matching"
  | "ordering"
  | "fill_blank"
  | "tracing"
  | "drawing"
  | "letters";

export type ActivityDifficulty = "easy" | "medium" | "hard";

export type QuizItem = {
  question: string;
  options: string[];
  correct: number;
};

export type MatchingPair = { left: string; right: string };
export type MatchingItem = { pairs: MatchingPair[] };

export type OrderingItem = {
  items: string[];
  correct_order: number[];
};

export type FillBlankItem = {
  sentence: string;
  answer: string;
};

export type TracingItem = {
  content: string;
  type?: "words" | "letters" | "numbers";
};

export type ActivityMetadata = {
  area: string;
  difficulty: ActivityDifficulty;
  estimated_minutes: number;
};

export type LibraryActivity = {
  id: string;
  type: ActivityType;
  title: string;
  instructions: string;
  items: unknown[];
  metadata: ActivityMetadata;
  goal_name: string;
  goal_area: string;
  prompt?: string;
  content?: string;
};
