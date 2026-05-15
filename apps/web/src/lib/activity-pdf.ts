import type { GeneratedActivity } from "@after-school/types";

type Input = {
  activity: GeneratedActivity;
  chapterTitle?: string;
  stageTitle?: string;
  childName?: string;
};

const STYLE = `
<style>
  .pergaminho-root {
    font-family: Georgia, 'Palatino Linotype', 'Book Antiqua', Palatino, serif;
    color: #3b2f2f;
    line-height: 1.55;
    background: #fffdf7;
    margin: 0;
    padding: 0;
    width: 210mm;
    box-sizing: border-box;
  }
  .pergaminho-root * { box-sizing: border-box; }
  .page-border {
    border: 2px solid #8b7355;
    padding: 28px 32px;
    margin: 18mm 14mm;
    position: relative;
  }
  .page-border::before {
    content: "";
    position: absolute;
    top: 6px; left: 6px; right: 6px; bottom: 6px;
    border: 1px solid #c4a96a;
    pointer-events: none;
  }
  .header {
    text-align: center;
    padding-bottom: 14px;
    margin-bottom: 22px;
    border-bottom: 1px solid #c4a96a;
  }
  .header .ornament {
    font-size: 18px; color: #c4a96a; letter-spacing: 8px; margin-bottom: 6px;
  }
  .header h1 {
    font-size: 22px; color: #5c3d2e; margin: 4px 0; font-weight: normal; font-style: italic;
  }
  .header .subtitle {
    font-size: 12px; color: #8b7355; letter-spacing: 2px; text-transform: uppercase;
  }
  .header .child-info {
    font-size: 12px; color: #7a6652; margin-top: 6px;
  }
  .instructions {
    background: #f7f0e3;
    border-left: 3px solid #c4a96a;
    padding: 10px 14px;
    margin-bottom: 20px;
    font-size: 13px; color: #6b5744; font-style: italic;
  }
  .objective {
    margin-bottom: 18px;
    font-size: 12px; color: #7a6652;
  }
  .objective strong {
    letter-spacing: 1.5px; color: #5c3d2e; text-transform: uppercase;
  }
  .activity-section h2 {
    font-size: 15px; color: #5c3d2e;
    letter-spacing: 1.5px; text-transform: uppercase;
    border-bottom: 1px dotted #c4a96a;
    padding-bottom: 4px; margin: 18px 0 12px;
  }
  .exercise {
    margin-bottom: 14px;
    padding: 12px 14px;
    border: 1px solid #e0d5c1;
    background: #fefcf6;
  }
  .exercise-number {
    font-weight: bold; color: #8b5e3c;
    font-size: 12px; text-transform: uppercase;
  }
  .question-text { font-size: 14px; margin: 6px 0; }
  ol.options, ul.options { margin: 6px 0 0 22px; padding: 0; }
  ol.options li, ul.options li { margin: 4px 0; font-size: 13px; }
  .blank {
    display: inline-block;
    border-bottom: 1.5px solid #8b7355;
    min-width: 80px;
    padding: 0 6px;
  }
  .pair-table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  .pair-table td {
    padding: 8px 12px;
    border: 1px solid #d4c4a8;
    font-size: 14px;
    vertical-align: middle;
  }
  .pair-table td.connector {
    border: none; color: #c4a96a; text-align: center; font-size: 18px; letter-spacing: 4px;
  }
  .ordering-row { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; }
  .ordering-row .token { border: 1px solid #c4a96a; padding: 6px 12px; background: #fefcf6; font-size: 14px; }
  .answer-boxes { margin-top: 10px; }
  .answer-box {
    display: inline-block;
    border: 1px dashed #8b7355;
    width: 32px; height: 32px;
    margin: 0 4px;
  }
  .trace-content {
    font-size: 56px; color: #ddd3c1; text-align: center;
    letter-spacing: 14px; margin: 18px 0; font-family: Georgia, serif;
  }
  .trace-lines { margin: 18px 0; }
  .trace-line { border-bottom: 1px solid #c4a96a; height: 38px; margin: 0 0 10px; }
  .drawing-box {
    border: 1.5px solid #c4a96a;
    min-height: 360px;
    margin-top: 10px;
  }
  .footer {
    text-align: center; font-size: 10px; color: #b5a48c;
    margin-top: 26px; border-top: 1px solid #e0d5c1;
    padding-top: 8px; font-style: italic;
  }
</style>
`;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function olOptions(options: string[]): string {
  const items = options.map((o) => `<li>${esc(o)}</li>`).join("");
  return `<ol class="options" type="A">${items}</ol>`;
}

