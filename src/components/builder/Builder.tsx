"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { checkWorksheet, type CheckIssue } from "@/lib/worksheet/checks";
import { deleteQuestion, moveQuestion, normalise, updateQuestion, updateSection } from "@/lib/worksheet/edit";
import { renderWorksheetHtml, type Copy } from "@/lib/worksheet/render";
import {
  BOARDS,
  DIFFICULTIES,
  SKILLS,
  type Branding,
  type Worksheet,
  type WorksheetRequest,
} from "@/lib/worksheet/schema";

const BOARD_LABEL: Record<(typeof BOARDS)[number], string> = {
  CBSE: "CBSE",
  ICSE: "ICSE",
  IGCSE: "IGCSE",
  UK_NC: "UK National Curriculum",
  CEFR: "CEFR (A1–C2)",
  IELTS: "IELTS",
};
const SKILL_LABEL: Record<(typeof SKILLS)[number], string> = {
  reading_comprehension: "Reading comprehension",
  grammar: "Grammar / editing",
  vocabulary: "Vocabulary",
  writing: "Writing",
};
const GRADES = [...Array.from({ length: 12 }, (_, i) => String(i + 1)), "Adult ESL"];

const DEFAULT_REQ: WorksheetRequest = {
  board: "CBSE",
  grade: "8",
  skill: "grammar",
  topic: "Reported speech",
  difficulty: "standard",
  question_count: 10,
  variant: "UK",
  source_text: null,
};

const A4_PX = 794; // 210 mm at 96 dpi

type Props = {
  brand: Branding; // from the signed-in centre (plan decides watermark)
  defaultVariant: WorksheetRequest["variant"];
  initial: { id: string; worksheet: Worksheet; request: WorksheetRequest } | null;
};

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

