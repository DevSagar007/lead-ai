import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db";
import { analyzeLead } from "@/server/services/analysisService";
import type { ParseFn } from "@/server/ai/analyzer";

const analysis = {
  category: "HOT",
  summary: "Ops lead needs a CRM for 40 reps.",
  nextAction: "Book a demo this week.",
  reasoning: "Budget and timeline given.",
  confidence: 0.9,
};

const okParse = vi.fn(async () => ({
  stop_reason: "end_turn",
  model: "claude-opus-5-5",
  parsed_output: analysis,
})) as unknown as ParseFn;

async function newLead() {
  return prisma.lead.create({
    data: { name: "Test", email: `t${Date.now()}${Math.random()}@x.example`, message: "Need 40 seats" },
  });
}

beforeEach(async () => {
  await prisma.lead.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("analyzeLead", () => {
  it("stores the analysis and ranks HOT leads first", async () => {
    const lead = await newLead();
    expect(await analyzeLead(lead.id, okParse)).toEqual({ status: "COMPLETED", category: "HOT" });

    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(saved).toMatchObject({
      analysisStatus: "COMPLETED",
      category: "HOT",
      categoryRank: 3,
      aiSummary: analysis.summary,
      aiNextAction: analysis.nextAction,
    });
    expect(JSON.parse(saved.aiRaw!)).toMatchObject({ confidence: 0.9, model: "claude-opus-5-5" });
  });

  it("records a failure without losing the lead", async () => {
    const lead = await newLead();
    const outcome = await analyzeLead(lead.id, null); // AI not configured
    expect(outcome.status).toBe("FAILED");

    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(saved.analysisStatus).toBe("FAILED");
    expect(saved.analysisError).toMatch(/not configured/);
    expect(saved.message).toBe("Need 40 seats");
  });

  it("drops a stale result if the message changed during analysis", async () => {
    const lead = await newLead();
    const slowParse = vi.fn(async () => {
      // The lead is edited while the AI call is in flight.
      await prisma.lead.update({ where: { id: lead.id }, data: { message: "Actually, just browsing" } });
      return { stop_reason: "end_turn", model: "m", parsed_output: analysis };
    }) as unknown as ParseFn;

    expect(await analyzeLead(lead.id, slowParse)).toEqual({ status: "STALE" });
    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(saved.category).toBeNull();
  });

  it("returns NOT_FOUND for a missing lead", async () => {
    await expect(analyzeLead("missing", okParse)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
