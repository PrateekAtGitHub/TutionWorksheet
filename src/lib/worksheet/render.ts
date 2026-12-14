import type { Branding, Question, Worksheet, WorksheetRequest } from "./schema";

/**
 * Worksheet JSON -> print HTML (BRD FR-05 + print-fidelity NFR).
 * A4, >= 16 mm margins, >= 11 pt body, black/grey only, and no question split
 * across pages. The same HTML is used for the on-screen preview and the PDF.
 */

export const PRODUCT_NAME = "Worksheet Studio";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Escape, keep line breaks, and turn runs of 3+ underscores into a printed blank. */
const rich = (s: string) =>
  esc(s)
    .replace(/_{3,}/g, '<span class="blank"></span>')
    .replace(/\n/g, "<br>");

const BOARD_LABEL: Record<string, string> = {
  CBSE: "CBSE",
  ICSE: "ICSE",
  IGCSE: "IGCSE",
  UK_NC: "UK National Curriculum",
  CEFR: "CEFR",
  IELTS: "IELTS",
};

const SKILL_LABEL: Record<string, string> = {
  reading_comprehension: "Reading Comprehension",
  grammar: "Grammar",
  vocabulary: "Vocabulary",
  writing: "Writing",
};

const CSS = /* css */ `
@page { size: A4; margin: 18mm 17mm 20mm 17mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0; color: #111; background: #fff;
  font: 11.5pt/1.45 "Georgia", "Times New Roman", serif;
}
h1, h2, h3, .meta, .marks, .fields, .key-label { font-family: "Helvetica Neue", Arial, sans-serif; }

.head { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #111; padding-bottom: 8px; }
.head img { height: 44px; width: auto; max-width: 140px; object-fit: contain; }
.head .centre { font: 700 14pt/1.2 "Helvetica Neue", Arial, sans-serif; }
.head .meta { font-size: 9pt; color: #444; margin-top: 2px; }
.head .copy { margin-left: auto; font: 700 9pt "Helvetica Neue", Arial, sans-serif; border: 1.5px solid #111; padding: 3px 8px; letter-spacing: .04em; }

h1 { font-size: 16pt; margin: 12px 0 4px; }
.fields { display: grid; grid-template-columns: 2.2fr 1fr 1fr 1fr; gap: 14px; font-size: 10pt; margin: 10px 0 8px; }
.fields div { border-bottom: 1px solid #555; padding-bottom: 2px; }
.general { font-style: italic; margin: 6px 0 10px; }

.passage { border: 1px solid #888; padding: 10px 12px; margin: 10px 0 14px; }
.passage h3 { margin: 0 0 6px; font-size: 12pt; break-after: avoid; }
.passage p { margin: 0 0 7px; text-align: justify; orphans: 3; widows: 3; }

.section { margin-top: 12px; }
.section h2 { font-size: 12.5pt; margin: 0 0 2px; break-after: avoid; }
.section .inst { font-size: 10.5pt; color: #333; margin: 0 0 6px; break-after: avoid; }

.q { break-inside: avoid; page-break-inside: avoid; display: grid; grid-template-columns: 26px 1fr 38px; margin: 0 0 10px; }
.q .n { font-weight: 700; }
.q .marks { text-align: right; font-size: 9.5pt; color: #333; }
.opts { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 18px; margin-top: 4px; }
.opt { display: flex; gap: 6px; align-items: baseline; }
.box { display: inline-block; width: 11px; height: 11px; border: 1.2px solid #111; border-radius: 50%; flex: none; transform: translateY(1px); }
.tf { margin-top: 4px; display: flex; gap: 24px; }
.match { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 4px; }
.match ol { margin: 0; padding-left: 20px; }
.match ol.alpha { list-style: upper-alpha; }
.lines { margin-top: 6px; }
.lines div { border-bottom: 1px solid #999; height: 8.5mm; }
.blank { display: inline-block; min-width: 28mm; border-bottom: 1px solid #111; transform: translateY(-2px); }

.sub { font: 700 10pt "Helvetica Neue", Arial, sans-serif; color: #333; margin: 0 0 6px; }
.opts.one { grid-template-columns: 1fr; }

/* Teacher key */
.key .q { grid-template-columns: 26px 1fr 38px; }
.key-label { font-size: 9pt; font-weight: 700; color: #444; text-transform: uppercase; letter-spacing: .04em; }
.key .ans { margin-top: 2px; }
.key .why { color: #444; font-size: 10pt; margin-top: 2px; }
table.rubric { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10pt; break-inside: avoid; }
table.rubric th, table.rubric td { border: 1px solid #777; padding: 5px 7px; text-align: left; vertical-align: top; }
table.rubric th { background: #eee; font-family: "Helvetica Neue", Arial, sans-serif; }

/* On-screen preview only: show the sheet at A4 width with print margins */
@media screen {
  html { background: #e9e9e6; }
  body { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 18mm 17mm 20mm; box-shadow: 0 1px 4px rgba(0,0,0,.15); }
}

/* Free-tier watermark: fixed elements repeat on every printed page */
.wm { position: fixed; top: 45%; left: 0; right: 0; text-align: center; transform: rotate(-30deg);
      font: 700 34pt "Helvetica Neue", Arial, sans-serif; color: rgba(0,0,0,.07); pointer-events: none; z-index: 0; }
`;

export type Copy = "student" | "teacher";

