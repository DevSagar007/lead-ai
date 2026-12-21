/**
 * Lead domain constants and types, shared by the browser and the server.
 * Pure: no React, no database, no secrets, no Node APIs.
 */
export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"] as const;
export const LEAD_CATEGORIES = ["HOT", "WARM", "COLD"] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];
export type LeadCategoryValue = (typeof LEAD_CATEGORIES)[number];
