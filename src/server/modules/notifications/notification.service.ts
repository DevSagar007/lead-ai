import { env } from "@/server/config/env";
import { AppError } from "@/server/shared/errors/app-error";
import { postSlackMessage } from "@/server/integrations/slack/slack.client";
import { buildHotLeadPayload } from "./notification.message";
import { notificationRepository } from "./notification.repository";
import type { NotificationStatus, NotifyOutcome, NotifyResult, SlackDeps } from "./notification.types";

const PROVIDER = "slack";

export function slackConfigured(): boolean {
  return Boolean(env.SLACK_BOT_TOKEN && env.SLACK_CHANNEL_ID);
}

export function getNotificationStatus(): NotificationStatus {
  return { slack: { configured: slackConfigured() } };
}

/**
 * Posts a HOT lead to the sales Slack channel, at most once per lead.
 * Every real attempt is recorded in IntegrationLog so failures are visible
 * on the lead page and can be retried. Never throws for Slack failures.
 */
export async function notifyHotLead(id: string, deps?: SlackDeps): Promise<NotifyOutcome> {
  const lead = await notificationRepository.findLead(id);
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found");
  if (lead.category !== "HOT") return { status: "SKIPPED", reason: "NOT_HOT" };

  // Idempotency: re-analysis or a retry click must not ping the channel twice.
  if (await notificationRepository.hasSuccessfulDelivery(id, PROVIDER)) {
    return { status: "SKIPPED", reason: "ALREADY_SENT" };
  }

  const config = { token: env.SLACK_BOT_TOKEN, channel: env.SLACK_CHANNEL_ID };
  if (!config.token || !config.channel) return { status: "SKIPPED", reason: "NOT_CONFIGURED" };

  const payload = buildHotLeadPayload(config.channel, {
    name: lead.name,
    company: lead.company,
    category: lead.category,
    summary: lead.aiSummary,
    nextAction: lead.aiNextAction,
    url: `${env.APP_BASE_URL}/leads/${lead.id}`,
  });

  let result: NotifyResult;
  try {
    result = await postSlackMessage(config, payload, deps);
  } catch (err) {
    console.error(`[slack] unexpected error for lead ${id}`, err);
    result = { success: false, error: "UNEXPECTED_ERROR", attempts: 1 };
  }

  await notificationRepository.logAttempt(id, PROVIDER, result);

  return result.success
    ? { status: "SENT", attempts: result.attempts }
    : { status: "FAILED", error: result.error ?? "UNKNOWN", attempts: result.attempts };
}

/** For background use after analysis: logs instead of throwing. */
export async function notifyHotLeadSafely(id: string): Promise<void> {
  try {
    await notifyHotLead(id);
  } catch (err) {
    console.error(`[slack] notification failed for lead ${id}`, err);
  }
}
