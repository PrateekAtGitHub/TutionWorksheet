import "server-only";
import type { Branding } from "@/lib/worksheet/schema";
import type { Supabase } from "@/lib/supabase/server";

export type Plan = "free" | "starter" | "growth";

export type Centre = {
  id: string;
  name: string;
  footer: string;
  logoPath: string | null;
  englishVariant: "UK" | "US";
  plan: Plan;
  role: "owner" | "tutor";
};

export type Session = { userId: string; email: string | null; centre: Centre };

type MembershipRow = {
  role: Centre["role"];
  organizations: {
    id: string;
    name: string;
    footer: string;
    logo_path: string | null;
    english_variant: Centre["englishVariant"];
    plan: Plan;
  } | null;
};

/** The signed-in user and their centre, or null if signed out. RLS scopes everything to this user. */
export async function getSession(supabase: Supabase): Promise<Session | null> {
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: row, error } = await supabase
    .from("memberships")
    .select("role, organizations(id, name, footer, logo_path, english_variant, plan)")
    .eq("user_id", claims.sub)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<MembershipRow>();

  if (error) throw new Error(`Could not load centre: ${error.message}`);
  const org = row?.organizations;
  if (!org) throw new Error("Your account has no centre. Please contact support.");

  return {
    userId: claims.sub,
    email: claims.email ?? null,
    centre: {
      id: org.id,
      name: org.name,
      footer: org.footer,
      logoPath: org.logo_path,
      englishVariant: org.english_variant,
      plan: org.plan,
      role: row.role,
    },
  };
}

export const isPaid = (plan: Plan) => plan !== "free";

/**
 * Branding for rendering. `logo` decides how the logo is embedded:
 *  - "signed-url": short-lived URL, light for the on-screen preview
 *  - "data-url": inlined bytes, so PDF rendering needs no network
 */
export async function getBranding(supabase: Supabase, centre: Centre, logo: "signed-url" | "data-url"): Promise<Branding> {
  return {
    centreName: centre.name,
    footer: centre.footer,
    paid: isPaid(centre.plan),
    logoDataUrl: centre.logoPath ? await logoSrc(supabase, centre.logoPath, logo) : null,
  };
}

async function logoSrc(supabase: Supabase, path: string, mode: "signed-url" | "data-url"): Promise<string | null> {
  const bucket = supabase.storage.from("logos");
  if (mode === "signed-url") {
    const { data } = await bucket.createSignedUrl(path, 60 * 60);
    return data?.signedUrl ?? null;
  }
  const { data } = await bucket.download(path);
  if (!data) return null;
  const type = data.type === "image/jpeg" ? "image/jpeg" : "image/png";
  return `data:${type};base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
}
