import { afterEach, describe, expect, it, vi } from "vitest";
import { API_URL, apiRequest } from "@/lib/api";
import { canTransition } from "@/lib/lead-rules";
import { parseAiRaw } from "@/lib/parse-ai-raw";
import { LEAD_STATUSES } from "@/types/lead";

afterEach(() => vi.unstubAllGlobals());

const stubFetch = (response: Response) => {
  const fetchMock = vi.fn<typeof fetch>(async () => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("apiRequest", () => {
  it("calls the backend's URL with JSON and the login cookie", async () => {
    const fetchMock = stubFetch(Response.json({ id: "1" }, { status: 201 }));
    const result = await apiRequest("/api/leads", { method: "POST", body: { name: "A" } });
    expect(result).toEqual({ ok: true, status: 201, data: { id: "1" } });
    expect(fetchMock).toHaveBeenCalledWith(`${API_URL}/api/leads`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"A"}',
    });
  });

  it("returns the API's error body, and handles empty and non-JSON bodies", async () => {
    const error = { code: "CONFLICT", message: "Exists", details: { field: "email" } };
    stubFetch(Response.json({ error }, { status: 409 }));
    expect(await apiRequest("/api/leads")).toEqual({ ok: false, status: 409, error });
    stubFetch(new Response(null, { status: 204 }));
    expect(await apiRequest("/api/leads/1", { method: "DELETE" })).toEqual({ ok: true, status: 204, data: null });
    stubFetch(new Response("<html>", { status: 502 }));
    expect(await apiRequest("/api/leads")).toEqual({ ok: false, status: 502, error: null });
  });
});

describe("canTransition (must match the backend's lead.rules.ts)", () => {
  it.each([
    ["NEW", ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"]],
    ["CONTACTED", ["CONTACTED", "QUALIFIED", "CLOSED"]],
    ["QUALIFIED", ["QUALIFIED", "CLOSED"]],
    ["CLOSED", ["CLOSED"]],
  ] as const)("from %s offers %j", (from, expected) => {
    expect(LEAD_STATUSES.filter((to) => canTransition(from, to))).toEqual(expected);
  });
});

describe("parseAiRaw", () => {
  it("reads reasoning and confidence, and drops anything unexpected", () => {
    expect(parseAiRaw('{"reasoning":"r","confidence":0.8}')).toEqual({ reasoning: "r", confidence: 0.8 });
    expect(parseAiRaw('{"reasoning":1,"confidence":7}')).toEqual({ reasoning: null, confidence: null });
    for (const bad of [null, "", "{oops", "null", "3"]) expect(parseAiRaw(bad)).toBeNull();
  });
});
