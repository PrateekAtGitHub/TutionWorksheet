/**
 * End-to-end browser test as a signed-in tutor, against the real Supabase +
 * AI provider. Start the app first (npm run dev), then:
 *   npm run e2e
 * Creates a confirmed throwaway account with the secret key, drives the UI,
 * and deletes everything at the end. Screenshots: out/e2e/.
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve(__dirname, "..", "out", "e2e");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const secret = process.env.SUPABASE_SECRET_KEY!;

// 120x40 grey PNG (a stand-in centre logo)
const LOGO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAHgAAAAoCAAAAAAQD8+DAAAAOElEQVR42u3OMQ0AAAgDsM2/aJCBBxJaBa2RDKhfwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDABwV2gDsBnmhqHAAAAABJRU5ErkJggg==",
  "base64",
);

const step = (s: string) => console.log(`✓ ${s}`);

async function main() {
  if (!url || !secret) throw new Error("Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
  await mkdir(OUT, { recursive: true });
  const logoFile = path.join(OUT, "logo.png");
  await writeFile(logoFile, LOGO);

  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const run = randomUUID().slice(0, 8);
  const email = `e2e-${run}@example.com`;
  const password = `E2e-${randomUUID()}`;
  const centreName = `E2E Academy ${run}`;
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { centre_name: centreName },
  });
  if (error || !created.user) throw new Error(`createUser: ${error?.message}`);
  const userId = created.user.id;
  const { data: mem } = await admin.from("memberships").select("org_id").eq("user_id", userId).single();
  const orgId = mem!.org_id as string;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  try {
    // --- log in (redirect back to the page we wanted)
    await page.goto(`${BASE}/library`);
    await page.waitForURL("**/login?next=%2Flibrary");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await page.waitForURL("**/library");
    await page.getByText(centreName).waitFor();
    step("log in returns to the requested page; header shows centre name");
    await page.getByText("No worksheets yet").waitFor();
    step("empty library for a new centre");

    // --- wrong password is rejected
    const p2 = await browser.newPage();
    await p2.goto(`${BASE}/login`);
    await p2.getByLabel("Email").fill(email);
    await p2.getByLabel("Password").fill("wrong-password");
    await p2.getByRole("button", { name: "Log in", exact: true }).click();
    await p2.getByText("Wrong email or password.").waitFor();
    await p2.close();
    step("wrong password shows an error");

    // --- settings: footer + logo
    await page.goto(`${BASE}/settings`);
    await page.getByLabel("Footer line (address, phone)").fill("E2E Road, Bengaluru · +91 90000 00000");
    await page.locator('input[name="logo"]').setInputFiles(logoFile);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("Saved.").waitFor();
    const { data: org } = await admin.from("organizations").select("footer, logo_path, plan").eq("id", orgId).single();
    if (!org?.logo_path?.startsWith(`${orgId}/`) || !org.footer.startsWith("E2E Road")) throw new Error(`settings not saved: ${JSON.stringify(org)}`);
    step("settings saved: footer + logo stored in the centre's folder");
    await page.screenshot({ path: path.join(OUT, "1-settings.png") });

    // --- generate (real AI; can be slow on a free-tier key)
    await page.goto(`${BASE}/builder`);
    await page.getByLabel("Topic").fill("Subject-verb agreement");
    await page.getByRole("button", { name: "Generate worksheet" }).click();
    const frame = page.frameLocator('iframe[title="Worksheet preview"]');
    await frame.getByText("STUDENT COPY").waitFor({ timeout: 300_000 });
    await page.getByRole("status").filter({ hasText: "Saved to library" }).waitFor();
    await page.waitForURL(/\/builder\?id=[0-9a-f-]{36}$/);
    const id = new URL(page.url()).searchParams.get("id")!;
    step(`generated with the AI and saved (id ${id.slice(0, 8)}…)`);
    await frame.getByText("Free plan").first().waitFor();
    step("free plan: preview shows the watermark, not the centre branding");
    await page.screenshot({ path: path.join(OUT, "2-generated.png") });

    // --- edit + autosave
    await page.getByRole("button", { name: "Edit questions" }).click();
    const marker = `E2E edit ${run}`;
    await page.getByLabel("Question 1 text").fill(marker);
    await page.getByRole("status").filter({ hasText: /Unsaved changes|Saving/ }).waitFor();
    await page.getByRole("status").filter({ hasText: "Saved to library" }).waitFor({ timeout: 15_000 });
    const { data: row } = await admin.from("worksheets").select("content").eq("id", id).single();
    if (!JSON.stringify(row?.content).includes(marker)) throw new Error("edit not saved to database");
    step("edit autosaved to the database");

    // --- library → reopen shows the edit
    await page.goto(`${BASE}/library`);
    const title = (await admin.from("worksheets").select("title").eq("id", id).single()).data!.title as string;
    await page.getByRole("link", { name: title }).first().click();
    await page.waitForURL(`**/builder?id=${id}`);
    await page.frameLocator('iframe[title="Worksheet preview"]').getByText(marker).waitFor();
    step("library lists it; reopening restores the edited version");

    // --- PDFs: free (watermark), then paid (branding) after a server-side upgrade
    const dl = async (name: string) => {
      const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).click()]);
      const f = path.join(OUT, `${d.suggestedFilename().replace(/\.pdf$/, "")}-${Date.now()}.pdf`);
      await d.saveAs(f);
      return f;
    };
    const freePdf = await dl("Download student PDF");
    step(`free-plan PDF downloaded (${path.basename(freePdf)})`);
    await admin.from("organizations").update({ plan: "starter" }).eq("id", orgId);
    await page.reload();
    await page.frameLocator('iframe[title="Worksheet preview"]').getByText(centreName).first().waitFor();
    const paidPdf = await dl("Download answer key");
    step(`after upgrade: preview + PDF use centre branding (${path.basename(paidPdf)})`);
    await page.screenshot({ path: path.join(OUT, "3-paid.png") });

    // --- delete from library
    await page.goto(`${BASE}/library`);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete" }).first().click();
    await page.getByText("No worksheets yet").waitFor();
    step("delete removes it from the library");

    // --- log out
    await page.getByRole("button", { name: "Log out" }).click();
    await page.waitForURL("**/login");
    await page.goto(`${BASE}/builder`);
    await page.waitForURL("**/login?next=%2Fbuilder");
    step("log out ends the session");

    if (errors.length) throw new Error(`browser errors:\n${errors.join("\n")}`);
    console.log(`\nAll good. Screenshots + PDFs in ${OUT}`);
  } finally {
    await browser.close();
    const { data: files } = await admin.storage.from("logos").list(orgId);
    if (files?.length) await admin.storage.from("logos").remove(files.map((f) => `${orgId}/${f.name}`));
    await admin.from("organizations").delete().eq("id", orgId);
    await admin.auth.admin.deleteUser(userId);
    console.log("cleaned up test account, centre and logo");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
