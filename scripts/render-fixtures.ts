/**
 * Phase 0: render the hand-written fixtures to PDF (no API key needed).
 *   npx tsx scripts/render-fixtures.ts
 * Output: out/fixtures/<name>.{student,teacher}.{paid,free}.pdf (+ .html)
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { checkWorksheet } from "../src/lib/worksheet/checks";
import { closePdfBrowser, htmlToPdf } from "../src/lib/worksheet/pdf";
import { renderWorksheetHtml, type Copy } from "../src/lib/worksheet/render";
import { WorksheetRequestSchema, WorksheetSchema, type Branding } from "../src/lib/worksheet/schema";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "out", "fixtures");

// Placeholder centre logo (grayscale SVG) for the paid-plan samples.
const SAMPLE_LOGO =
  "data:image/svg+xml;base64," +
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><circle cx="60" cy="60" r="56" fill="#222"/><text x="60" y="76" font-family="Georgia" font-size="48" fill="#fff" text-anchor="middle">BA</text></svg>`,
  ).toString("base64");

const PAID: Branding = {
  centreName: "Bright Academy English Classes",
  logoDataUrl: SAMPLE_LOGO,
  footer: "Bright Academy · 2nd Floor, 14 MG Road, Bengaluru · +91 98450 00000",
  paid: true,
};
const FREE: Branding = { centreName: "", logoDataUrl: null, footer: "", paid: false };

async function main() {
  await mkdir(OUT, { recursive: true });
  const files = (await readdir(path.join(ROOT, "fixtures"))).filter((f) => f.endsWith(".json"));

  for (const file of files) {
    const raw = JSON.parse(await readFile(path.join(ROOT, "fixtures", file), "utf8"));
    const req = WorksheetRequestSchema.parse(raw.request);
    const ws = WorksheetSchema.parse(raw.worksheet);
    const name = file.replace(/\.json$/, "");

    const issues = checkWorksheet(ws, req);
    console.log(`\n${name}: ${issues.length ? "" : "checks passed"}`);
    for (const i of issues) console.log(`  [${i.severity}] ${i.where}: ${i.message}`);

    for (const [plan, brand] of [["paid", PAID], ["free", FREE]] as const) {
      for (const copy of ["student", "teacher"] as Copy[]) {
        const html = renderWorksheetHtml(ws, req, brand, copy);
        const base = path.join(OUT, `${name}.${copy}.${plan}`);
        await writeFile(`${base}.html`, html);
        await writeFile(`${base}.pdf`, await htmlToPdf(html, brand));
        console.log(`  wrote ${path.relative(ROOT, base)}.pdf`);
      }
    }
  }
  await closePdfBrowser();
}

main().catch(async (e) => {
  console.error(e);
  await closePdfBrowser();
  process.exit(1);
});
