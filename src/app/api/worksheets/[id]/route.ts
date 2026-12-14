import { z } from "zod";
import { getSession } from "@/lib/centre";
import { createClient } from "@/lib/supabase/server";
import { WorksheetSchema } from "@/lib/worksheet/schema";

// Row Level Security limits both operations to worksheets in the user's own
// centre; another centre's id simply matches no rows (404).

const Id = z.uuid();

export async function PATCH(request: Request, ctx: RouteContext<"/api/worksheets/[id]">) {
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return Response.json({ error: "Not found." }, { status: 404 });
  const supabase = await createClient();
  if (!(await getSession(supabase))) return Response.json({ error: "Please log in again." }, { status: 401 });

  const body = z.object({ worksheet: WorksheetSchema }).safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid worksheet.", details: body.error.issues }, { status: 400 });

  const ws = body.data.worksheet;
  const { data, error } = await supabase
    .from("worksheets")
    .update({ title: ws.title, content: ws })
    .eq("id", id)
    .select("id");
  if (error) return Response.json({ error: "Could not save." }, { status: 500 });
  if (!data?.length) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ ok: true });
}

export async function DELETE(_: Request, ctx: RouteContext<"/api/worksheets/[id]">) {
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return Response.json({ error: "Not found." }, { status: 404 });
  const supabase = await createClient();
  if (!(await getSession(supabase))) return Response.json({ error: "Please log in again." }, { status: 401 });

  const { data, error } = await supabase.from("worksheets").delete().eq("id", id).select("id");
  if (error) return Response.json({ error: "Could not delete." }, { status: 500 });
  if (!data?.length) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ ok: true });
}
