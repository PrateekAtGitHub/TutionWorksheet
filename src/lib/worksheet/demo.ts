import grammar from "../../../fixtures/cbse-8-grammar-reported-speech.json";
import comprehension from "../../../fixtures/icse-6-comprehension-water.json";
import { WorksheetSchema, type Worksheet, type WorksheetRequest } from "./schema";

/**
 * Used by /api/generate when ANTHROPIC_API_KEY is not set, so the builder,
 * editor and PDF export can be demoed before the AI is connected.
 */
export function demoWorksheet(req: WorksheetRequest): Worksheet {
  const src = req.skill === "reading_comprehension" ? comprehension : grammar;
  return WorksheetSchema.parse(src.worksheet);
}
