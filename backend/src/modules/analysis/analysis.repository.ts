import { prisma } from "@/shared/db/prisma";
import type { LeadAnalysis } from "./analysis.validation";

// Matches on message too: a result for text that was edited meanwhile is dropped.
type Guard = { id: string; message: string };

export const analysisRepository = {
  findLead(id: string) {
    return prisma.lead.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, company: true, message: true },
    });
  },

  async markPending(id: string) {
    await prisma.lead.update({ where: { id }, data: { analysisStatus: "PENDING", analysisError: null } });
  },

  async saveFailure(guard: Guard, error: string): Promise<boolean> {
    const { count } = await prisma.lead.updateMany({
      where: guard,
      data: { analysisStatus: "FAILED", analysisError: error },
    });
    return count > 0;
  },

  async saveResult(guard: Guard, analysis: LeadAnalysis, rank: number, model: string): Promise<boolean> {
    const { count } = await prisma.lead.updateMany({
      where: guard,
      data: {
        category: analysis.category,
        categoryRank: rank,
        aiSummary: analysis.summary,
        aiNextAction: analysis.nextAction,
        aiRaw: JSON.stringify({ ...analysis, model }),
        analysisStatus: "COMPLETED",
        analysisError: null,
        analyzedAt: new Date(),
      },
    });
    return count > 0;
  },
};
