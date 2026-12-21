import "server-only";
import { analyzeLead, type AnalyzeOutcome } from "@/server/modules/analysis";
import { notifyHotLeadSafely } from "@/server/modules/notifications";

/**
 * Cross-module flow: analyse a lead with AI and, if it comes out HOT, notify sales.
 *
 * Lives outside the modules so analysis and notifications don't depend on each other:
 * workflows → modules → shared, never the other way round.
 *
 * Throws NOT_FOUND for a missing lead (like analyzeLead). Slack failures never throw.
 */
export async function enrichLead(id: string): Promise<AnalyzeOutcome> {
  const outcome = await analyzeLead(id);
  if (outcome.status === "COMPLETED" && outcome.category === "HOT") {
    await notifyHotLeadSafely(id);
  }
  return outcome;
}

/** Fire-and-forget version for `after()`: logs instead of throwing. */
export async function enrichLeadInBackground(id: string): Promise<void> {
  try {
    await enrichLead(id);
  } catch (err) {
    console.error(`[ai] background analysis failed for lead ${id}`, err);
  }
}
