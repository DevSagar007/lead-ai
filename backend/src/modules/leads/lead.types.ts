import type { Prisma } from "@prisma/client";

export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"] as const;
export const LEAD_CATEGORIES = ["HOT", "WARM", "COLD"] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];
export type LeadCategoryValue = (typeof LEAD_CATEGORIES)[number];

export type { LeadCreateInput, LeadUpdateInput, LeadListQuery } from "./lead.validation";

/** A stored lead (the database row). */
export type Lead = Prisma.LeadGetPayload<object>;
/** A lead with its latest integration attempts, as GET /api/leads/:id returns it. */
export type LeadWithLogs = Prisma.LeadGetPayload<{ include: { integrationLogs: true } }>;

export type LeadPage = {
  items: Lead[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type LeadStats = { total: number; hot: number; warm: number; cold: number; unscored: number };

/** What the leads HTTP layer needs from the rest of the app (injected by app.ts). */
export type LeadHooks = {
  /** Called after the response when a lead's message is new or changed: re-run enrichment. */
  onLeadContentChanged: (leadId: string) => void;
};