export function renderWorksheetHtml(
  ws: Worksheet,
  req: WorksheetRequest,
  brand: Branding,
  copy: Copy,
): string {
  const centreName = brand.paid ? brand.centreName : PRODUCT_NAME;
  const meta = [BOARD_LABEL[req.board], gradeLabel(req.grade), SKILL_LABEL[req.skill], cap(req.difficulty)].join(
    " · ",
  );

  const header = `
  <div class="head">
    ${brand.paid && brand.logoDataUrl ? `<img src="${esc(brand.logoDataUrl)}" alt="">` : ""}
    <div>
      <div class="centre">${esc(centreName)}</div>
      <div class="meta">${esc(meta)}</div>
    </div>
    <div class="copy">${copy === "student" ? "STUDENT COPY" : "TEACHER ANSWER KEY"}</div>
  </div>
  <h1>${esc(ws.title)}</h1>
  ${copy === "teacher" ? `<div class="sub">Total: ${ws.total_marks} marks</div>` : ""}`;

  const body =
    copy === "student"
      ? `
    <div class="fields"><div>Name:</div><div>Date:</div><div>Batch:</div><div>Marks: &nbsp;&nbsp;&nbsp;/ ${ws.total_marks}</div></div>
    <p class="general">${rich(ws.general_instructions)}</p>
    ${ws.passage ? passageHtml(ws.passage) : ""}
    ${ws.sections
      .map(
        (s) => `
      <div class="section">
        <h2>${esc(s.heading)}</h2>
        <p class="inst">${rich(s.instructions)}</p>
        ${s.questions.map(studentQuestion).join("")}
      </div>`,
      )
      .join("")}`
      : `
    <div class="key">
    ${ws.sections
      .map(
        (s) => `
      <div class="section">
        <h2>${esc(s.heading)}</h2>
        ${s.questions.map(keyQuestion).join("")}
      </div>`,
      )
      .join("")}
    ${ws.rubric.length ? rubricHtml(ws.rubric) : ""}
    </div>`;

  return `<!doctype html>
<html lang="en-${req.variant === "UK" ? "GB" : "US"}">
<head><meta charset="utf-8"><title>${esc(ws.title)}</title><style>${CSS}</style></head>
<body>
${brand.paid ? "" : `<div class="wm">${esc(PRODUCT_NAME)} · Free plan</div>`}
${header}
${body}
</body></html>`;
}

/** Footer shown on every PDF page (Playwright footerTemplate). */
export function footerTemplate(brand: Branding): string {
  const left = brand.paid ? brand.footer : `Made with ${PRODUCT_NAME} — free plan`;
  return `<div style="width:100%;font:8pt Helvetica,Arial,sans-serif;color:#555;padding:0 17mm;display:flex;justify-content:space-between;">
    <span>${esc(left)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
  </div>`;
}

function passageHtml(p: NonNullable<Worksheet["passage"]>) {
  const paras = p.text
    .split(/\n\s*\n/)
    .map((t) => `<p>${rich(t.trim())}</p>`)
    .join("");
  return `<div class="passage"><h3>${esc(p.title)}</h3>${paras}</div>`;
}

function marks(q: Question) {
  return `<div class="marks">[${q.marks}]</div>`;
}

function lines(n: number) {
  return n > 0 ? `<div class="lines">${"<div></div>".repeat(n)}</div>` : "";
}

function studentQuestion(q: Question) {
  let extra = "";
  if (q.type === "mcq") {
    const long = q.options.some((o) => o.length > 34);
    extra = `<div class="opts${long ? " one" : ""}">${q.options
      .map((o, i) => `<div class="opt"><span class="box"></span><span>(${"abcde"[i]}) ${rich(stripLetter(o))}</span></div>`)
      .join("")}</div>`;
  } else if (q.type === "true_false") {
    extra = `<div class="tf"><span class="opt"><span class="box"></span> True</span><span class="opt"><span class="box"></span> False</span></div>`;
  } else if (q.type === "match") {
    const [stem, ...left] = q.prompt.split("\n");
    return `<div class="q"><div class="n">${q.number}.</div><div>${rich(stem)}
      <div class="match"><ol>${left.filter(Boolean).map((l) => `<li>${rich(l.replace(/^\s*\d+[).]\s*/, ""))}</li>`).join("")}</ol>
      <ol class="alpha">${q.options.map((o) => `<li>${rich(stripLetter(o))}</li>`).join("")}</ol></div>
      ${lines(q.answer_lines)}</div>${marks(q)}</div>`;
  }
  return `<div class="q"><div class="n">${q.number}.</div><div>${rich(q.prompt)}${extra}${lines(q.answer_lines)}</div>${marks(q)}</div>`;
}

function keyQuestion(q: Question) {
  return `<div class="q"><div class="n">${q.number}.</div><div>
    <div>${rich(q.prompt.split("\n")[0])}</div>
    <div class="ans"><span class="key-label">Answer</span> ${rich(q.answer)}</div>
    ${q.explanation ? `<div class="why">${rich(q.explanation)}</div>` : ""}
  </div>${marks(q)}</div>`;
}

function rubricHtml(rows: Worksheet["rubric"]) {
  return `<div class="section"><h2>Marking rubric</h2><table class="rubric">
    <tr><th>Criterion</th><th>Marks</th><th>What earns the marks</th></tr>
    ${rows.map((r) => `<tr><td>${esc(r.criterion)}</td><td>${r.marks}</td><td>${rich(r.descriptor)}</td></tr>`).join("")}
  </table></div>`;
}

const stripLetter = (s: string) => s.replace(/^\s*\(?[a-eA-E][).]\s*/, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const gradeLabel = (g: string) => (/^\d+$/.test(g) ? `Class ${g}` : g);
