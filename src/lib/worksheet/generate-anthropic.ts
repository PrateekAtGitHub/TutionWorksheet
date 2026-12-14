import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";
import { GenerationError, USD_TO_INR, type GenerationResult } from "./generate";
import { WorksheetSchema, type WorksheetRequest } from "./schema";

/** Models compared in the Phase 0 spike. Prices: USD per 1M tokens (input, output). */
export const MODELS = {
  haiku: { id: "claude-haiku-5-5", input: 0.1, output: 0.5 },
  sonnet: { id: "claude-sonnet-5-5", input: 2, output: 10 },
  opus: { id: "claude-opus-5-5", input: 4, output: 20 },
} as const;
export type ModelKey = keyof typeof MODELS;

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

/** Model from the override (haiku|sonnet|opus), else ANTHROPIC_MODEL, else haiku. */
export async function generateWithAnthropic(
  req: WorksheetRequest,
  modelOverride?: string,
  effort: "low" | "medium" | "high" = "medium",
): Promise<GenerationResult> {
  const key = (modelOverride?.trim() || process.env.ANTHROPIC_MODEL?.trim() || "haiku") as ModelKey;
  if (!(key in MODELS)) throw new GenerationError(`Unknown Anthropic model "${key}". Use haiku, sonnet or opus.`, false);
  const model = MODELS[key];
  const started = Date.now();

  let response;
  try {
    response = await getClient().messages.parse({
      model: model.id,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(req) }],
      output_config: { effort, format: zodOutputFormat(WorksheetSchema) },
    });
  } catch (err) {
    // Typed SDK errors; never charge quota for these (BRD NFR).
    if (err instanceof Anthropic.RateLimitError) throw new GenerationError("The AI service is busy. Please try again in a minute.", true);
    if (err instanceof Anthropic.InternalServerError) throw new GenerationError("The AI service had a problem. Please try again.", true);
    if (err instanceof Anthropic.APIConnectionError) throw new GenerationError("Could not reach the AI service. Check the connection and retry.", true);
    if (err instanceof Anthropic.AuthenticationError) throw new GenerationError("AI service key is missing or invalid (ANTHROPIC_API_KEY).", false);
    // e.g. no API credit left on the account; details go to the server log, not the tutor.
    if (err instanceof Anthropic.BadRequestError) {
      console.error("Anthropic request rejected:", err.message);
      throw new GenerationError("The AI service is unavailable right now. Please contact support.", false);
    }
    throw err;
  }

  if (response.stop_reason === "refusal") {
    throw new GenerationError("The AI declined this request. Try rewording the topic.", false);
  }
  if (response.stop_reason === "max_tokens") {
    throw new GenerationError("The worksheet was too long to finish. Try fewer questions.", true);
  }
  if (!response.parsed_output) {
    throw new GenerationError("The AI returned an incomplete worksheet. Please retry.", true);
  }

  const { input_tokens, output_tokens } = response.usage;
  const costUsd = (input_tokens * model.input + output_tokens * model.output) / 1_000_000;

  return {
    worksheet: response.parsed_output,
    provider: "anthropic",
    model: model.id,
    inputTokens: input_tokens,
    outputTokens: output_tokens,
    costInr: costUsd * USD_TO_INR,
    ms: Date.now() - started,
  };
}
