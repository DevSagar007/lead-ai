import { z } from "zod";

/**
 * Slack Web API client for one call: chat.postMessage.
 * Auth: bot token (xoxb-…) as a Bearer header — never logged, never sent to the browser.
 */

const POST_MESSAGE_URL = "https://slack.com/api/chat.postMessage";
const TIMEOUT_MS = 5_000;
const MAX_ATTEMPTS = 3;
const MAX_RETRY_AFTER_S = 30; // don't let a huge Retry-After hang a request

// Slack `ok: false` codes that are transient on Slack's side and worth retrying.
// Everything else (invalid_auth, channel_not_found, not_in_channel, missing_scope…)
// is a configuration problem: retrying can't fix it.
const RETRYABLE_SLACK_ERRORS = new Set([
  "internal_error",
  "fatal_error",
  "service_unavailable",
  "request_timeout",
  "ratelimited",
]);

// Slack returns HTTP 200 even for failures, with { ok: false, error }. Validate the shape.
const SlackResponseSchema = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  ts: z.string().optional(),
});

export type SlackConfig = { token?: string; channel?: string };

export type NotifyResult = {
  success: boolean;
  /** Slack's own error code or our label (NOT_CONFIGURED, TIMEOUT, NETWORK_ERROR…). */
  error?: string;
  statusCode?: number;
  attempts: number;
};

export type SlackDeps = {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
};

const defaultDeps: SlackDeps = {
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

export type HotLeadMessage = {
  name: string;
  company: string | null;
  category: string;
  summary: string | null;
  nextAction: string | null;
  url: string;
};

/**
 * Slack mrkdwn treats <…> as links/mentions (e.g. <!channel>), so customer text must be
 * escaped or a lead could ping the whole channel or inject a fake link.
 */
export function escapeSlack(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Builds the message. Phone and email are left out on purpose: keep PII where it's needed. */
export function buildHotLeadPayload(channel: string, lead: HotLeadMessage) {
  const who = escapeSlack(lead.company ? `${lead.name} (${lead.company})` : lead.name);
  const text = `🔥 New ${lead.category} lead: ${who}`;
  return {
    channel,
    text, // fallback for notifications
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*${text}*` } },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Summary*\n${escapeSlack(lead.summary ?? "—")}` },
          { type: "mrkdwn", text: `*Next action*\n${escapeSlack(lead.nextAction ?? "—")}` },
        ],
      },
      { type: "section", text: { type: "mrkdwn", text: `<${lead.url}|Open lead in Lead AI>` } },
    ],
  };
}

export async function postSlackMessage(
  config: SlackConfig,
  payload: object,
  deps: SlackDeps = defaultDeps,
): Promise<NotifyResult> {
  if (!config.token || !config.channel) {
    return { success: false, error: "NOT_CONFIGURED", attempts: 0 };
  }

  let last: NotifyResult = { success: false, attempts: 0 };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await deps.fetch(POST_MESSAGE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.token}`,
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (err) {
      // Network failure or our timeout: transient, back off and retry.
      const timedOut = err instanceof Error && err.name === "AbortError";
      last = { success: false, error: timedOut ? "TIMEOUT" : "NETWORK_ERROR", attempts: attempt };
      if (attempt < MAX_ATTEMPTS) await deps.sleep(backoffMs(attempt));
      continue;
    } finally {
      clearTimeout(timer);
    }

    if (res.status === 429) {
      last = { success: false, error: "RATE_LIMITED", statusCode: 429, attempts: attempt };
      if (attempt < MAX_ATTEMPTS) await deps.sleep(retryAfterMs(res.headers.get("retry-after"), attempt));
      continue;
    }

    if (res.status >= 500) {
      last = { success: false, error: `HTTP_${res.status}`, statusCode: res.status, attempts: attempt };
      if (attempt < MAX_ATTEMPTS) await deps.sleep(backoffMs(attempt));
      continue;
    }

    const body = SlackResponseSchema.safeParse(await res.json().catch(() => null));
    if (!body.success) {
      // Unexpected body: don't retry blindly — a repost could duplicate the message.
      return { success: false, error: "INVALID_RESPONSE", statusCode: res.status, attempts: attempt };
    }
    if (body.data.ok) {
      return { success: true, statusCode: res.status, attempts: attempt };
    }

    const code = body.data.error ?? "unknown_error";
    last = { success: false, error: code, statusCode: res.status, attempts: attempt };
    if (!RETRYABLE_SLACK_ERRORS.has(code)) return last;
    if (attempt < MAX_ATTEMPTS) await deps.sleep(backoffMs(attempt));
  }

  return last;
}

function backoffMs(attempt: number): number {
  return 500 * 2 ** (attempt - 1); // 500ms, 1s, 2s
}

function retryAfterMs(header: string | null, attempt: number): number {
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds, MAX_RETRY_AFTER_S) * 1000;
  return backoffMs(attempt);
}
