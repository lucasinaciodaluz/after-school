import type { OnboardingData } from "@after-school/core";

const STORAGE_KEY = "primeiros-passos:onboarding";

export function saveOnboarding(data: OnboardingData): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function loadOnboarding(): OnboardingData | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OnboardingData;
  } catch {
    return null;
  }
}

export function clearOnboarding(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(STORAGE_KEY);
}

/**
 * Remove uma criança do onboarding. Não toca em curriculum/progress —
 * o caller deve chamar clearCurriculumAndProgress(childId) antes pra limpar
 * tudo da criança.
 */
export function removeChildFromOnboarding(childId: string): void {
  const data = loadOnboarding();
  if (!data) return;
  data.children = data.children.filter((c) => c.id !== childId);
  if (typeof data.numChildren === "number") {
    data.numChildren = Math.max(0, data.children.length);
  }
  saveOnboarding(data);
}
