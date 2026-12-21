/**
 * The security controls that used to live in the Next.js proxy, now Express middleware:
 * login, same-origin check on writes, rate limits, security headers and safe 500s.
 * No database needed: every request here is stopped before (or fails inside) a handler.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { startApi } from "./helpers/http";

const basic = (s: string) => `Basic ${btoa(s)}`;
const AUTH = { user: "admin", password: "s3cret" };
const FRONTEND = "http://localhost:3000";

let api: Awaited<ReturnType<typeof startApi>> | undefined;
afterEach(async () => {
  await api?.close();
  api = undefined;
});

describe("login (HTTP Basic)", () => {
  it("rejects missing or wrong credentials with 401, a challenge and the JSON error shape", async () => {
    api = await startApi({ auth: AUTH });
    for (const headers of [{}, { authorization: basic("admin:nope") }] as Record<string, string>[]) {
      const res = await api.request("/api/leads?status=WON", { headers });
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toBe('Basic realm="Lead AI", charset="UTF-8"');
      expect(await res.json()).toEqual({ error: { code: "UNAUTHORIZED", message: "Login required" } });
    }
  });

  it("lets the right credentials through (the request then reaches validation)", async () => {
    api = await startApi({ auth: AUTH });
    const res = await api.request("/api/leads?status=WON", { headers: { authorization: basic("admin:s3cret") } });
    expect(res.status).toBe(400);
  });

  it("is off when no credentials are configured", async () => {
    api = await startApi({ auth: null });
    expect((await api.request("/api/leads?status=WON")).status).toBe(400);
  });

  it("keeps the health check open", async () => {
    api = await startApi({ auth: AUTH });
    expect((await api.request("/api/health")).status).toBe(200);
  });
});

describe("same-origin check on writes (CSRF)", () => {
  it("blocks a write from another site with 403", async () => {
    api = await startApi({ auth: null, allowedOrigins: [FRONTEND] });
    for (const method of ["POST", "PATCH", "DELETE"]) {
      const res = await api.request("/api/leads/x", { method, headers: { origin: "https://evil.example" } });
      expect(res.status, method).toBe(403);
      expect(await res.json()).toEqual({ error: { code: "FORBIDDEN", message: "Cross-origin request blocked" } });
    }
  });

  it("allows the frontend origin, the API's own origin and requests without Origin", async () => {
    api = await startApi({ auth: null, allowedOrigins: [FRONTEND] });
    // Each passes the check and then fails as a missing lead: 404, not 403.
    for (const origin of [FRONTEND, api.url, undefined]) {
      const res = await api.request("/api/leads/x", { method: "DELETE", headers: origin ? { origin } : {} });
      expect(res.status, String(origin)).toBe(404);
    }
  });

  it("does not check reads", async () => {
    api = await startApi({ auth: null, allowedOrigins: [FRONTEND] });
    const res = await api.request("/api/leads?status=WON", { headers: { origin: "https://evil.example" } });
    expect(res.status).toBe(400);
  });

  it("checks login before origin, like the old proxy", async () => {
    api = await startApi({ auth: AUTH, allowedOrigins: [FRONTEND] });
    const res = await api.request("/api/leads", { method: "POST", headers: { origin: "https://evil.example" } });
    expect(res.status).toBe(401);
  });
});

describe("rate limits", () => {
  it("allows 20 lead creations a minute per IP, then 429 with Retry-After", async () => {
    api = await startApi({ auth: null });
    const post = (ip: string) =>
      api!.request("/api/leads", { method: "POST", body: "{oops", headers: { "x-forwarded-for": ip } });
    for (let i = 0; i < 20; i++) expect((await post("1.1.1.1")).status).toBe(400); // reaches the handler
    const limited = await post("1.1.1.1");
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await limited.json()).toEqual({ error: { code: "RATE_LIMITED", message: "Too many requests — try again shortly" } });
    expect((await post("2.2.2.2")).status).toBe(400); // other IPs are not affected
  });

  it("allows 10 analyze/notify calls a minute per IP, shared between the two", async () => {
    api = await startApi({ auth: null });
    const post = (path: string) => api!.request(path, { method: "POST", headers: { "x-forwarded-for": "3.3.3.3" } });
    // These fail validation as unknown leads (404) but still count.
    for (let i = 0; i < 5; i++) expect((await post("/api/leads/x/analyze")).status).not.toBe(429);
    for (let i = 0; i < 5; i++) expect((await post("/api/leads/x/notify")).status).not.toBe(429);
    expect((await post("/api/leads/x/analyze")).status).toBe(429);
  });

  it("does not limit reads or other writes", async () => {
    api = await startApi({ auth: null });
    for (let i = 0; i < 25; i++) {
      expect((await api.request("/api/leads?status=WON", { headers: { "x-forwarded-for": "4.4.4.4" } })).status).toBe(400);
    }
  });
});

describe("responses", () => {
  it("carry the security headers and no X-Powered-By", async () => {
    api = await startApi({ auth: null });
    const res = await api.request("/api/health");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("permissions-policy")).toBe("camera=(), microphone=(), geolocation=()");
    expect(res.headers.get("x-powered-by")).toBeNull();
  });

  it("an unexpected error becomes a generic 500 without internals", async () => {
    const { prisma } = await import("@/server/shared/db/prisma");
    const spy = vi.spyOn(prisma.lead, "findUnique").mockRejectedValueOnce(new Error("disk on fire at /var/db"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    api = await startApi({ auth: null });
    const res = await api.request("/api/leads/abc");
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: { code: "INTERNAL_ERROR", message: "Something went wrong" } });
    expect(log).toHaveBeenCalled();
    spy.mockRestore();
    log.mockRestore();
  });
});
