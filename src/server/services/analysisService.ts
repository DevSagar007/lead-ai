import "server-only";
import { prisma } from "@/server/db";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { analyzeLeadWithAI, type ParseFn } from "@/server/ai/analyzer";
import { categoryRank } from "@/server/services/statusRules";
import { notifyHotLeadSafely } from "@/server/services/notificationService";

export type AnalyzeOutcome =
  | { status: "COMPLETED"; category: string }
  | { status: "FAILED"; error: string }
  | { status: "STALE" };

/**
 * Runs AI analysis for one lead and stores the result on the lead row.
 * Failures are recorded (analysisStatus = FAILED + reason), never thrown,
 * so a broken AI provider can never lose or block a lead.
 */
export async function analyzeLead(id: string, parse?: ParseFn | null): Promise<AnalyzeOutcome> {
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found");

  await prisma.lead.update({ where: { id }, data: { analysisStatus: "PENDING", analysisError: null } });

  const result = await analyzeLeadWithAI(
    { name: lead.name, email: lead.email, company: lead.company, message: lead.message },
    { apiKey: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL },
    parse,
  );

  // Only write if the message is still the one we analysed. If the lead was edited
  // (or deleted) while the AI call was running, this result is stale: drop it.
  const guard = { id, message: lead.message };

  if (!result.ok) {
    const { count } = await prisma.lead.updateMany({
      where: guard,
      data: { analysisStatus: "FAILED", analysisError: result.error },
    });
    return count ? { status: "FAILED", error: result.error } : { status: "STALE" };
  }

  const { analysis, model } = result;
  const { count } = await prisma.lead.updateMany({
    where: guard,
    data: {
      category: analysis.category,
      categoryRank: categoryRank(analysis.category),
      aiSummary: analysis.summary,
      aiNextAction: analysis.nextAction,
      aiRaw: JSON.stringify({ ...analysis, model }),
      analysisStatus: "COMPLETED",
      analysisError: null,
      analyzedAt: new Date(),
    },
  });
  if (!count) return { status: "STALE" };

  // Hot leads go straight to the sales channel. Failures are logged, never thrown.
  if (analysis.category === "HOT") await notifyHotLeadSafely(id);
  return { status: "COMPLETED", category: analysis.category };
}

/** Fire-and-forget wrapper for background use: logs instead of throwing. */
export async function analyzeLeadSafely(id: string): Promise<void> {
  try {
    await analyzeLead(id);
  } catch (err) {
    console.error(`[ai] background analysis failed for lead ${id}`, err);
  }
}
