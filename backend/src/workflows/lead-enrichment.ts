import { analyzeLead, type AnalyzeOutcome } from "@/modules/analysis";
import { notifyHotLeadSafely } from "@/modules/notifications";

export async function enrichLead(id: string): Promise<AnalyzeOutcome> {
  const outcome = await analyzeLead(id);
  if (outcome.status === "COMPLETED" && outcome.category === "HOT") {
    await notifyHotLeadSafely(id);
  }
  return outcome;
}

export async function enrichLeadInBackground(id: string): Promise<void> {
  try {
    await enrichLead(id);
  } catch (err) {
    console.error(`[ai] background analysis failed for lead ${id}`, err);
  }
}