export default function Builder({ brand, defaultVariant, initial }: Props) {
  const [req, setReq] = useState<WorksheetRequest>(initial?.request ?? { ...DEFAULT_REQ, variant: defaultVariant });
  const [genReq, setGenReq] = useState<WorksheetRequest>(initial?.request ?? DEFAULT_REQ); // settings the current sheet was made with
  const [ws, setWs] = useState<Worksheet | null>(initial ? normalise(initial.worksheet) : null);
  const [worksheetId, setWorksheetId] = useState<string | null>(initial?.id ?? null);
  const [save, setSave] = useState<SaveState>(initial ? "saved" : "idle");
  const editVersion = useRef(0);
  const [copy, setCopy] = useState<Copy>("student");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<null | "generate" | Copy>(null);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Progress timer while generating (BRD NFR: progress feedback)
  useEffect(() => {
    if (busy !== "generate") return;
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 250);
    return () => clearInterval(id);
  }, [busy]);

  // Edits from the editor: mark unsaved and autosave shortly after typing stops.
  function edit(next: Worksheet) {
    editVersion.current++;
    setWs(next);
    setSave("dirty");
  }

  useEffect(() => {
    if (save !== "dirty" || !ws || !worksheetId) return;
    const version = editVersion.current;
    const t = setTimeout(async () => {
      setSave("saving");
      const res = await fetch(`/api/worksheets/${worksheetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worksheet: ws }),
      }).catch(() => null);
      // If more edits arrived while saving, stay dirty so they save too.
      if (editVersion.current !== version) setSave("dirty");
      else setSave(res?.ok ? "saved" : "error");
    }, 800);
    return () => clearTimeout(t);
  }, [ws, save, worksheetId]);

  const issues: CheckIssue[] = useMemo(() => {
    if (!ws) return [];
    const count = ws.sections.flatMap((s) => s.questions).length;
    return checkWorksheet(ws, { ...genReq, question_count: count });
  }, [ws, genReq]);

  const html = useMemo(() => (ws ? renderWorksheetHtml(ws, genReq, brand, copy) : ""), [ws, genReq, brand, copy]);

  async function generate() {
    setBusy("generate");
    setElapsed(0);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed.");
      setWs(normalise(data.worksheet));
      setWorksheetId(data.id ?? null);
      setSave(data.id ? "saved" : "idle");
      if (data.id) window.history.replaceState(null, "", `/builder?id=${data.id}`);
      setGenReq(data.demo ? { ...req, ...demoReqFor(req) } : req);
      setDemo(Boolean(data.demo));
      setCopy("student");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed.");
    } finally {
      setBusy(null);
    }
  }

  async function download(which: Copy) {
    if (!ws) return;
    setBusy(which);
    setError(null);
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worksheet: ws, request: genReq, copy: which }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "PDF export failed.");
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `worksheet-${which}.pdf`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF export failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-stone-100 text-stone-900 lg:flex-row">
      {/* ---------- Settings ---------- */}
      <aside className="w-full shrink-0 border-b border-stone-200 bg-white p-5 lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-[340px] lg:overflow-y-auto lg:border-r lg:border-b-0">
        <h1 className="text-lg font-semibold">New worksheet</h1>
        <p className="mb-4 text-sm text-stone-500">Pick the settings, then generate.</p>

        <div className="space-y-3">
          <Field label="Board / framework">
            <select className={input} value={req.board} onChange={(e) => setReq({ ...req, board: e.target.value as WorksheetRequest["board"] })}>
              {BOARDS.map((b) => <option key={b} value={b}>{BOARD_LABEL[b]}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Class / level">
              <select className={input} value={req.grade} onChange={(e) => setReq({ ...req, grade: e.target.value })}>
                {GRADES.map((g) => <option key={g} value={g}>{/^\d+$/.test(g) ? `Class ${g}` : g}</option>)}
              </select>
            </Field>
            <Field label="Difficulty">
              <select className={input} value={req.difficulty} onChange={(e) => setReq({ ...req, difficulty: e.target.value as WorksheetRequest["difficulty"] })}>
                {DIFFICULTIES.map((d) => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Skill">
            <select className={input} value={req.skill} onChange={(e) => setReq({ ...req, skill: e.target.value as WorksheetRequest["skill"] })}>
              {SKILLS.map((s) => <option key={s} value={s}>{SKILL_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field label="Topic">
            <input className={input} value={req.topic} maxLength={120} placeholder="e.g. Reported speech, Saving water" onChange={(e) => setReq({ ...req, topic: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Questions: ${req.question_count}`}>
              <input type="range" min={5} max={25} value={req.question_count} className="w-full accent-teal-700" onChange={(e) => setReq({ ...req, question_count: Number(e.target.value) })} />
            </Field>
            <Field label="Spelling">
              <select className={input} value={req.variant} onChange={(e) => setReq({ ...req, variant: e.target.value as WorksheetRequest["variant"] })}>
                <option value="UK">UK / Indian</option>
                <option value="US">US</option>
              </select>
            </Field>
          </div>
          <Field label="Your own passage (optional)">
            <textarea className={`${input} h-24 resize-y`} placeholder="Paste a passage to build questions on" value={req.source_text ?? ""} onChange={(e) => setReq({ ...req, source_text: e.target.value.trim() ? e.target.value : null })} />
          </Field>

          <button
            onClick={generate}
            disabled={busy !== null || !req.topic.trim()}
            className="w-full rounded-md bg-teal-700 px-4 py-2.5 font-medium text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {busy === "generate" ? `Writing worksheet… ${elapsed}s` : ws ? "Generate again" : "Generate worksheet"}
          </button>
        </div>

        <div className="mt-6 rounded-md border border-stone-200 p-3 text-sm">
          <p className="font-medium">Branding</p>
          <p className="mt-1 text-stone-600">
            {brand.paid
              ? "Your centre's logo and footer print on every page."
              : "Free plan: worksheets carry a small watermark instead of your logo."}
          </p>
          <Link href="/settings" className="mt-2 inline-block text-teal-800 hover:underline">Edit centre profile</Link>
        </div>
      </aside>

      {/* ---------- Preview / editor ---------- */}
      <main className="min-w-0 flex-1 p-4 lg:p-6">
        {error && <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

        {!ws ? (
          <EmptyState busy={busy === "generate"} />
        ) : (
          <>
            {demo && (
              <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Demo mode: no AI key is set (<code>GEMINI_API_KEY</code> in <code>.env.local</code>), so this is a sample worksheet. Editing and PDF download work normally.
              </div>
            )}

            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Tabs
                value={copy}
                onChange={setCopy}
                options={[["student", "Student copy"], ["teacher", "Answer key"]]}
              />
              <button onClick={() => setEditing(!editing)} className={`${btn} ${editing ? "border-teal-700 bg-teal-50 text-teal-800" : ""}`}>
                {editing ? "Done editing" : "Edit questions"}
              </button>
              <SaveStatus state={save} />
              <div className="ml-auto flex gap-2">
                <button onClick={() => download("student")} disabled={busy !== null} className={btn}>
                  {busy === "student" ? "Preparing…" : "Download student PDF"}
                </button>
                <button onClick={() => download("teacher")} disabled={busy !== null} className={btn}>
                  {busy === "teacher" ? "Preparing…" : "Download answer key"}
                </button>
              </div>
            </div>

            <Issues issues={issues} />

            <div className={`grid gap-4 ${editing ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}>
              {editing && <Editor ws={ws} onChange={edit} />}
              <Preview html={html} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}

/* ---------------- pieces ---------------- */

const input = "w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm focus:border-teal-700 focus:outline-none focus:ring-1 focus:ring-teal-700";
const btn = "rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-50";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-stone-600">{label}</span>
      {children}
    </label>
  );
}

function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: Array<[T, string]> }) {
  return (
    <div className="inline-flex rounded-md border border-stone-300 bg-white p-0.5">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`rounded px-3 py-1 text-sm font-medium ${value === v ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  const text = { idle: "", dirty: "Unsaved changes", saving: "Saving…", saved: "Saved to library", error: "Couldn't save. Check your connection." }[state];
  if (!text) return null;
  return <span role="status" className={`text-xs ${state === "error" ? "text-red-700" : "text-stone-500"}`}>{text}</span>;
}

function EmptyState({ busy }: { busy: boolean }) {
  return (
    <div className="flex h-[60vh] items-center justify-center rounded-lg border-2 border-dashed border-stone-300 text-center text-stone-500">
      <div>
        <p className="text-base font-medium text-stone-700">{busy ? "Writing your worksheet…" : "Your worksheet will appear here"}</p>
        <p className="mt-1 text-sm">{busy ? "This usually takes 10–15 seconds." : "Choose the settings on the left and press Generate."}</p>
      </div>
    </div>
  );
}

function Issues({ issues }: { issues: CheckIssue[] }) {
  if (!issues.length) return null;
  const errors = issues.filter((i) => i.severity === "error").length;
  return (
    <details className={`mb-4 rounded-md border px-4 py-2 text-sm ${errors ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`} open={errors > 0}>
      <summary className="cursor-pointer font-medium">
        {errors ? `${errors} problem${errors > 1 ? "s" : ""} to fix before printing` : `${issues.length} thing${issues.length > 1 ? "s" : ""} to double-check`}
      </summary>
      <ul className="mt-2 list-disc space-y-0.5 pl-5">
        {issues.map((i, k) => <li key={k}><b>{i.where}:</b> {i.message}</li>)}
      </ul>
    </details>
  );
}

function Preview({ html }: { html: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(1123);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / A4_PX)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const measure = () => {
    const doc = frame.current?.contentDocument;
    if (doc) setHeight(doc.documentElement.scrollHeight);
  };

  return (
    <div ref={wrap} className="min-w-0">
      <div style={{ height: height * scale }} className="overflow-hidden">
        <iframe
          ref={frame}
          title="Worksheet preview"
          srcDoc={html}
          onLoad={measure}
          style={{ width: A4_PX, height, transform: `scale(${scale})`, transformOrigin: "top left", border: 0 }}
        />
      </div>
      <p className="mt-2 text-xs text-stone-500">Preview shows one long sheet. The PDF splits it into A4 pages without breaking a question.</p>
    </div>
  );
}

function Editor({ ws, onChange }: { ws: Worksheet; onChange: (w: Worksheet) => void }) {
  return (
    <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
      <Field label="Worksheet title">
        <input className={input} value={ws.title} onChange={(e) => onChange({ ...ws, title: e.target.value })} />
      </Field>
      {ws.passage && (
        <div className="space-y-2">
          <Field label="Passage title">
            <input className={input} value={ws.passage.title} onChange={(e) => onChange({ ...ws, passage: { ...ws.passage!, title: e.target.value } })} />
          </Field>
          <Field label="Passage (blank line between paragraphs)">
            <textarea className={`${input} h-48 resize-y font-serif`} value={ws.passage.text} onChange={(e) => onChange({ ...ws, passage: { ...ws.passage!, text: e.target.value } })} />
          </Field>
        </div>
      )}

      {ws.sections.map((s, si) => (
        <section key={si} className="space-y-3 border-t border-stone-200 pt-4">
          <input className={`${input} font-semibold`} value={s.heading} onChange={(e) => onChange(updateSection(ws, si, { heading: e.target.value }))} />
          <input className={`${input} text-stone-600`} value={s.instructions} onChange={(e) => onChange(updateSection(ws, si, { instructions: e.target.value }))} />

          {s.questions.map((q, qi) => (
            <div key={`${si}-${qi}-${q.number}`} className="rounded-md border border-stone-200 p-3">
              <div className="mb-2 flex items-center gap-2 text-xs text-stone-500">
                <span className="font-semibold text-stone-800">Q{q.number}</span>
                <span className="rounded bg-stone-100 px-1.5 py-0.5">{q.type.replace(/_/g, " ")}</span>
                <span className="ml-auto flex gap-1">
                  <IconBtn label="Move up" onClick={() => onChange(moveQuestion(ws, si, qi, -1))}>↑</IconBtn>
                  <IconBtn label="Move down" onClick={() => onChange(moveQuestion(ws, si, qi, 1))}>↓</IconBtn>
                  <IconBtn label="Delete question" onClick={() => onChange(deleteQuestion(ws, si, qi))}>✕</IconBtn>
                </span>
              </div>
              <textarea aria-label={`Question ${q.number} text`} className={`${input} mb-2 h-16 resize-y`} value={q.prompt} onChange={(e) => onChange(updateQuestion(ws, si, qi, { prompt: e.target.value }))} />
              {(q.type === "mcq" || q.type === "match") && (
                <Field label={q.type === "mcq" ? "Options (one per line)" : "Right-hand column (one per line)"}>
                  <textarea
                    className={`${input} mb-2 h-20 resize-y`}
                    value={q.options.join("\n")}
                    onChange={(e) => onChange(updateQuestion(ws, si, qi, { options: e.target.value.split("\n") }))}
                  />
                </Field>
              )}
              <Field label="Answer (teacher key)">
                <textarea className={`${input} mb-2 h-12 resize-y`} value={q.answer} onChange={(e) => onChange(updateQuestion(ws, si, qi, { answer: e.target.value }))} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Marks">
                  <input type="number" min={1} max={10} className={input} value={q.marks} onChange={(e) => onChange(updateQuestion(ws, si, qi, { marks: clamp(Number(e.target.value), 1, 10) }))} />
                </Field>
                <Field label="Answer lines">
                  <input type="number" min={0} max={12} className={input} value={q.answer_lines} onChange={(e) => onChange(updateQuestion(ws, si, qi, { answer_lines: clamp(Number(e.target.value), 0, 12) }))} />
                </Field>
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className="h-6 w-6 rounded border border-stone-300 bg-white text-stone-700 hover:bg-stone-100">
      {children}
    </button>
  );
}

const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo);

// The demo sample has fixed board/grade/skill; label the sheet accordingly.
function demoReqFor(req: WorksheetRequest): Partial<WorksheetRequest> {
  return req.skill === "reading_comprehension"
    ? { board: "ICSE", grade: "6", skill: "reading_comprehension", topic: "Saving water" }
    : { board: "CBSE", grade: "8", skill: "grammar", topic: "Reported speech and editing" };
}
