/**
 * Analysis module — public API.
 * Owns: the AI columns on Lead (category, categoryRank, aiSummary, aiNextAction, aiRaw,
 * analysisStatus, analysisError, analyzedAt), the prompt and the output schema.
 * Depends on: leads (getLead, categoryRank), the Anthropic integration, shared.
 */
export type * from "./analysis.types";
export { validateLeadAnalysis } from "./analysis.validation";
export { analyzeLead } from "./analysis.service";
export { createAnalysisRouter } from "./analysis.routes";
