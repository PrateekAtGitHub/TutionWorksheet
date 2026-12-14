"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        if (!confirm(`Delete "${title}"? This can't be undone.`)) return;
        setBusy(true);
        const res = await fetch(`/api/worksheets/${id}`, { method: "DELETE" }).catch(() => null);
        setBusy(false);
        if (!res?.ok) return alert("Could not delete. Please try again.");
        router.refresh();
      }}
      className="rounded-md border border-stone-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
    >
      {busy ? "Deleting…" : "Delete"}
    </button>
  );
}
