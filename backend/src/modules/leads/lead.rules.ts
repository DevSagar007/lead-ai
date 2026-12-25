import type { LeadCategoryValue, LeadStatusValue } from "./lead.types";

const ORDER: Record<LeadStatusValue, number> = {
  NEW: 0,
  CONTACTED: 1,
  QUALIFIED: 2,
  CLOSED: 3,
};

export function canTransition(from: LeadStatusValue, to: LeadStatusValue): boolean {
  if (from === to) return true;
  if (from === "CLOSED") return false;
  return ORDER[to] > ORDER[from];
}

export function categoryRank(category: LeadCategoryValue | null | undefined): number {
  switch (category) {
    case "HOT":
      return 3;
    case "WARM":
      return 2;
    case "COLD":
      return 1;
    default:
      return 0;
  }
}
