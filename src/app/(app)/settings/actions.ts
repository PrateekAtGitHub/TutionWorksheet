"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/centre";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { error?: string; message?: string };

const MAX_LOGO = 2 * 1024 * 1024;
const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };

export async function saveCentre(_: SettingsState, fd: FormData): Promise<SettingsState> {
  const supabase = await createClient();
  const session = await getSession(supabase);
  if (!session) return { error: "Please log in again." };
  const { centre } = session;

  const name = String(fd.get("name") ?? "").trim();
  const footer = String(fd.get("footer") ?? "").trim();
  const variant = fd.get("english_variant") === "US" ? "US" : "UK";
  if (!name || name.length > 120) return { error: "Centre name must be 1–120 characters." };
  if (footer.length > 200) return { error: "Footer must be 200 characters or fewer." };

  let logoPath = centre.logoPath;
  const oldLogo = centre.logoPath;
  const logo = fd.get("logo");
  const removeLogo = fd.get("remove_logo") === "on";

  if (logo instanceof File && logo.size > 0) {
    const ext = LOGO_TYPES[logo.type];
    if (!ext) return { error: "Logo must be a PNG or JPG image." };
    if (logo.size > MAX_LOGO) return { error: "Logo must be 2 MB or smaller." };
    // New file name each time so cached copies of the old logo aren't reused.
    logoPath = `${centre.id}/logo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("logos").upload(logoPath, logo, { contentType: logo.type });
    if (error) {
      console.error("logo upload failed:", error.message);
      return { error: "Could not upload the logo. Please try again." };
    }
  } else if (removeLogo) {
    logoPath = null;
  }

  const { error } = await supabase
    .from("organizations")
    .update({ name, footer, english_variant: variant, logo_path: logoPath })
    .eq("id", centre.id);
  if (error) {
    console.error("saving centre failed:", error.message);
    return { error: "Could not save your changes. Please try again." };
  }

  if (oldLogo && oldLogo !== logoPath) {
    await supabase.storage.from("logos").remove([oldLogo]);
  }
  revalidatePath("/", "layout");
  return { message: "Saved." };
}
