/**
 * Phase 0 quality/cost spike. Needs ANTHROPIC_API_KEY.
 *   npm run spike                                  # default provider + model, all 10 sheets
 *   npm run spike -- gemini 2                      # first 2 sheets only (cheap smoke test)
 *   npm run spike -- gemini:<model-a>,gemini:<model-b>   # compare two Gemini models
 *   npm run spike -- anthropic:haiku,anthropic:sonnet    # compare Claude models
 * A spec is "<provider>" or "<provider>:<model>".
 *
 * Output (out/spike/):
 *   review/sheet-XX-<code>.student.pdf / .teacher.pdf  blind copies for the teacher
 *   review/scoresheet.csv                              teacher fills in scores
 *   key.json                                           which code is which model (don't share)
 *   results.csv                                        tokens, cost, latency, check issues
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { checkWorksheet } from "../src/lib/worksheet/checks";
import { activeProvider, GenerationError, generateWorksheet, type Provider } from "../src/lib/worksheet/generate";
import { closePdfBrowser, htmlToPdf } from "../src/lib/worksheet/pdf";
import { renderWorksheetHtml } from "../src/lib/worksheet/render";
import type { Branding, WorksheetRequest } from "../src/lib/worksheet/schema";

const SHEETS: WorksheetRequest[] = [
  { board: "CBSE", grade: "4", skill: "grammar", topic: "Nouns and pronouns", difficulty: "foundational", question_count: 10, variant: "UK", source_text: null },
  { board: "CBSE", grade: "6", skill: "reading_comprehension", topic: "A visit to a hill station", difficulty: "standard", question_count: 8, variant: "UK", source_text: null },
  { board: "CBSE", grade: "8", skill: "grammar", topic: "Editing and omission", difficulty: "standard", question_count: 10, variant: "UK", source_text: null },
  { board: "CBSE", grade: "9", skill: "writing", topic: "Descriptive paragraph and diary entry", difficulty: "standard", question_count: 5, variant: "UK", source_text: null },
  { board: "CBSE", grade: "10", skill: "grammar", topic: "Reported speech", difficulty: "stretch", question_count: 12, variant: "UK", source_text: null },
  { board: "ICSE", grade: "5", skill: "vocabulary", topic: "Synonyms, antonyms and homophones", difficulty: "foundational", question_count: 12, variant: "UK", source_text: null },
  { board: "ICSE", grade: "7", skill: "reading_comprehension", topic: "A young inventor", difficulty: "standard", question_count: 8, variant: "UK", source_text: null },
  { board: "ICSE", grade: "8", skill: "grammar", topic: "Transformation of sentences", difficulty: "standard", question_count: 10, variant: "UK", source_text: null },
  { board: "ICSE", grade: "9", skill: "vocabulary", topic: "Phrasal verbs and idioms in context", difficulty: "stretch", question_count: 10, variant: "UK", source_text: null },
  { board: "ICSE", grade: "10", skill: "writing", topic: "Formal letter of complaint", difficulty: "standard", question_count: 5, variant: "UK", source_text: null },
];

const BRAND: Branding = {
  centreName: "Sample Tuition Centre",
  logoDataUrl: null,
  footer: "Sample Tuition Centre · Bengaluru",
  paid: true,
};

const OUT = path.resolve(__dirname, "..", "out", "spike");
const csv = (cells: Array<string | number>) => cells.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",");

async function main() {
  const fallback = activeProvider();
  const models = (process.argv[2] ?? fallback ?? "").split(",").filter(Boolean);
  if (!models.length) {
    console.error("No AI key found. Add GEMINI_API_KEY (or ANTHROPIC_API_KEY) to .env.local, then re-run.");
    process.exit(1);
  }
  const parse = (spec: string) => {
    const [provider, model] = spec.split(":") as [Provider, string | undefined];
    if (provider !== "gemini" && provider !== "anthropic") throw new Error(`Unknown provider in "${spec}". Use gemini or anthropic.`);
    return { provider, model };
  };
  for (const m of models) parse(m);
  const sheets = SHEETS.slice(0, Number(process.argv[3] ?? SHEETS.length));

  // Blind codes: shuffle letters so the teacher can't tell models apart.
  const letters = ["A", "B", "C"].slice(0, models.length).sort(() => Math.random() - 0.5);
  const codeFor = Object.fromEntries(models.map((m, i) => [m, letters[i]]));

  await mkdir(path.join(OUT, "review"), { recursive: true });
  await writeFile(path.join(OUT, "key.json"), JSON.stringify(Object.fromEntries(models.map((m) => [codeFor[m], m])), null, 2));

  const results = [csv(["sheet", "model", "board", "grade", "skill", "ok", "ms", "input_tokens", "output_tokens", "cost_inr", "check_errors", "check_warnings", "notes"])];
  const score = [csv(["file", "correct_answers_1to5", "grade_fit_1to5", "board_format_1to5", "print_ready_1to5", "usable_without_edits_yes_no", "comments"])];

  for (const [i, req] of sheets.entries()) {
    const n = String(i + 1).padStart(2, "0");
    // Run models for one sheet in parallel.
    await Promise.all(
      models.map(async (m) => {
        const label = `sheet ${n} / ${m}`;
        try {
          const r = await generateWorksheet(req, parse(m));
          const issues = checkWorksheet(r.worksheet, req);
          const errs = issues.filter((x) => x.severity === "error");
          const warns = issues.filter((x) => x.severity === "warning");
          const base = path.join(OUT, "review", `sheet-${n}-${codeFor[m]}`);
          await writeFile(path.join(OUT, `sheet-${n}-${m.replace(/[^a-z0-9.-]+/gi, "_")}.json`), JSON.stringify({ request: req, worksheet: r.worksheet }, null, 2));
          for (const copy of ["student", "teacher"] as const) {
            await writeFile(`${base}.${copy}.pdf`, await htmlToPdf(renderWorksheetHtml(r.worksheet, req, BRAND, copy), BRAND));
          }
          results.push(csv([n, m, req.board, req.grade, req.skill, "yes", r.ms, r.inputTokens, r.outputTokens, r.costInr === null ? "" : r.costInr.toFixed(3), errs.length, warns.length, issues.map((x) => `${x.where}: ${x.message}`).join(" | ")]));
          score.push(csv([path.basename(base), "", "", "", "", "", ""]));
          const rs = r.costInr === null ? `${r.inputTokens}+${r.outputTokens} tokens` : `₹${r.costInr.toFixed(2)}`;
          console.log(`${label}: ${(r.ms / 1000).toFixed(1)}s, ${rs}, ${errs.length} errors, ${warns.length} warnings`);
        } catch (e) {
          const msg = e instanceof GenerationError ? e.message : String(e);
          results.push(csv([n, m, req.board, req.grade, req.skill, "no", "", "", "", "", "", "", msg]));
          console.log(`${label}: FAILED — ${msg}`);
        }
      }),
    );
  }

  await writeFile(path.join(OUT, "results.csv"), results.join("\n") + "\n");
  await writeFile(path.join(OUT, "review", "scoresheet.csv"), score.sort().join("\n") + "\n");
  await closePdfBrowser();
  console.log(`\nDone. Blind PDFs + scoresheet: ${path.join(OUT, "review")}\nCost/latency: ${path.join(OUT, "results.csv")}`);
}

main().catch(async (e) => {
  console.error(e);
  await closePdfBrowser();
  process.exit(1);
});
