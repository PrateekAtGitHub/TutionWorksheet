import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/centre";
import { createClient } from "@/lib/supabase/server";
import { BOARDS, SKILLS } from "@/lib/worksheet/schema";
import { DeleteButton } from "./DeleteButton";

export const metadata: Metadata = { title: "Library · Worksheet Studio" };

const SKILL_LABEL: Record<string, string> = {
  reading_comprehension: "Comprehension",
  grammar: "Grammar",
  vocabulary: "Vocabulary",
  writing: "Writing",
};

export default function LibraryPage({ searchParams }: PageProps<"/library">) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Worksheet library</h1>
          <p className="text-sm text-stone-500">Everything your centre has generated.</p>
        </div>
        <Link href="/builder" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">New worksheet</Link>
      </div>
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <LibraryList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LibraryList({ searchParams }: { searchParams: PageProps<"/library">["searchParams"] }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const board = typeof sp.board === "string" && (BOARDS as readonly string[]).includes(sp.board) ? sp.board : "";
  const skill = typeof sp.skill === "string" && (SKILLS as readonly string[]).includes(sp.skill) ? sp.skill : "";

  const supabase = await createClient();
  if (!(await getSession(supabase))) redirect("/login?next=/library");

  let query = supabase
    .from("worksheets")
    .select("id, title, board, grade, skill, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (q) query = query.ilike("title", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  if (board) query = query.eq("board", board);
  if (skill) query = query.eq("skill", skill);
  const { data: rows, error } = await query;

  const select = "rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm";
  return (
    <>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search titles" className={`${select} min-w-0 flex-1`} />
        <select name="board" defaultValue={board} className={select}>
          <option value="">All boards</option>
          {BOARDS.map((b) => <option key={b} value={b}>{b.replace("_", " ")}</option>)}
        </select>
        <select name="skill" defaultValue={skill} className={select}>
          <option value="">All skills</option>
          {SKILLS.map((s) => <option key={s} value={s}>{SKILL_LABEL[s]}</option>)}
        </select>
        <button className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-stone-50">Filter</button>
      </form>

      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">Could not load worksheets. Please refresh.</p>}

      {rows && rows.length === 0 && (
        <div className="rounded-lg border-2 border-dashed border-stone-300 p-10 text-center text-sm text-stone-500">
          {q || board || skill ? "No worksheets match these filters." : "No worksheets yet. Generate your first one."}
        </div>
      )}

      {rows && rows.length > 0 && (
        <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
          {rows.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link href={`/builder?id=${w.id}`} className="block truncate font-medium hover:underline">{w.title}</Link>
                <p className="text-xs text-stone-500">
                  {w.board.replace("_", " ")} · {/^\d+$/.test(w.grade) ? `Class ${w.grade}` : w.grade} · {SKILL_LABEL[w.skill] ?? w.skill} ·{" "}
                  {new Date(w.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              </div>
              <Link href={`/builder?id=${w.id}`} className="rounded-md border border-stone-300 px-3 py-1 text-sm hover:bg-stone-50">Open</Link>
              <DeleteButton id={w.id} title={w.title} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
