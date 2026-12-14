import { z } from "zod";
import { getBranding, getSession } from "@/lib/centre";
import { createClient } from "@/lib/supabase/server";
import { htmlToPdf } from "@/lib/worksheet/pdf";
import { renderWorksheetHtml } from "@/lib/worksheet/render";
import { WorksheetRequestSchema, WorksheetSchema } from "@/lib/worksheet/schema";

// Branding and plan come from the signed-in centre, never from the request,
// so a Free account can't remove the watermark.
const BodySchema = z.object({
  worksheet: WorksheetSchema,
  request: WorksheetRequestSchema,
  copy: z.enum(["student", "teacher"]),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const session = await getSession(supabase);
  if (!session) return Response.json({ error: "Please log in again." }, { status: 401 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "This worksheet has a problem (e.g. an empty section). Fix it and try again.", details: parsed.error.issues }, { status: 400 });
  }
  const { worksheet, request: req, copy } = parsed.data;
  const brand = await getBranding(supabase, session.centre, "data-url");
  const pdf = await htmlToPdf(renderWorksheetHtml(worksheet, req, brand, copy), brand);

  const slug = worksheet.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "worksheet";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${slug}-${copy}.pdf"`,
    },
  });
}
