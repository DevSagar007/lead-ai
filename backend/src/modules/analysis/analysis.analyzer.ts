import { createAnthropicParse, describeAnthropicError, jsonSchemaOutputFormat } from "@/integrations/anthropic/anthropic.client";
import { AI_OUTPUT_SCHEMA, validateLeadAnalysis } from "./analysis.validation";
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
      output_config: { effort: "low", format: jsonSchemaOutputFormat(AI_OUTPUT_SCHEMA) },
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

  // The SDK only parses the JSON. Check shape, types and our own limits before trusting it.
  const checked = validateLeadAnalysis(response.parsed_output);
  if (!checked.ok) {
    const fields = checked.issues.map((i) => i.path).join(", ");
    return { ok: false, error: `The AI returned invalid fields: ${fields}`, retryable: true };
  }

  return { ok: true, analysis: checked.value, model: response.model };
}
