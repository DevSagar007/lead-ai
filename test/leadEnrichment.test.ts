/**
 * The analyse → notify-if-HOT flow used to live inside analysisService. It now lives in
 * workflows/lead-enrichment.ts; these tests pin that the behaviour didn't change.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { analyzeLead, notifyHotLeadSafely } = vi.hoisted(() => ({
  analyzeLead: vi.fn(),
  notifyHotLeadSafely: vi.fn(async () => {}),
}));
vi.mock("@/server/modules/analysis", () => ({ analyzeLead }));
vi.mock("@/server/modules/notifications", () => ({ notifyHotLeadSafely }));

import { AppError } from "@/server/shared/errors/app-error";
import { enrichLead, enrichLeadInBackground } from "@/server/workflows/lead-enrichment";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("enrichLead", () => {
  it("notifies sales when the lead comes out HOT", async () => {
    analyzeLead.mockResolvedValue({ status: "COMPLETED", category: "HOT" });
    expect(await enrichLead("l1")).toEqual({ status: "COMPLETED", category: "HOT" });
    expect(notifyHotLeadSafely).toHaveBeenCalledWith("l1");
  });

  it.each([
    { status: "COMPLETED", category: "WARM" },
    { status: "COMPLETED", category: "COLD" },
    { status: "FAILED", error: "AI is not configured" },
    { status: "STALE" },
  ])("does not notify for %o", async (outcome) => {
    analyzeLead.mockResolvedValue(outcome);
    expect(await enrichLead("l1")).toEqual(outcome);
    expect(notifyHotLeadSafely).not.toHaveBeenCalled();
  });

  it("lets NOT_FOUND through so the API can return 404", async () => {
    analyzeLead.mockRejectedValue(new AppError("NOT_FOUND", "Lead not found"));
    await expect(enrichLead("x")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("enrichLeadInBackground", () => {
  it("never throws: errors are logged", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    analyzeLead.mockRejectedValue(new Error("boom"));
    await expect(enrichLeadInBackground("l1")).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith("[ai] background analysis failed for lead l1", expect.any(Error));
    log.mockRestore();
  });
});
