import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AiOutputSchema, LeadAnalysisSchema, type LeadAnalysis } from "@/server/ai/schema";
import { SYSTEM_PROMPT, buildUserMessage, type LeadForAnalysis } from "@/server/ai/prompt";

export type AnalysisResult =
  | { ok: true; analysis: LeadAnalysis; model: string }
  | { ok: false; error: string; retryable: boolean };

export type AnalyzerConfig = { apiKey?: string; model: string };

/** The one SDK call we depend on — narrowed so tests can pass a fake. */
export type ParseFn = Anthropic["beta"]["messages"]["parse"];

const REQUEST_TIMEOUT_MS = 30_000;
// The SDK already retries connection errors, 408/409/429 and 5xx with backoff
// (honouring retry-after), so we don't write our own retry loop.
const MAX_RETRIES = 2;

export function createAnthropicParse(apiKey: string): ParseFn {
  const client = new Anthropic({ apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: MAX_RETRIES });
  return client.beta.messages.parse.bind(client.beta.messages);
}

/**
 * Classifies a lead with Claude. Never throws: every failure becomes
 * `{ ok: false, error }` with a message that is safe to show in the UI.
 */
export async function analyzeLeadWithAI(
  lead: LeadForAnalysis,
  config: AnalyzerConfig,
  parse: ParseFn | null = config.apiKey ? createAnthropicParse(config.apiKey) : null,
): Promise<AnalysisResult> {
  if (!parse) {
    return { ok: false, error: "AI is not configured (ANTHROPIC_API_KEY is missing)", retryable: false };
  }

  let response;
  try {
    response = await parse({
      model: config.model,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(lead) }],
      // Classification is a simple task: low effort keeps it fast and cheap.
      output_config: { effort: "low", format: betaZodOutputFormat(AiOutputSchema) },
      // If the model declines on a safety classifier, the API re-runs the request
      // on a suitable fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (err) {
    return mapError(err);
  }

  if (response.stop_reason === "refusal") {
    return { ok: false, error: "The AI declined to analyse this lead", retryable: false };
  }
  if (response.stop_reason === "max_tokens") {
    return { ok: false, error: "The AI response was cut off before it finished", retryable: true };
  }
  if (!response.parsed_output) {
    return { ok: false, error: "The AI returned output that did not match the expected format", retryable: true };
  }

  // Second line of defence: enforce our own limits on what the model produced.
  const checked = LeadAnalysisSchema.safeParse(response.parsed_output);
  if (!checked.success) {
    const fields = checked.error.issues.map((i) => i.path.join(".")).join(", ");
    return { ok: false, error: `The AI returned invalid fields: ${fields}`, retryable: true };
  }

  return { ok: true, analysis: checked.data, model: response.model };
}

function mapError(err: unknown): AnalysisResult {
  // Most specific first; every class extends Anthropic.APIError.
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return { ok: false, error: "AI authentication failed — check ANTHROPIC_API_KEY", retryable: false };
  }
  if (err instanceof Anthropic.NotFoundError) {
    return { ok: false, error: "AI model not found — check ANTHROPIC_MODEL", retryable: false };
  }
  if (err instanceof Anthropic.BadRequestError) {
    return { ok: false, error: "The AI request was rejected as invalid", retryable: false };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { ok: false, error: "AI rate limit reached — try again shortly", retryable: true };
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return { ok: false, error: "The AI request timed out", retryable: true };
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return { ok: false, error: "Could not reach the AI service", retryable: true };
  }
  if (err instanceof Anthropic.APIError) {
    return { ok: false, error: `AI service error (HTTP ${err.status ?? "unknown"})`, retryable: true };
  }
  console.error("[ai] unexpected error", err);
  return { ok: false, error: "Unexpected error during AI analysis", retryable: true };
}
