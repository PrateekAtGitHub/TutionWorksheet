"use client";

import { useActionState, useState } from "react";
import { saveCentre } from "./actions";

const input =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-1 focus:ring-teal-700";

type Props = {
  centre: { name: string; footer: string; englishVariant: "UK" | "US" };
  logoUrl: string | null;
  paid: boolean;
  email: string | null;
};

export function SettingsForm({ centre, logoUrl, paid, email }: Props) {
  const [state, action, pending] = useActionState(saveCentre, {});
  const [preview, setPreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  return (
    <form action={action} className="space-y-5 rounded-lg border border-stone-200 bg-white p-5">
      {!paid && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          You&apos;re on the Free plan, so worksheets show a small watermark instead of this branding. It will appear
          as soon as you upgrade.
        </p>
      )}

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-stone-600">Centre name</span>
        <input name="name" required maxLength={120} defaultValue={centre.name} className={input} />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-stone-600">Footer line (address, phone)</span>
        <input name="footer" maxLength={200} defaultValue={centre.footer} placeholder="2nd Floor, 14 MG Road, Bengaluru · +91 98450 00000" className={input} />
      </label>

      <div>
        <span className="mb-1 block text-xs font-medium text-stone-600">Logo (PNG or JPG, up to 2 MB)</span>
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-32 items-center justify-center rounded border border-dashed border-stone-300 bg-stone-50">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed/blob URLs */}
            {preview || logoUrl ? <img src={preview ?? logoUrl!} alt="Centre logo" className="max-h-14 max-w-28 object-contain" /> : <span className="text-xs text-stone-400">No logo</span>}
          </div>
          <div className="space-y-1 text-sm">
            <input
              name="logo"
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setFileError(null);
                if (!f) return setPreview(null);
                if (f.size > 2 * 1024 * 1024) {
                  setFileError("That file is over 2 MB.");
                  e.target.value = "";
                  return setPreview(null);
                }
                setPreview(URL.createObjectURL(f));
              }}
            />
            {logoUrl && (
              <label className="flex items-center gap-2 text-stone-600">
                <input type="checkbox" name="remove_logo" /> Remove current logo
              </label>
            )}
            {fileError && <p className="text-red-700">{fileError}</p>}
          </div>
        </div>
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-stone-600">Default spelling</span>
        <select name="english_variant" defaultValue={centre.englishVariant} className={input}>
          <option value="UK">UK / Indian English (colour, organise)</option>
          <option value="US">US English (color, organize)</option>
        </select>
      </label>

      {state.error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      {state.message && <p role="status" className="rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-900">{state.message}</p>}

      <div className="flex items-center justify-between">
        <span className="text-xs text-stone-500">{email ? `Signed in as ${email}` : ""}</span>
        <button disabled={pending} className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
