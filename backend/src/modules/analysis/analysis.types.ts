import type { ParseFn } from "@/integrations/anthropic/anthropic.client";
import type { LeadAnalysis } from "./analysis.validation";

export type { LeadAnalysis, ParseFn };

export type LeadForAnalysis = {
  name: string;
  email: string;
  company: string | null;
  message: string;
};

export type AnalysisResult =
  | { ok: true; analysis: LeadAnalysis; model: string }
  | { ok: false; error: string; retryable: boolean };

export type AnalyzerConfig = { apiKey?: string; model: string };

export type AnalyzeOutcome =
  | { status: "COMPLETED"; category: string }
  | { status: "FAILED"; error: string }
  | { status: "STALE" };

export type AnalysisHooks = {
  runAnalysis: (leadId: string) => Promise<AnalyzeOutcome>;
};
