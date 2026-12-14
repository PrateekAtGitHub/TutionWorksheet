import type { Worksheet, WorksheetRequest } from "./schema";

/**
 * Deterministic checks run after generation (BRD FR-03 "lightweight consistency
 * check"). They catch structural mistakes cheaply; content correctness is still
 * reviewed by the tutor in the inline editor.
 */

export type CheckIssue = { severity: "error" | "warning"; where: string; message: string };

// Small UK<->US list covering words that show up often in school English.
const UK_US: Array<[string, string]> = [
  ["colour", "color"],
  ["favourite", "favorite"],
  ["honour", "honor"],
  ["neighbour", "neighbor"],
  ["behaviour", "behavior"],
  ["centre", "center"],
  ["theatre", "theater"],
  ["organise", "organize"],
  ["realise", "realize"],
  ["recognise", "recognize"],
  ["apologise", "apologize"],
  ["travelled", "traveled"],
  ["cancelled", "canceled"],
  ["jewellery", "jewelry"],
  ["grey", "gray"],
  ["defence", "defense"],
  // Left out on purpose: practice/practise, meter/metre, program/programme,
  // license/licence — both spellings are valid UK English in some senses.
];

function allText(ws: Worksheet): Array<{ where: string; text: string }> {
  const out: Array<{ where: string; text: string }> = [
    { where: "title", text: ws.title },
    { where: "instructions", text: ws.general_instructions },
  ];
  if (ws.passage) out.push({ where: "passage", text: `${ws.passage.title}\n${ws.passage.text}` });
  for (const s of ws.sections) {
    out.push({ where: `section "${s.heading}"`, text: `${s.heading}\n${s.instructions}` });
    for (const q of s.questions) {
      out.push({
        where: `Q${q.number}`,
        text: [q.prompt, ...q.options, q.answer, q.explanation].join("\n"),
      });
    }
  }
  return out;
}

export function checkWorksheet(ws: Worksheet, req: WorksheetRequest): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const questions = ws.sections.flatMap((s) => s.questions);

  // Question count and numbering
  if (questions.length !== req.question_count) {
    issues.push({
      severity: "warning",
      where: "worksheet",
      message: `Asked for ${req.question_count} questions, got ${questions.length}.`,
    });
  }
  questions.forEach((q, i) => {
    if (q.number !== i + 1) {
      issues.push({ severity: "error", where: `Q${q.number}`, message: `Expected question number ${i + 1}.` });
    }
  });

  // Marks add up
  const sum = questions.reduce((a, q) => a + q.marks, 0);
  if (sum !== ws.total_marks) {
    issues.push({
      severity: "error",
      where: "total_marks",
      message: `total_marks is ${ws.total_marks} but questions add up to ${sum}.`,
    });
  }

  // Per-type shape
  for (const q of questions) {
    if (q.type === "mcq") {
      if (q.options.length < 3 || q.options.length > 5) {
        issues.push({ severity: "error", where: `Q${q.number}`, message: "MCQ needs 3-5 options." });
      }
      const matches = q.options.filter((o) => norm(o) === norm(q.answer)).length;
      if (matches !== 1) {
        issues.push({
          severity: "error",
          where: `Q${q.number}`,
          message: `MCQ answer must match exactly one option (matched ${matches}).`,
        });
      }
    }
    if (q.type === "true_false" && !["true", "false"].includes(norm(q.answer).split(/\W/)[0])) {
      issues.push({ severity: "warning", where: `Q${q.number}`, message: "True/False answer should start with True or False." });
    }
    if (q.type === "match" && q.options.length === 0) {
      issues.push({ severity: "error", where: `Q${q.number}`, message: "Match question has no options column." });
    }
    if (["short_answer", "long_answer", "rewrite"].includes(q.type) && q.answer_lines === 0) {
      issues.push({ severity: "warning", where: `Q${q.number}`, message: "Written answer has no answer lines." });
    }
  }

  // Skill-specific
  if (req.skill === "reading_comprehension" && !ws.passage) {
    issues.push({ severity: "error", where: "passage", message: "Comprehension worksheet has no passage." });
  }
  if (req.skill === "writing" && ws.rubric.length === 0) {
    issues.push({ severity: "warning", where: "rubric", message: "Writing worksheet has no marking rubric." });
  }

  // Spelling locale drift
  for (const { where, text } of allText(ws)) {
    for (const [uk, us] of UK_US) {
      const wrong = req.variant === "UK" ? us : uk;
      // Word plus common endings only (so "honorifics" isn't read as US "honor").
      const re = new RegExp(`\\b${wrong}(?:s|d|ed|ing|ful|able|ably|ite|ites|r|rs)?\\b`, "i");
      const m = text.match(re);
      if (m) {
        issues.push({
          severity: "warning",
          where,
          message: `"${m[0]}" looks like ${req.variant === "UK" ? "US" : "UK"} spelling.`,
        });
      }
    }
  }

  return issues;
}

function norm(s: string) {
  return s.trim().toLowerCase().replace(/^[a-d][).]\s*/, "").replace(/[.\s]+$/, "");
}
