import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Configure Slack for this file only (env is read once when the module loads).
vi.hoisted(() => {
  process.env.SLACK_BOT_TOKEN = "xoxb-test";
  process.env.SLACK_CHANNEL_ID = "C123";
});

import { prisma } from "@/server/shared/db/prisma";
import { notifyHotLead } from "@/server/modules/notifications";
import type { SlackDeps } from "@/server/modules/notifications";

function slack(...responses: Response[]) {
  const fetch = vi.fn(async () => responses.shift() ?? new Response("{}", { status: 500 }));
  return { fetch, deps: { fetch, sleep: async () => {} } as unknown as SlackDeps };
}
const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200 });

async function lead(category: "HOT" | "WARM" | null) {
  return prisma.lead.create({
    data: {
      name: "Test",
      email: `n${Date.now()}${Math.random()}@x.example`,
      message: "m",
      category,
      aiSummary: "s",
      aiNextAction: "a",
    },
  });
}

beforeEach(async () => {
  await prisma.lead.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("notifyHotLead", () => {
  it("posts a HOT lead and logs the attempt", async () => {
    const l = await lead("HOT");
    const { deps } = slack(ok());
    expect(await notifyHotLead(l.id, deps)).toEqual({ status: "SENT", attempts: 1 });
    const logs = await prisma.integrationLog.findMany({ where: { leadId: l.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ provider: "slack", success: true, attempts: 1 });
  });

  it("is idempotent: a second call does not post again", async () => {
    const l = await lead("HOT");
    const { fetch, deps } = slack(ok(), ok());
    await notifyHotLead(l.id, deps);
    expect(await notifyHotLead(l.id, deps)).toEqual({ status: "SKIPPED", reason: "ALREADY_SENT" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("skips non-HOT leads without calling Slack", async () => {
    const l = await lead("WARM");
    const { fetch, deps } = slack();
    expect(await notifyHotLead(l.id, deps)).toEqual({ status: "SKIPPED", reason: "NOT_HOT" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("logs a failure and allows a later retry to succeed", async () => {
    const l = await lead("HOT");
    const bad = slack(new Response(JSON.stringify({ ok: false, error: "channel_not_found" }), { status: 200 }));
    expect(await notifyHotLead(l.id, bad.deps)).toMatchObject({ status: "FAILED", error: "channel_not_found" });

    const good = slack(ok());
    expect(await notifyHotLead(l.id, good.deps)).toMatchObject({ status: "SENT" });

    const logs = await prisma.integrationLog.findMany({ where: { leadId: l.id }, orderBy: { createdAt: "asc" } });
    expect(logs.map((x) => x.success)).toEqual([false, true]);
    expect(logs[0].error).toBe("channel_not_found");
  });

  it("returns NOT_FOUND for a missing lead", async () => {
    await expect(notifyHotLead("missing", slack().deps)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
