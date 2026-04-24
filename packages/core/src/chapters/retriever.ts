import type { Child } from "../onboarding";
import { bandForAge } from "../milestones";
import { stagesFor } from "./mock-data";
import { THEMES, THEME_META, type Chapter, type Stage, type Theme } from "./types";

/**
 * Interface estável. Quando o RAG real (baseado em "A Mente Bem Treinada"
 * e outros conteúdos) for implementado, trocar MockRetriever por
 * RagRetriever sem alterar o resto do código.
 */
export interface Retriever {
  getChaptersForChild(child: Child): Chapter[];
  getChapter(child: Child, theme: Theme): Chapter;
}

export class MockRetriever implements Retriever {
  getChaptersForChild(child: Child): Chapter[] {
    return THEMES.map((theme) => this.getChapter(child, theme));
  }

  getChapter(child: Child, theme: Theme): Chapter {
    const band = bandForAge(child.birthDate);
    const templates = stagesFor(theme, band.id);
    const stages: Stage[] = templates.map((t, i) => ({
      id: `${theme}-${band.id}-${i}`,
      order: i,
      title: t.title,
      description: t.description,
      durationMinutes: t.durationMinutes,
    }));

    const meta = THEME_META[theme];
    return {
      id: chapterId(child.id, theme),
      childId: child.id,
      theme,
      title: meta.label,
      description: meta.blurb,
      ageBandId: band.id,
      stages,
    };
  }
}

export function chapterId(childId: string, theme: Theme): string {
  return `${childId}__${theme}`;
}

export function parseChapterId(
  id: string,
): { childId: string; theme: Theme } | null {
  const [childId, theme] = id.split("__");
  if (!childId || !theme) return null;
  if (!(THEMES as string[]).includes(theme)) return null;
  return { childId, theme: theme as Theme };
}

export const retriever: Retriever = new MockRetriever();
