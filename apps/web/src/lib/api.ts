import { Activity, type SuggestActivityInput } from "@after-school/types";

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
};
