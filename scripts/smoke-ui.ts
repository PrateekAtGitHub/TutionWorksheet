/**
 * Browser smoke test of the builder. Start the app first (npm run dev / start), then:
 *   BASE_URL=http://localhost:3000 npx tsx scripts/smoke-ui.ts
 * Screenshots go to out/smoke/.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve(__dirname, "..", "out", "smoke");

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  const step = (s: string) => console.log(`✓ ${s}`);

  await page.goto(`${BASE}/`);
  await page.screenshot({ path: path.join(OUT, "1-home.png") });
  await page.getByRole("link", { name: "Make a worksheet" }).click();
  await page.waitForURL("**/builder");
  step("home → builder");

  await page.getByRole("button", { name: "Generate worksheet" }).click();
  const frame = page.frameLocator('iframe[title="Worksheet preview"]');
  await frame.getByText("STUDENT COPY").waitFor({ timeout: 60_000 });
  const qCount = await frame.locator(".q").count();
  step(`generated worksheet, ${qCount} questions in preview`);
  await page.screenshot({ path: path.join(OUT, "2-generated.png"), fullPage: false });

  // Edit: change Q1 text, delete Q2, check preview + total marks follow.
  await page.getByRole("button", { name: "Edit questions" }).click();
  const firstPrompt = page.getByLabel("Question 1 text");
  await firstPrompt.fill('Priya said, "I am learning English."');
  await frame.getByText("Priya said").waitFor();
  step("edit shows in preview");
  const marksBefore = await frame.locator(".fields").innerText();
  await page.getByRole("button", { name: "Delete question" }).nth(1).click();
  await page.waitForFunction(
    (n) => (document.querySelector('iframe[title="Worksheet preview"]') as HTMLIFrameElement)?.contentDocument?.querySelectorAll(".q").length === n,
    qCount - 1,
  );
  const marksAfter = await frame.locator(".fields").innerText();
  step(`delete renumbers + retotals (${marksBefore.match(/\/ \d+/)?.[0]} → ${marksAfter.match(/\/ \d+/)?.[0]})`);
  await page.screenshot({ path: path.join(OUT, "3-editing.png") });

  // Answer key tab
  await page.getByRole("button", { name: "Answer key", exact: true }).click();
  await frame.getByText("TEACHER ANSWER KEY").waitFor();
  step("answer key tab");

  // PDF downloads
  for (const [btn, expect] of [["Download student PDF", "-student.pdf"], ["Download answer key", "-teacher.pdf"]] as const) {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: btn }).click()]);
    const file = path.join(OUT, dl.suggestedFilename());
    await dl.saveAs(file);
    if (!file.endsWith(expect)) throw new Error(`unexpected file name ${file}`);
    step(`downloaded ${path.basename(file)}`);
  }

  // Phone width: no horizontal scroll
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: path.join(OUT, "4-phone.png") });
  if (overflow > 1) throw new Error(`horizontal overflow on phone: ${overflow}px`);
  step("phone width, no horizontal scroll");

  await browser.close();
  if (errors.length) throw new Error(`browser errors:\n${errors.join("\n")}`);
  console.log(`\nAll good. Screenshots in ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
