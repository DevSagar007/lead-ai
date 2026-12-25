import Anthropic from "@anthropic-ai/sdk";

/**
 * Anthropic (Claude) integration: builds the SDK client and turns SDK errors into
 * messages that are safe to show in the UI. Knows nothing about leads.
 */

const REQUEST_TIMEOUT_MS = 30_000;
// The SDK already retries connection errors, 408/409/429 and 5xx with backoff
// (honouring retry-after), so we don't write our own retry loop.
const MAX_RETRIES = 2;

/** The one SDK call we depend on — narrowed so tests can pass a fake. */
export type ParseFn = Anthropic["beta"]["messages"]["parse"];

export function createAnthropicParse(apiKey: string): ParseFn {
  const client = new Anthropic({ apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: MAX_RETRIES });
  return client.beta.messages.parse.bind(client.beta.messages);
}

/** Maps an SDK error to a UI-safe message and whether retrying could help. */
export function describeAnthropicError(err: unknown): { error: string; retryable: boolean } {
  // Most specific first; every class extends Anthropic.APIError.
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return { error: "AI authentication failed — check ANTHROPIC_API_KEY", retryable: false };
  }
  if (err instanceof Anthropic.NotFoundError) {
    return { error: "AI model not found — check ANTHROPIC_MODEL", retryable: false };
  }
  if (err instanceof Anthropic.BadRequestError) {
    return { error: "The AI request was rejected as invalid", retryable: false };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { error: "AI rate limit reached — try again shortly", retryable: true };
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return { error: "The AI request timed out", retryable: true };
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return { error: "Could not reach the AI service", retryable: true };
  }
  if (err instanceof Anthropic.APIError) {
    return { error: `AI service error (HTTP ${err.status ?? "unknown"})`, retryable: true };
  }
  console.error("[ai] unexpected error", err);
  return { error: "Unexpected error during AI analysis", retryable: true };
}

/** Turns a JSON schema into a structured-output format. The SDK parses the reply but does not validate it. */
export { betaJSONSchemaOutputFormat as jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/beta/json-schema";
