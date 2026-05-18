import {
  Activity,
  Curriculum,
  GeneratedActivity,
  type GenerateCurriculumInput,
  type GenerateExtraActivityInput,
  type SuggestActivityInput,
} from "@after-school/types";

type ActivityPdfInput = {
  activity: GeneratedActivity;
  chapterTitle?: string;
  stageTitle?: string;
  childName?: string;
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

/* -------------------------------------------------------------------------- */
/* Tradução de erro do backend para mensagem amigável                         */
/* -------------------------------------------------------------------------- */
//
// O backend (FastAPI) devolve `{ detail }` em todos os erros:
//   - 422 (Pydantic): detail é um array `[{ loc, msg, type, ... }]`
//   - 5xx (HTTPException nosso): detail é uma string com a exceção
//
// Aqui mapeamos para frases em PT-BR que cabem no card de erro da UI. Nada
// técnico vai pro usuário — bugs internos viram "instabilidade". Casos onde a
// causa é dado do usuário (ex: birthDate) têm mensagem específica.

type PydanticIssue = { loc?: (string | number)[]; msg?: string; type?: string };

function friendlyError(status: number, detail: unknown): string {
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as PydanticIssue;
    const raw = (first.msg ?? "").replace(/^Value error,\s*/i, "").trim();
    const loc = Array.isArray(first.loc) ? first.loc.join(".") : "";

    if (loc.includes("birthDate")) {
      if (raw.toLowerCase().includes("antiga")) {
        return "A data de nascimento parece estar incorreta. Confira o ano.";
      }
      if (raw.toLowerCase().includes("futuro")) {
        return "A data de nascimento não pode estar no futuro.";
      }
      if (raw.toLowerCase().includes("iso") || raw.toLowerCase().includes("yyyy")) {
        return "Use o formato dia/mês/ano completo na data de nascimento.";
      }
      return "Confira a data de nascimento.";
    }

    if (loc.includes("name") && raw.toLowerCase().includes("string")) {
      return "Preencha o nome da criança.";
    }
    if (loc.includes("children") && raw.toLowerCase().includes("short")) {
      return "Cadastre pelo menos uma criança antes de continuar.";
    }

    if (raw) return raw;
    return "Algum dado parece estar incorreto. Confira e tente de novo.";
  }

  if (status === 408 || status === 504) {
    return "A geração demorou demais. Tenta de novo — costuma funcionar na segunda.";
  }
  if (status >= 500) {
    return "Estamos com instabilidade agora. Tenta de novo em alguns segundos.";
  }
  if (status === 422) {
    return "Algum dado parece estar incorreto. Confira e tente de novo.";
  }
  if (status === 401 || status === 403) {
    return "Sem permissão pra essa ação.";
  }
  if (status === 404) {
    return "Não encontrei o que você pediu.";
  }
  return "Algo deu errado. Tenta de novo.";
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Sem conexão. Verifique sua internet e tente de novo.");
  }

  if (!res.ok) {
    let detail: unknown;
    try {
      const data = (await res.json()) as { detail?: unknown };
      detail = data?.detail;
    } catch {
      // resposta sem JSON (ex: 504 da própria Vercel) — segue só com o status
    }
    throw new Error(friendlyError(res.status, detail));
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
  async activityPdf(input: ActivityPdfInput): Promise<Blob> {
    const { generateActivityPdf } = await import("./activity-pdf");
    return generateActivityPdf(input);
  },
};
