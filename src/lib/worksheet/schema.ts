import { z } from "zod";

/**
 * Worksheet JSON contract (BRD FR-03).
 *
 * This schema is sent to the LLM as a structured-output format, so it must stay
 * within what structured outputs support: no recursion, every field required
 * (use `.nullable()` instead of `.optional()`), objects closed. Numeric/length
 * limits are fine to declare — the SDK strips them from the wire schema and
 * validates them client-side.
 */

export const BOARDS = ["CBSE", "ICSE", "IGCSE", "UK_NC", "CEFR", "IELTS"] as const;
export const SKILLS = ["reading_comprehension", "grammar", "vocabulary", "writing"] as const;
export const DIFFICULTIES = ["foundational", "standard", "stretch"] as const;
export const VARIANTS = ["UK", "US"] as const;

export const QUESTION_TYPES = [
  "mcq",
  "fill_blank",
  "true_false",
  "short_answer",
  "long_answer",
  "error_correction", // CBSE editing / omission style
  "rewrite", // transformation: voice, reported speech, combine sentences
  "match",
] as const;

export const QuestionSchema = z.object({
  number: z.int().min(1),
  type: z.enum(QUESTION_TYPES),
  prompt: z.string().describe("The question exactly as printed for students."),
  options: z
    .array(z.string())
    .describe("Answer choices for mcq (3-4) or right-hand column for match; empty array otherwise."),
  marks: z.int().min(1).max(10),
  answer_lines: z
    .int()
    .min(0)
    .max(12)
    .describe("Ruled lines to leave for the student's answer; 0 for mcq/true_false/fill_blank."),
  answer: z.string().describe("Model answer for the teacher key. For mcq, repeat the correct option text exactly."),
  explanation: z.string().describe("One-line reason the answer is correct, for the teacher key."),
});

export const SectionSchema = z.object({
  heading: z.string(),
  instructions: z.string(),
  questions: z.array(QuestionSchema).min(1),
});

export const RubricRowSchema = z.object({
  criterion: z.string(),
  marks: z.int().min(1),
  descriptor: z.string(),
});

export const WorksheetSchema = z.object({
  title: z.string(),
  general_instructions: z.string(),
  passage: z
    .object({
      title: z.string(),
      text: z.string().describe("Paragraphs separated by a blank line."),
    })
    .nullable()
    .describe("Required for reading_comprehension; null otherwise."),
  sections: z.array(SectionSchema).min(1),
  rubric: z.array(RubricRowSchema).describe("Marking rubric for writing tasks; empty array otherwise."),
  total_marks: z.int().min(1),
});

export type Worksheet = z.infer<typeof WorksheetSchema>;
export type Question = z.infer<typeof QuestionSchema>;

/** What the tutor picks in the form (BRD FR-02). */
export const WorksheetRequestSchema = z.object({
  board: z.enum(BOARDS),
  grade: z.string().describe('e.g. "8" or "Adult ESL"'),
  skill: z.enum(SKILLS),
  topic: z.string().describe("e.g. 'Reported speech' or 'Saving water'"),
  difficulty: z.enum(DIFFICULTIES),
  question_count: z.int().min(5).max(25),
  variant: z.enum(VARIANTS),
  source_text: z.string().nullable(),
});

export type WorksheetRequest = z.infer<typeof WorksheetRequestSchema>;

/** Centre branding (BRD FR-01 / FR-05). */
export type Branding = {
  centreName: string;
  logoDataUrl: string | null;
  footer: string; // address / phone line
  paid: boolean; // false -> Free-tier watermark, no centre branding
};
