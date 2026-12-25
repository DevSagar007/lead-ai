import type { SlackDeps, SlackResult } from "@/integrations/slack/slack.client";

export type { SlackDeps };
export type NotifyResult = SlackResult;

export type HotLeadMessage = {
  name: string;
  company: string | null;
  category: string;
  summary: string | null;
  nextAction: string | null;
  url: string;
};

export type NotifyOutcome =
  | { status: "SENT"; attempts: number }
  | { status: "FAILED"; error: string; attempts: number }
  | { status: "SKIPPED"; reason: "NOT_HOT" | "ALREADY_SENT" | "NOT_CONFIGURED" };

export type NotificationStatus = { slack: { configured: boolean } };
