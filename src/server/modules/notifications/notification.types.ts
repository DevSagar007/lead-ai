import type { SlackDeps, SlackResult } from "@/server/integrations/slack/slack.client";

export type { SlackDeps };
/** Result of one Slack delivery (after retries). */
export type NotifyResult = SlackResult;

export type HotLeadMessage = {
  name: string;
  company: string | null;
  category: string;
  summary: string | null;
  nextAction: string | null;
  url: string;
};

/** What happened when we tried to notify about a lead. */
export type NotifyOutcome =
  | { status: "SENT"; attempts: number }
  | { status: "FAILED"; error: string; attempts: number }
  | { status: "SKIPPED"; reason: "NOT_HOT" | "ALREADY_SENT" | "NOT_CONFIGURED" };

export type NotificationStatus = { slack: { configured: boolean } };
