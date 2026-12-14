/**
 * Security check for the Supabase setup (run after both SQL migrations):
 *   npm run verify:supabase
 *
 * Creates two throwaway centres (A and B), signs in as each with the normal
 * publishable key (exactly like the app), tries to read/modify the other
 * centre's data, then deletes everything it created.
 *
 * Needs SUPABASE_SECRET_KEY in .env.local ONLY to create/delete the two test
 * users. The app itself never uses that key.
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
const secret = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? `  — ${detail}` : ""}`);
}

const PNG_1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function main() {
  if (!url || !publishable) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local");
  if (!secret) throw new Error("Set SUPABASE_SECRET_KEY in .env.local (Project Settings → API Keys → Secret key). Used only by this test.");

  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const run = randomUUID().slice(0, 8);
  const password = `T3st-${randomUUID()}`;
  const made: Array<{ id: string }> = [];

  async function makeCentre(label: string) {
    const email = `verify-${run}-${label}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { centre_name: `Verify ${label} ${run}` },
    });
    if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
    made.push({ id: data.user.id });
    const client = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: e2 } = await client.auth.signInWithPassword({ email, password });
    if (e2) throw new Error(`sign in ${label}: ${e2.message}`);
    const { data: m, error: e3 } = await client.from("memberships").select("org_id, role").single();
    if (e3 || !m) throw new Error(`load membership ${label}: ${e3?.message}`);
    return { client, userId: data.user.id, orgId: m.org_id as string, role: m.role as string };
  }

  let orgIds: string[] = [];
  try {
    const A = await makeCentre("a");
    const B = await makeCentre("b");
    orgIds = [A.orgId, B.orgId];

    // --- sign-up trigger
    const { data: aOrg } = await A.client.from("organizations").select("name, plan").eq("id", A.orgId).single();
    check("sign-up creates a centre named from the form", aOrg?.name === `Verify a ${run}`, JSON.stringify(aOrg));
    check("new centre starts on the free plan", aOrg?.plan === "free");
    check("sign-up makes the user the owner", A.role === "owner");
    check("each user gets their own centre", A.orgId !== B.orgId);

    // --- worksheets
    const ws = { title: "Verify sheet", board: "CBSE", grade: "8", skill: "grammar", request: {}, content: {} };
    const ins = await A.client.from("worksheets").insert({ ...ws, org_id: A.orgId, created_by: A.userId }).select("id").single();
    check("A can save a worksheet", !ins.error && !!ins.data, ins.error?.message);
    const sheetId = ins.data?.id as string;

    const aRead = await A.client.from("worksheets").select("id").eq("id", sheetId);
    check("A can read own worksheet", aRead.data?.length === 1, aRead.error?.message);
    const bRead = await B.client.from("worksheets").select("id").eq("id", sheetId);
    check("B cannot read A's worksheet", !bRead.error && bRead.data?.length === 0, bRead.error?.message);
    const bAll = await B.client.from("worksheets").select("id");
    check("B's library doesn't list A's worksheets", !bAll.data?.some((r) => r.id === sheetId));
    const bUpd = await B.client.from("worksheets").update({ title: "hacked" }).eq("id", sheetId).select("id");
    check("B cannot edit A's worksheet", !bUpd.data?.length);
    const bDel = await B.client.from("worksheets").delete().eq("id", sheetId).select("id");
    check("B cannot delete A's worksheet", !bDel.data?.length);
    const still = await A.client.from("worksheets").select("title").eq("id", sheetId).single();
    check("A's worksheet is untouched", still.data?.title === "Verify sheet");
    const bInsA = await B.client.from("worksheets").insert({ ...ws, org_id: A.orgId, created_by: B.userId });
    check("B cannot add worksheets to A's centre", !!bInsA.error);
    const bSpoof = await B.client.from("worksheets").insert({ ...ws, org_id: B.orgId, created_by: A.userId });
    check("B cannot save a worksheet as if A made it", !!bSpoof.error);

    // --- centres
    const bOrg = await B.client.from("organizations").select("id").eq("id", A.orgId);
    check("B cannot see A's centre", !bOrg.data?.length);
    const bOrgUpd = await B.client.from("organizations").update({ name: "hacked" }).eq("id", A.orgId).select("id");
    check("B cannot rename A's centre", !bOrgUpd.data?.length);
    const aName = await A.client.from("organizations").update({ name: `Verify a ${run} renamed` }).eq("id", A.orgId).select("id");
    check("A can rename own centre", aName.data?.length === 1, aName.error?.message);
    const aPlan = await A.client.from("organizations").update({ plan: "growth" }).eq("id", A.orgId).select("id");
    const planNow = await admin.from("organizations").select("plan").eq("id", A.orgId).single();
    check("A cannot upgrade own plan (watermark bypass)", !!aPlan.error && planNow.data?.plan === "free", aPlan.error?.message ?? "update succeeded");
    const aOrgIns = await A.client.from("organizations").insert({ name: "extra" });
    check("users cannot create extra centres directly", !!aOrgIns.error);
    const aMem = await A.client.from("memberships").insert({ org_id: B.orgId, user_id: A.userId });
    check("A cannot join B's centre", !!aMem.error);

    // --- logos
    const own = await A.client.storage.from("logos").upload(`${A.orgId}/logo-test.png`, PNG_1x1, { contentType: "image/png" });
    check("A can upload a logo to own folder", !own.error, own.error?.message);
    const cross = await B.client.storage.from("logos").upload(`${A.orgId}/evil.png`, PNG_1x1, { contentType: "image/png" });
    check("B cannot upload into A's logo folder", !!cross.error);
    const peek = await B.client.storage.from("logos").download(`${A.orgId}/logo-test.png`);
    check("B cannot download A's logo", !!peek.error);
    const wrongType = await A.client.storage.from("logos").upload(`${A.orgId}/x.svg`, Buffer.from("<svg/>"), { contentType: "image/svg+xml" });
    check("logo bucket rejects non-PNG/JPG files", !!wrongType.error);

    // --- anonymous
    const anon = createClient(url, publishable, { auth: { persistSession: false } });
    const anonRead = await anon.from("worksheets").select("id");
    check("signed-out visitors cannot read worksheets", !!anonRead.error || anonRead.data?.length === 0);
  } finally {
    // Clean up everything this run created.
    if (orgIds.length) {
      const files = orgIds.map((o) => [`${o}/logo-test.png`, `${o}/evil.png`, `${o}/x.svg`]).flat();
      await admin.storage.from("logos").remove(files);
      const { error } = await admin.from("organizations").delete().in("id", orgIds);
      if (error) console.error(`\nWARNING: could not delete test centres (${error.message}). Run supabase/migrations/0003_service_role_grants.sql.`);
    }
    for (const u of made) {
      const { error } = await admin.auth.admin.deleteUser(u.id);
      if (error) console.error(`WARNING: could not delete test user ${u.id}: ${error.message}`);
    }
    console.log(`\ncleaned up ${made.length} test users and ${orgIds.length} centres`);
  }

  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll security checks passed.");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

