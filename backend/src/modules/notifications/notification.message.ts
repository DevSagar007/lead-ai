import { escapeSlack } from "@/integrations/slack/slack.client";
import type { HotLeadMessage } from "./notification.types";

// Email and phone are left out on purpose.
export function buildHotLeadPayload(channel: string, lead: HotLeadMessage) {
  const who = escapeSlack(lead.company ? `${lead.name} (${lead.company})` : lead.name);
  const text = `🔥 New ${lead.category} lead: ${who}`;
  return {
    channel,
    text,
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
