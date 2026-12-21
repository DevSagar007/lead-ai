import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/shared/db/prisma";
import { getLeadStats } from "@/server/modules/leads";

beforeEach(async () => {
  await prisma.lead.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("getLeadStats", () => {
  it("counts all leads and each AI category; unscored = no category yet", async () => {
    const categories = ["HOT", "HOT", "WARM", "COLD", null, null] as const;
    for (const [i, category] of categories.entries()) {
      await prisma.lead.create({ data: { name: `L${i}`, email: `l${i}@x.example`, message: "m", category } });
    }
    expect(await getLeadStats()).toEqual({ total: 6, hot: 2, warm: 1, cold: 1, unscored: 2 });
  });

  it("is all zeros for an empty database", async () => {
    expect(await getLeadStats()).toEqual({ total: 0, hot: 0, warm: 0, cold: 0, unscored: 0 });
  });
});
