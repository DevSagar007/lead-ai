import type { Prisma } from "@prisma/client";

export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"] as const;
export const LEAD_CATEGORIES = ["HOT", "WARM", "COLD"] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];
export type LeadCategoryValue = (typeof LEAD_CATEGORIES)[number];

export type { LeadCreateInput, LeadUpdateInput, LeadListQuery } from "./lead.validation";

type Lead = Prisma.LeadGetPayload<object>;

export type LeadPage = {
  items: Lead[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type LeadStats = { total: number; hot: number; warm: number; cold: number; unscored: number };

export type LeadHooks = {
  onLeadContentChanged: (leadId: string) => void;
};
