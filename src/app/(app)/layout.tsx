import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/centre";
import { createClient } from "@/lib/supabase/server";

const PLAN_LABEL = { free: "Free plan", starter: "Starter", growth: "Growth" } as const;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-1 border-b border-stone-200 bg-white px-4 sm:gap-4">
        <Link href="/builder" className="mr-2 text-sm font-semibold text-teal-800">Worksheet Studio</Link>
        <nav className="flex gap-1 text-sm">
          <Link href="/builder" className="rounded px-2 py-1 hover:bg-stone-100">New</Link>
          <Link href="/library" className="rounded px-2 py-1 hover:bg-stone-100">Library</Link>
          <Link href="/settings" className="rounded px-2 py-1 hover:bg-stone-100">Settings</Link>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <Suspense>
            <CentreBadge />
          </Suspense>
          <form action="/auth/signout" method="post">
            <button className="rounded px-2 py-1 text-sm text-stone-600 hover:bg-stone-100">Log out</button>
          </form>
        </div>
      </header>
      <div className="flex-1">{children}</div>
    </div>
  );
}

async function CentreBadge() {
  const session = await getSession(await createClient());
  if (!session) return null;
  return (
    <span className="hidden items-center gap-2 text-sm sm:flex">
      <span className="max-w-[16rem] truncate font-medium">{session.centre.name}</span>
      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-600">{PLAN_LABEL[session.centre.plan]}</span>
    </span>
  );
}
