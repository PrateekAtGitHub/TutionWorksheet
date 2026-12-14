import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getBranding, getSession, isPaid } from "@/lib/centre";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "./SettingsForm";

export const metadata: Metadata = { title: "Centre settings · Worksheet Studio" };

export default function SettingsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-xl font-semibold">Centre profile</h1>
      <p className="mb-6 text-sm text-stone-500">This is what prints on every worksheet header and footer.</p>
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <SettingsLoader />
      </Suspense>
    </main>
  );
}

async function SettingsLoader() {
  const supabase = await createClient();
  const session = await getSession(supabase);
  if (!session) redirect("/login?next=/settings");
  const { centre } = session;
  const brand = await getBranding(supabase, centre, "signed-url");

  return (
    <SettingsForm
      centre={{ name: centre.name, footer: centre.footer, englishVariant: centre.englishVariant }}
      logoUrl={brand.logoDataUrl}
      paid={isPaid(centre.plan)}
      email={session.email}
    />
  );
}
