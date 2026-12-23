/**
 * JSON shapes the Express API returns for leads, as the frontend receives them
 * (dates arrive as ISO strings). This app's own copy of the API contract:
 * the backend is a separate package and is never imported.
 */
export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"] as const;
export const LEAD_CATEGORIES = ["HOT", "WARM", "COLD"] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];
export type LeadCategoryValue = (typeof LEAD_CATEGORIES)[number];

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
