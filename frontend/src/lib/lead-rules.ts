import { LEAD_STATUSES, type LeadStatusValue } from "@/types/lead";

// Only hides invalid choices; the API enforces the rule.
export function canTransition(from: LeadStatusValue, to: LeadStatusValue): boolean {
  if (from === to) return true;
  if (from === "CLOSED") return false;
  return LEAD_STATUSES.indexOf(to) > LEAD_STATUSES.indexOf(from);
}
