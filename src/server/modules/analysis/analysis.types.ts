import type { ParseFn } from "@/server/integrations/anthropic/anthropic.client";
import type { LeadAnalysis } from "./analysis.validation";

export type { LeadAnalysis, ParseFn };

/** Only the fields the model needs. Phone is deliberately not sent (data minimisation). */
export type LeadForAnalysis = {
  name: string;
  email: string;
  company: string | null;
  message: string;
};

/** Result of one Claude call. Never thrown: failures are values. */
export type AnalysisResult =
  | { ok: true; analysis: LeadAnalysis; model: string }
  | { ok: false; error: string; retryable: boolean };

export type AnalyzerConfig = { apiKey?: string; model: string };

/** What happened to a stored lead after an analysis run. */
export type AnalyzeOutcome =
  | { status: "COMPLETED"; category: string }
  | { status: "FAILED"; error: string }
  | { status: "STALE" };

/** What the analysis HTTP layer needs from the rest of the app (injected by app.ts). */
export type AnalysisHooks = {
  /** Analyse a lead now (and run what follows a result, e.g. notifying sales). */
  runAnalysis: (leadId: string) => Promise<AnalyzeOutcome>;
};
