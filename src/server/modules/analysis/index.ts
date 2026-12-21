/**
 * Analysis module — public API.
 * Owns: the AI columns on Lead (category, categoryRank, aiSummary, aiNextAction, aiRaw,
 * analysisStatus, analysisError, analyzedAt) and the Claude client.
 * Depends on: leads (types, categoryRank), shared.
 */
import "server-only";
export type * from "./types";
export { LeadAnalysisSchema } from "./validation";
export { analyzeLead } from "./service";
