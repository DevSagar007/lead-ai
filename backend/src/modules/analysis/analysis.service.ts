import { env } from "@/config/env";
import { AppError } from "@/shared/errors/app-error";
import { categoryRank } from "@/modules/leads";
import { analyzeLeadWithAI } from "./analysis.analyzer";
import { analysisRepository } from "./analysis.repository";
import type { AnalyzeOutcome, ParseFn } from "./analysis.types";

export async function analyzeLead(id: string, parse?: ParseFn | null): Promise<AnalyzeOutcome> {
  const lead = await analysisRepository.findLead(id);
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found");

  await analysisRepository.markPending(id);

  const result = await analyzeLeadWithAI(
    { name: lead.name, email: lead.email, company: lead.company, message: lead.message },
    { apiKey: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL },
    parse,
  );

  const guard = { id, message: lead.message };

  if (!result.ok) {
    const saved = await analysisRepository.saveFailure(guard, result.error);
    return saved ? { status: "FAILED", error: result.error } : { status: "STALE" };
  }

  const { analysis, model } = result;
  const saved = await analysisRepository.saveResult(guard, analysis, categoryRank(analysis.category), model);
  if (!saved) return { status: "STALE" };
  return { status: "COMPLETED", category: analysis.category };
}
