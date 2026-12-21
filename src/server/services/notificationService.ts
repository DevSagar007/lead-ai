import "server-only";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import {
  buildHotLeadPayload,
  postSlackMessage,
  type NotifyResult,
  type SlackDeps,
} from "@/server/integrations/slack";

const PROVIDER = "slack";

export type NotifyOutcome =
  | { status: "SENT"; attempts: number }
  | { status: "FAILED"; error: string; attempts: number }
  | { status: "SKIPPED"; reason: "NOT_HOT" | "ALREADY_SENT" | "NOT_CONFIGURED" };

export function slackConfigured(): boolean {
  return Boolean(env.SLACK_BOT_TOKEN && env.SLACK_CHANNEL_ID);
}

/**
 * Posts a HOT lead to the sales Slack channel, at most once per lead.
 * Every real attempt is recorded in IntegrationLog so failures are visible
 * on the lead page and can be retried. Never throws for Slack failures.
 */
export async function notifyHotLead(id: string, deps?: SlackDeps): Promise<NotifyOutcome> {
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found");
  if (lead.category !== "HOT") return { status: "SKIPPED", reason: "NOT_HOT" };

  // Idempotency: re-analysis or a retry click must not ping the channel twice.
  const alreadySent = await prisma.integrationLog.findFirst({
    where: { leadId: id, provider: PROVIDER, success: true },
  });
  if (alreadySent) return { status: "SKIPPED", reason: "ALREADY_SENT" };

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

  await prisma.integrationLog.create({
    data: {
      leadId: id,
      provider: PROVIDER,
      success: result.success,
      statusCode: result.statusCode ?? null,
      error: result.error ?? null,
      attempts: result.attempts,
    },
  });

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
