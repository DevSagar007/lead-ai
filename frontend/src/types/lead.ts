export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"] as const;
export const LEAD_CATEGORIES = ["HOT", "WARM", "COLD"] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];
type LeadCategoryValue = (typeof LEAD_CATEGORIES)[number];

type LeadDto = {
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

type IntegrationLogDto = {
  id: string;
  leadId: string;
  provider: string;
  success: boolean;
  statusCode: number | null;
  error: string | null;
  attempts: number;
  createdAt: string;
};

export type LeadDetailDto = LeadDto & { integrationLogs: IntegrationLogDto[] };

export type LeadPageDto = { items: LeadDto[]; page: number; pageSize: number; total: number; totalPages: number };

export type LeadStatsDto = { total: number; hot: number; warm: number; cold: number; unscored: number };

export type NotificationStatusDto = { slack: { configured: boolean } };
