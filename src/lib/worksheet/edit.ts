import type { Question, Worksheet } from "./schema";

/** Renumber questions 1..n, drop empty sections, recompute total marks. Run after every edit. */
export function normalise(ws: Worksheet): Worksheet {
  let n = 0;
  const sections = ws.sections
    .filter((s) => s.questions.length > 0)
    .map((s) => ({ ...s, questions: s.questions.map((q) => ({ ...q, number: ++n })) }));
  const total = sections.flatMap((s) => s.questions).reduce((a, q) => a + q.marks, 0);
  return { ...ws, sections, total_marks: total };
}

export function updateQuestion(ws: Worksheet, si: number, qi: number, patch: Partial<Question>): Worksheet {
  return normalise({
    ...ws,
    sections: ws.sections.map((s, i) =>
      i !== si ? s : { ...s, questions: s.questions.map((q, j) => (j !== qi ? q : { ...q, ...patch })) },
    ),
  });
}

export function deleteQuestion(ws: Worksheet, si: number, qi: number): Worksheet {
  return normalise({
    ...ws,
    sections: ws.sections.map((s, i) => (i !== si ? s : { ...s, questions: s.questions.filter((_, j) => j !== qi) })),
  });
}

export function moveQuestion(ws: Worksheet, si: number, qi: number, dir: -1 | 1): Worksheet {
  const qs = [...ws.sections[si].questions];
  const to = qi + dir;
  if (to < 0 || to >= qs.length) return ws;
  [qs[qi], qs[to]] = [qs[to], qs[qi]];
  return normalise({ ...ws, sections: ws.sections.map((s, i) => (i !== si ? s : { ...s, questions: qs })) });
}

export function updateSection(ws: Worksheet, si: number, patch: { heading?: string; instructions?: string }): Worksheet {
  return { ...ws, sections: ws.sections.map((s, i) => (i !== si ? s : { ...s, ...patch })) };
}
