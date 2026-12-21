import { createAnthropicParse, describeAnthropicError, zodOutputFormat } from "@/server/integrations/anthropic/anthropic.client";
import { AiOutputSchema, LeadAnalysisSchema } from "./analysis.validation";
import { SYSTEM_PROMPT, buildUserMessage } from "./analysis.prompt";
import type { AnalysisResult, AnalyzerConfig, LeadForAnalysis, ParseFn } from "./analysis.types";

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
      output_config: { effort: "low", format: zodOutputFormat(AiOutputSchema) },
      // If the model declines on a safety classifier, the API re-runs the request
      // on a suitable fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (err) {
    return { ok: false, ...describeAnthropicError(err) };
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
