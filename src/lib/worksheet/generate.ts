import type { Worksheet, WorksheetRequest } from "./schema";

/**
 * Provider-neutral entry point for worksheet generation.
 * Choose with LLM_PROVIDER=gemini|anthropic (default: gemini if GEMINI_API_KEY is set).
 */

export const USD_TO_INR = 85;

export type GenerationResult = {
  worksheet: Worksheet;
  provider: "gemini" | "anthropic";
  model: string;
  inputTokens: number;
  outputTokens: number; // includes thinking tokens
  costInr: number | null; // null when the model's price isn't configured
  ms: number;
};

export class GenerationError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

export type Provider = "gemini" | "anthropic";

export function activeProvider(): Provider | null {
  const p = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (p === "gemini" || p === "anthropic") return hasKey(p) ? p : null;
  if (hasKey("gemini")) return "gemini";
  if (hasKey("anthropic")) return "anthropic";
  return null;
}

function hasKey(p: Provider) {
  return Boolean(p === "gemini" ? process.env.GEMINI_API_KEY?.trim() : process.env.ANTHROPIC_API_KEY?.trim());
}

/** `model` overrides the provider's default model (used by the spike). */
export async function generateWorksheet(
  req: WorksheetRequest,
  opts: { provider?: Provider; model?: string } = {},
): Promise<GenerationResult> {
  const provider = opts.provider ?? activeProvider();
  if (!provider) throw new GenerationError("No AI provider is configured.", false);
  if (provider === "gemini") {
    const { generateWithGemini } = await import("./generate-gemini");
    return generateWithGemini(req, opts.model);
  }
  const { generateWithAnthropic } = await import("./generate-anthropic");
  return generateWithAnthropic(req, opts.model);
}
