/**
 * Lead domain constants and types. Pure (no DB, no server-only), so the UI and other
 * modules can import this file directly.
 */
export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"] as const;
export const LEAD_CATEGORIES = ["HOT", "WARM", "COLD"] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];
export type LeadCategoryValue = (typeof LEAD_CATEGORIES)[number];
