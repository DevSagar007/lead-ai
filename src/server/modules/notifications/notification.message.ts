import { escapeSlack } from "@/server/integrations/slack/slack.client";
import type { HotLeadMessage } from "./notification.types";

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
