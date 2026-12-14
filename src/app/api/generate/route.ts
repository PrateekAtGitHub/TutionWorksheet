import { getSession } from "@/lib/centre";
import { createClient, type Supabase } from "@/lib/supabase/server";
import { checkWorksheet } from "@/lib/worksheet/checks";
import { demoWorksheet } from "@/lib/worksheet/demo";
import { activeProvider, GenerationError, generateWorksheet } from "@/lib/worksheet/generate";
import { WorksheetRequestSchema, type Worksheet, type WorksheetRequest } from "@/lib/worksheet/schema";

export async function POST(request: Request) {
  const supabase = await createClient();
  const session = await getSession(supabase);
  if (!session) return Response.json({ error: "Please log in again." }, { status: 401 });

  const parsed = WorksheetRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Please check the worksheet settings.", details: parsed.error.issues }, { status: 400 });
  }
  let req = parsed.data;

  // TODO(Phase 3): check + reserve quota here; release it if generation fails.

  let worksheet: Worksheet;
  let meta: Record<string, unknown> | undefined;
  const demo = !activeProvider();

  if (demo) {
    // No AI key configured: serve a sample so the rest of the app can be demoed.
    worksheet = demoWorksheet(req);
    req = { ...req, question_count: worksheet.sections.flatMap((s) => s.questions).length };
  } else {
    try {
      const r = await generateWorksheet(req);
      worksheet = r.worksheet;
      meta = { provider: r.provider, model: r.model, ms: r.ms, costInr: r.costInr };
    } catch (e) {
      if (e instanceof GenerationError) {
        return Response.json({ error: e.message, retryable: e.retryable }, { status: e.retryable ? 503 : 422 });
      }
      console.error("generate failed", e);
      return Response.json({ error: "Something went wrong. Please try again.", retryable: true }, { status: 500 });
    }
  }

  const id = await saveWorksheet(supabase, session.centre.id, session.userId, req, worksheet);
  return Response.json({ id, worksheet, issues: checkWorksheet(worksheet, req), demo, meta });
}

async function saveWorksheet(
  supabase: Supabase,
  orgId: string,
  userId: string,
  req: WorksheetRequest,
  ws: Worksheet,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("worksheets")
    .insert({
      org_id: orgId,
      created_by: userId,
      title: ws.title,
      board: req.board,
      grade: req.grade,
      skill: req.skill,
      request: req,
      content: ws,
    })
    .select("id")
    .single();
  if (error) {
    // Don't lose the tutor's worksheet if saving fails; they can still download it.
    console.error("saving worksheet failed:", error.message);
    return null;
  }
  return data.id as string;
}