type Dict = Record<string, unknown>;
function isDict(x: unknown): x is Dict {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function renderQuiz(activity: GeneratedActivity): [string, string] {
  const blocks: string[] = [];
  (activity.items || []).forEach((item: unknown, i: number) => {
    if (!isDict(item)) return;
    const q = esc(String(item.question ?? ""));
    const opts = Array.isArray(item.options) ? item.options.map((o) => String(o)) : [];
    blocks.push(
      `<div class="exercise">` +
        `<div class="exercise-number">Pergunta ${i + 1}</div>` +
        `<div class="question-text">${q}</div>` +
        olOptions(opts) +
        `</div>`,
    );
  });
  return ["Marque a resposta certa", blocks.join("") || "<p>(sem perguntas)</p>"];
}

function renderMatching(activity: GeneratedActivity): [string, string] {
  const first = activity.items?.[0];
  const pairs = isDict(first) && Array.isArray(first.pairs) ? first.pairs : [];
  const rows = pairs
    .map((p) => {
      if (!isDict(p)) return "";
      const left = esc(String(p.left ?? ""));
      const right = esc(String(p.right ?? ""));
      return `<tr><td>${left}</td><td class="connector">· · · · ·</td><td>${right}</td></tr>`;
    })
    .join("");
  const body =
    `<p style="font-size:13px;color:#6b5744;">Ligue cada item da coluna esquerda ao par certo na direita.</p>` +
    `<table class="pair-table">${rows}</table>`;
  return ["Ligue os pares", body];
}

function renderOrdering(activity: GeneratedActivity): [string, string] {
  const blocks: string[] = [];
  (activity.items || []).forEach((item: unknown, i: number) => {
    if (!isDict(item)) return;
    const tokens = Array.isArray(item.items) ? item.items : [];
    const tokHtml = tokens.map((t) => `<span class="token">${esc(String(t))}</span>`).join("");
    const boxes = tokens.map(() => `<span class="answer-box"></span>`).join("");
    blocks.push(
      `<div class="exercise">` +
        `<div class="exercise-number">Item ${i + 1}</div>` +
        `<div class="ordering-row">${tokHtml}</div>` +
        `<div class="answer-boxes">Ordem certa: ${boxes}</div>` +
        `</div>`,
    );
  });
  return ["Coloque na ordem", blocks.join("") || "<p>(sem itens)</p>"];
}

function renderFillBlank(activity: GeneratedActivity): [string, string] {
  const blocks: string[] = [];
  (activity.items || []).forEach((item: unknown, i: number) => {
    if (!isDict(item)) return;
    const sentence = String(item.sentence ?? "");
    let rendered = "";
    let idx = 0;
    while (idx < sentence.length) {
      const ch = sentence[idx];
      if (ch === "_") {
        while (idx < sentence.length && sentence[idx] === "_") idx++;
        rendered += `<span class="blank">&nbsp;</span>`;
      } else {
        rendered += esc(ch);
        idx++;
      }
    }
    blocks.push(
      `<div class="exercise">` +
        `<div class="exercise-number">Frase ${i + 1}</div>` +
        `<div class="question-text">${rendered}</div>` +
        `</div>`,
    );
  });
  return ["Complete as frases", blocks.join("") || "<p>(sem frases)</p>"];
}

function renderTracing(activity: GeneratedActivity): [string, string] {
  const first = activity.items?.[0];
  const content =
    (isDict(first) && typeof first.content === "string" ? first.content : null) ??
    activity.content ??
    "";
  const lines = Array.from({ length: 4 }, () => `<div class="trace-line"></div>`).join("");
  const body =
    `<div class="trace-content">${esc(content)}</div>` +
    `<p style="font-size:12px;color:#7a6652;">Trace por cima das letras claras. Depois, copie nas linhas.</p>` +
    `<div class="trace-lines">${lines}</div>`;
  return ["Hora de traçar", body];
}

function renderDrawing(activity: GeneratedActivity): [string, string] {
  const prompt = esc(activity.prompt ?? activity.instructions ?? "");
  const body =
    `<p style="font-size:14px;color:#5c3d2e;">${prompt}</p>` +
    `<div class="drawing-box"></div>`;
  return ["Hora de desenhar", body];
}

function renderLetters(activity: GeneratedActivity): [string, string] {
  const content = activity.content ?? "";
  const lines = Array.from({ length: 5 }, () => `<div class="trace-line"></div>`).join("");
  const body =
    `<div class="trace-content">${esc(content)}</div>` +
    `<p style="font-size:12px;color:#7a6652;">Passe o dedo, leia em voz alta, depois pratique nas linhas.</p>` +
    `<div class="trace-lines">${lines}</div>`;
  return ["Letras", body];
}

const RENDERERS: Record<string, (a: GeneratedActivity) => [string, string]> = {
  quiz: renderQuiz,
  matching: renderMatching,
  ordering: renderOrdering,
  fill_blank: renderFillBlank,
  tracing: renderTracing,
  drawing: renderDrawing,
  letters: renderLetters,
};

function buildHtml({ activity, chapterTitle = "", stageTitle = "", childName = "" }: Input): string {
  const renderer = RENDERERS[activity.type];
  const [sectionTitle, body] = renderer
    ? renderer(activity)
    : ["Atividade", `<p>${esc(activity.instructions)}</p>`];

  const objectiveBlock = activity.objective
    ? `<div class="objective"><strong>Objetivo:</strong> ${esc(activity.objective)}</div>`
    : "";

  const subtitle = [chapterTitle, stageTitle].filter(Boolean).map(esc).join(" · ");
  const dateLine = new Date().toLocaleDateString("pt-BR");

  return `
${STYLE}
<div class="pergaminho-root">
  <div class="page-border">
    <div class="header">
      <div class="ornament">❧ ✦ ❧</div>
      <h1>${esc(activity.title)}</h1>
      <div class="subtitle">${subtitle}</div>
      <div class="child-info">${esc(childName)}</div>
    </div>

    <div class="instructions">${esc(activity.instructions)}</div>
    ${objectiveBlock}

    <div class="activity-section">
      <h2>${sectionTitle}</h2>
      ${body}
    </div>

    <div class="footer">After School · A Mente Bem Treinada · ${dateLine}</div>
  </div>
</div>
`;
}

export async function generateActivityPdf(input: Input): Promise<Blob> {
  if (typeof window === "undefined") {
    throw new Error("generateActivityPdf só pode rodar no cliente.");
  }
  const html2pdf = (await import("html2pdf.js")).default;

  const container = document.createElement("div");
  container.innerHTML = buildHtml(input);
  container.style.position = "fixed";
  container.style.left = "-10000px";
  container.style.top = "0";
  container.style.width = "210mm";
  document.body.appendChild(container);

  try {
    const blob: Blob = await html2pdf()
      .set({
        margin: 0,
        filename: `${input.activity.title || "atividade"}.pdf`,
        image: { type: "jpeg", quality: 0.95 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#fffdf7",
          // Tailwind v4/shadcn injetam oklch()/lab() em CSS vars no :root que
          // html2canvas não parseia. Quando ele clona o DOM pra rasterizar,
          // estes stylesheets vêm junto. Removemos as folhas do app no clone
          // pra que só o <style> do template pergaminho (com cores hex) reste.
          onclone: (clonedDoc: Document) => {
            clonedDoc.head
              .querySelectorAll('link[rel="stylesheet"], style')
              .forEach((el) => el.remove());
            const reset = clonedDoc.createElement("style");
            reset.textContent =
              "html,body{background:#fffdf7;color:#3b2f2f;color-scheme:light only;}html,body,*{--tw-bg-opacity:1;--tw-text-opacity:1;}";
            clonedDoc.head.appendChild(reset);
            clonedDoc.documentElement.className = "";
            clonedDoc.body.className = "";
          },
        },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      })
      .from(container.querySelector(".pergaminho-root") as HTMLElement)
      .outputPdf("blob");
    return blob;
  } finally {
    container.remove();
  }
}
