/**
 * JSON shapes the Express API returns for leads, as the frontend receives them
 * (dates arrive as ISO strings). Pure types: no runtime imports.
 */
import type { LeadCategoryValue, LeadStatusValue } from "./types";

export type LeadDto = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  message: string;
  status: LeadStatusValue;
  category: LeadCategoryValue | null;
  categoryRank: number;
  aiSummary: string | null;
  aiNextAction: string | null;
  aiRaw: string | null;
  analysisStatus: "PENDING" | "COMPLETED" | "FAILED";
  analysisError: string | null;
  analyzedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type IntegrationLogDto = {
  id: string;
  leadId: string;
  provider: string;
  success: boolean;
  statusCode: number | null;
  error: string | null;
  attempts: number;
  createdAt: string;
};

/** GET /api/leads/:id */
export type LeadDetailDto = LeadDto & { integrationLogs: IntegrationLogDto[] };

/** GET /api/leads */
export type LeadPageDto = { items: LeadDto[]; page: number; pageSize: number; total: number; totalPages: number };

/** GET /api/leads/stats */
export type LeadStatsDto = { total: number; hot: number; warm: number; cold: number; unscored: number };

/** GET /api/notifications/status */
export type NotificationStatusDto = { slack: { configured: boolean } };

/**
 * The extra AI fields kept in `aiRaw` (our own JSON, written after validation).
 * Read defensively anyway: anything unexpected gives null.
 */
export function parseAiRaw(aiRaw: string | null): { reasoning: string | null; confidence: number | null } | null {
  if (!aiRaw) return null;
  try {
    const raw: unknown = JSON.parse(aiRaw);
    if (typeof raw !== "object" || raw === null) return null;
    const { reasoning, confidence } = raw as Record<string, unknown>;
    return {
      reasoning: typeof reasoning === "string" ? reasoning : null,
      confidence: typeof confidence === "number" && confidence >= 0 && confidence <= 1 ? confidence : null,
    };
  } catch {
    return null;
  }
}
