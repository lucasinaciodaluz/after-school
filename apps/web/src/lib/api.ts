import {
  Activity,
  Curriculum,
  GeneratedActivity,
  Prova,
  type GenerateCurriculumInput,
  type GenerateExtraActivityInput,
  type GenerateProvaInput,
  type Prova as ProvaType,
  type SuggestActivityInput,
} from "@after-school/types";

type ActivityPdfInput = {
  activity: GeneratedActivity;
  chapterTitle?: string;
  stageTitle?: string;
  childName?: string;
};

type ProvaPdfInput = {
  prova: ProvaType;
  withAnswers: boolean;
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      const text = await res.text();
      if (text) message = text;
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const api = {
  async suggestActivity(input: SuggestActivityInput) {
    const raw = await postJson("/api/agents/suggest-activity", input);
    return Activity.parse(raw);
  },
  async generateCurriculum(input: GenerateCurriculumInput) {
    const raw = await postJson("/api/curriculum/generate", input);
    return Curriculum.parse(raw);
  },
  async generateExtraActivity(input: GenerateExtraActivityInput) {
    const raw = await postJson("/api/curriculum/extra-activity", input);
    return GeneratedActivity.parse(raw);
  },
  async generateProva(input: GenerateProvaInput) {
    const raw = await postJson("/api/prova/generate", input);
    return Prova.parse(raw);
  },
  async provaPdf(input: ProvaPdfInput): Promise<Blob> {
    const res = await fetch(`${API_BASE}/api/prova/pdf`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `PDF request failed (${res.status})`);
    }
    return await res.blob();
  },
  async activityPdf(input: ActivityPdfInput): Promise<Blob> {
    const res = await fetch(`${API_BASE}/api/curriculum/activity-pdf`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `PDF request failed (${res.status})`);
    }
    return await res.blob();
  },
};
