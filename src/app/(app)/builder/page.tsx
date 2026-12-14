import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Builder from "@/components/builder/Builder";
import { getBranding, getSession } from "@/lib/centre";
import { createClient } from "@/lib/supabase/server";
import { WorksheetRequestSchema, WorksheetSchema } from "@/lib/worksheet/schema";

export const metadata: Metadata = { title: "Worksheet builder · Worksheet Studio" };

export default function BuilderPage({ searchParams }: PageProps<"/builder">) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-stone-500">Loading…</p>}>
      <BuilderLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function BuilderLoader({ searchParams }: { searchParams: PageProps<"/builder">["searchParams"] }) {
  const { id } = await searchParams;
  const supabase = await createClient();
  const session = await getSession(supabase);
  if (!session) redirect("/login?next=/builder");

  const brand = await getBranding(supabase, session.centre, "signed-url");

  let initial = null;
  if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) {
    const { data } = await supabase.from("worksheets").select("id, request, content").eq("id", id).maybeSingle();
    const ws = WorksheetSchema.safeParse(data?.content);
    const req = WorksheetRequestSchema.safeParse(data?.request);
    if (data && ws.success && req.success) initial = { id: data.id as string, worksheet: ws.data, request: req.data };
  }

  return <Builder key={initial?.id ?? "new"} brand={brand} defaultVariant={session.centre.englishVariant} initial={initial} />;
}
