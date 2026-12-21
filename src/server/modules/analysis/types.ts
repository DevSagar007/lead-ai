import type Anthropic from "@anthropic-ai/sdk";
import type { LeadAnalysis } from "./validation";

export type { LeadAnalysis };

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

/** The one SDK call we depend on — narrowed so tests can pass a fake. */
export type ParseFn = Anthropic["beta"]["messages"]["parse"];

/** What happened to a stored lead after an analysis run. */
export type AnalyzeOutcome =
  | { status: "COMPLETED"; category: string }
  | { status: "FAILED"; error: string }
  | { status: "STALE" };
