import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { GenerationError, USD_TO_INR, type GenerationResult } from "./generate";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";
import { WorksheetSchema, type WorksheetRequest } from "./schema";

/**
 * Gemini via the Interactions API with JSON-schema structured output.
 * Env: GEMINI_API_KEY (required), GEMINI_MODEL, GEMINI_THINKING (minimal|low|medium|high),
 *      GEMINI_PRICE_IN / GEMINI_PRICE_OUT (USD per 1M tokens, for cost tracking).
 */

let client: GoogleGenAI | null = null;
const getClient = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

// JSON Schema sent to Gemini; the response is still validated with zod below.
const { $schema: _ignored, ...RESPONSE_SCHEMA } = z.toJSONSchema(WorksheetSchema) as Record<string, unknown>;
void _ignored;

export function geminiModel(override?: string) {
  const m = override?.trim() || process.env.GEMINI_MODEL?.trim();
  if (!m) throw new GenerationError("GEMINI_MODEL is not set. Add a model name to .env.local.", false);
  return m;
}

export async function generateWithGemini(req: WorksheetRequest, modelOverride?: string): Promise<GenerationResult> {
  const primary = geminiModel(modelOverride);
  // Used when the primary model is overloaded (HTTP 429/503). Optional.
  const fallback = modelOverride ? undefined : process.env.GEMINI_FALLBACK_MODEL?.trim() || undefined;
  let model = primary;
  const started = Date.now();
  let inputTokens = 0;
  let outputTokens = 0;
  let lastProblem = "";

  // Up to 3 tries: retries cover malformed JSON and a busy/overloaded model.
  for (let attempt = 1; attempt <= 3; attempt++) {
    let interaction;
    try {
      interaction = await getClient().interactions.create({
        model,
        system_instruction: SYSTEM_PROMPT,
        input: buildUserMessage(req),
        store: false, // don't keep prompts on Google's servers
        generation_config: {
          max_output_tokens: 16000,
          thinking_level: process.env.GEMINI_THINKING?.trim() || "low",
        },
        response_format: { type: "text", mime_type: "application/json", schema: RESPONSE_SCHEMA },
      });
    } catch (err) {
      const ge = toGenerationError(err);
      if (!ge.retryable || attempt === 3) throw ge;
      if (fallback && model !== fallback) {
        console.warn(`Gemini ${model} busy; switching to ${fallback}`);
        model = fallback;
      } else {
        await new Promise((r) => setTimeout(r, 2000 * attempt));
      }
      lastProblem = ge.message;
      continue;
    }

    inputTokens += interaction.usage?.total_input_tokens ?? 0;
    outputTokens += (interaction.usage?.total_output_tokens ?? 0) + (interaction.usage?.total_thought_tokens ?? 0);

    if (interaction.status && interaction.status !== "completed") {
      lastProblem = `status ${interaction.status}`;
      continue;
    }
    let json: unknown;
    try {
      json = JSON.parse(interaction.output_text ?? "");
    } catch {
      lastProblem = "response was not valid JSON";
      continue;
    }
    const parsed = WorksheetSchema.safeParse(json);
    if (!parsed.success) {
      lastProblem = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      continue;
    }

    return {
      worksheet: parsed.data,
      provider: "gemini",
      model,
      inputTokens,
      outputTokens,
      costInr: cost(inputTokens, outputTokens),
      ms: Date.now() - started,
    };
  }

  console.error("Gemini returned an unusable worksheet:", lastProblem);
  throw new GenerationError("The AI returned an incomplete worksheet. Please retry.", true);
}

function cost(input: number, output: number): number | null {
  const pin = Number(process.env.GEMINI_PRICE_IN);
  const pout = Number(process.env.GEMINI_PRICE_OUT);
  if (!Number.isFinite(pin) || !Number.isFinite(pout) || (!pin && !pout)) return null;
  return ((input * pin + output * pout) / 1_000_000) * USD_TO_INR;
}

function toGenerationError(err: unknown): GenerationError {
  const status = typeof err === "object" && err && "status" in err ? Number((err as { status: unknown }).status) : NaN;
  const msg = err instanceof Error ? err.message : String(err);
  console.error("Gemini request failed:", status, msg);
  if (status === 429) return new GenerationError("The AI service is busy. Please try again in a minute.", true);
  if (status >= 500) return new GenerationError("The AI service had a problem. Please try again.", true);
  if (status === 401 || status === 403) return new GenerationError("AI service key is missing or invalid (GEMINI_API_KEY).", false);
  if (status === 404) return new GenerationError(`Gemini model not found: check GEMINI_MODEL.`, false);
  if (status === 400) return new GenerationError("The AI service rejected the request. Please contact support.", false);
  return new GenerationError("Could not reach the AI service. Check the connection and retry.", true);
}
