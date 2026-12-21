import { prisma } from "@/server/shared/db/prisma";
import type { LeadAnalysis } from "./analysis.validation";

/** Data access for the AI columns of a lead. */

/**
 * Writes only if the lead still has the message we analysed. If it was edited (or deleted)
 * while the AI call was running, the result is stale and nothing is written.
 * Returns whether the row was updated.
 */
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
