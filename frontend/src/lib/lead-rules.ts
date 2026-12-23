import { LEAD_STATUSES, type LeadStatusValue } from "@/types/lead";

/**
 * Which status changes to offer in the UI: forward only, CLOSED from anywhere, nothing after CLOSED.
 * Only a convenience: the API enforces the rule and answers 409 INVALID_TRANSITION.
 */
export function canTransition(from: LeadStatusValue, to: LeadStatusValue): boolean {
  if (from === to) return true;
  if (from === "CLOSED") return false;
  return LEAD_STATUSES.indexOf(to) > LEAD_STATUSES.indexOf(from);
}
