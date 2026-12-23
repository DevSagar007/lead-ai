/**
 * Status pipeline and ranking rules. This is the authority: the API enforces them.
 * The frontend keeps its own small copy (src/lib/lead-rules.ts) only to hide invalid moves.
 */
import type { LeadCategoryValue, LeadStatusValue } from "./lead.types";

/** Pipeline order. A lead moves forward (skipping is fine), never backward. */
const ORDER: Record<LeadStatusValue, number> = {
  NEW: 0,
  CONTACTED: 1,
  QUALIFIED: 2,
  CLOSED: 3,
};

/**
 * Rules:
 * - Same status → allowed (no-op).
 * - CLOSED is terminal: nothing leaves it.
 * - Any status can move to CLOSED (lost/won deal).
 * - Otherwise only forward moves are allowed.
 */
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
