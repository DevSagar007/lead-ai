import { describe, expect, it } from "vitest";
import { canTransition, categoryRank } from "@/server/services/statusRules";

describe("canTransition", () => {
  it("allows staying on the same status", () => {
    expect(canTransition("CONTACTED", "CONTACTED")).toBe(true);
  });

  it("allows forward moves, including skipping steps", () => {
    expect(canTransition("NEW", "CONTACTED")).toBe(true);
    expect(canTransition("NEW", "QUALIFIED")).toBe(true);
    expect(canTransition("CONTACTED", "QUALIFIED")).toBe(true);
  });

  it("allows closing from any status", () => {
    expect(canTransition("NEW", "CLOSED")).toBe(true);
    expect(canTransition("QUALIFIED", "CLOSED")).toBe(true);
  });

  it("blocks backward moves", () => {
    expect(canTransition("QUALIFIED", "NEW")).toBe(false);
    expect(canTransition("CONTACTED", "NEW")).toBe(false);
  });

  it("treats CLOSED as terminal", () => {
    expect(canTransition("CLOSED", "NEW")).toBe(false);
    expect(canTransition("CLOSED", "QUALIFIED")).toBe(false);
  });
});

describe("categoryRank", () => {
  it("orders HOT > WARM > COLD > unscored", () => {
    expect(categoryRank("HOT")).toBeGreaterThan(categoryRank("WARM"));
    expect(categoryRank("WARM")).toBeGreaterThan(categoryRank("COLD"));
    expect(categoryRank("COLD")).toBeGreaterThan(categoryRank(null));
  });
});
