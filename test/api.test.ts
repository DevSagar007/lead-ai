/**
 * HTTP contract tests: real requests to the Express app (random port) against the test
 * database. Same expectations as the tests written for the Next.js route handlers, so the
 * move to Express is shown not to change status codes, bodies or error shapes.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/shared/db/prisma";
import { capturedBackground, startApi } from "./helpers/http";

const background = capturedBackground();
let api: Awaited<ReturnType<typeof startApi>>;

// A fresh app per test: rate-limit counters start at zero (this file creates many leads).
beforeEach(async () => {
  background.tasks.length = 0;
  await prisma.lead.deleteMany();
  api = await startApi({ auth: null, background });
});

afterEach(async () => {
  await api.close();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const valid = { name: "Jane Doe", email: "Jane@Acme.example", company: "Acme", message: "Need 50 seats" };

async function create(body: unknown = valid) {
  const res = await api.request("/api/leads", { method: "POST", body });
  return { res, body: await res.json() };
}

describe("POST /api/leads", () => {
  it("creates a lead (201), normalises input and schedules analysis", async () => {
    const { res, body } = await create();
    expect(res.status).toBe(201);
    expect(body).toMatchObject({
      name: "Jane Doe",
      email: "jane@acme.example",
      phone: null,
      company: "Acme",
      status: "NEW",
      category: null,
      categoryRank: 0,
      analysisStatus: "PENDING",
    });
    expect(Object.keys(body).sort()).toEqual(
      [
        "aiNextAction", "aiRaw", "aiSummary", "analysisError", "analysisStatus", "analyzedAt",
        "category", "categoryRank", "company", "createdAt", "email", "id", "message", "name",
        "phone", "status", "updatedAt",
      ].sort(),
    );
    expect(background.tasks).toHaveLength(1);
  });

  it("runs the scheduled analysis: without an API key the failure is stored", async () => {
    const { body } = await create();
    await background.tasks[0]();
    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: body.id } });
    expect(saved.analysisStatus).toBe("FAILED");
    expect(saved.analysisError).toMatch(/not configured/);
  });

  it("409 on duplicate email", async () => {
    await create();
    const { res, body } = await create({ ...valid, email: "jane@acme.example" });
    expect(res.status).toBe(409);
    expect(body).toEqual({
      error: { code: "CONFLICT", message: "A lead with this email already exists", details: { field: "email" } },
    });
    expect(background.tasks).toHaveLength(1); // a rejected create schedules nothing
  });

  it("400 with field details on invalid input", async () => {
    const { res, body } = await create({ name: "", email: "bad", message: "hi", status: "CLOSED" });
    expect(res.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.map((d: { path: string }) => d.path)).toEqual(["name", "email", ""]);
  });

  it("400 on malformed JSON, 415 on wrong content type, 413 on oversized body", async () => {
    const malformed = await api.request("/api/leads", { method: "POST", body: "{oops" });
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Request body must be valid JSON" },
    });

    const plain = await api.request("/api/leads", { method: "POST", headers: { "content-type": "text/plain" } });
    expect(plain.status).toBe(415);
    expect((await plain.json()).error.code).toBe("UNSUPPORTED_MEDIA_TYPE");

    const big = await create({ ...valid, message: "x".repeat(20_000) });
    expect(big.res.status).toBe(413);
    expect(big.body.error).toEqual({ code: "PAYLOAD_TOO_LARGE", message: "Request body must be under 16 KB" });
  });
});

describe("GET /api/leads", () => {
  it("lists HOT first with pagination metadata", async () => {
    const a = (await create({ ...valid, email: "a@x.example" })).body;
    await create({ ...valid, email: "b@x.example" });
    await prisma.lead.update({ where: { id: a.id }, data: { category: "HOT", categoryRank: 3 } });

    const res = await api.request("/api/leads?pageSize=1");
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    expect(body.items[0].email).toBe("a@x.example");
  });

  it("filters and searches", async () => {
    await create({ ...valid, email: "a@x.example", company: "Northwind" });
    await create({ ...valid, email: "b@x.example", company: "Other" });
    const body = await (await api.request("/api/leads?q=north&status=NEW")).json();
    expect(body.items.map((l: { company: string }) => l.company)).toEqual(["Northwind"]);
  });

  it("400 on an invalid filter", async () => {
    const res = await api.request("/api/leads?status=WON");
    expect(res.status).toBe(400);
  });

  it("a repeated query key keeps its last value", async () => {
    await create();
    const body = await (await api.request("/api/leads?status=WON&status=NEW")).json();
    expect(body.total).toBe(1);
  });
});

describe("GET /api/leads/stats", () => {
  it("counts leads per AI category", async () => {
    const a = (await create({ ...valid, email: "a@x.example" })).body;
    await create({ ...valid, email: "b@x.example" });
    await prisma.lead.update({ where: { id: a.id }, data: { category: "HOT", categoryRank: 3 } });
    const res = await api.request("/api/leads/stats");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ total: 2, hot: 1, warm: 0, cold: 0, unscored: 1 });
  });
});

describe("/api/leads/:id", () => {
  it("GET returns the lead with integrationLogs; 404 when missing", async () => {
    const { body: lead } = await create();
    const res = await api.request(`/api/leads/${lead.id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: lead.id, integrationLogs: [] });

    const missing = await api.request("/api/leads/nope");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: { code: "NOT_FOUND", message: "Lead not found" } });
  });

  it("PATCH moves status forward, rejects going back with 409", async () => {
    const { body: lead } = await create();
    const ok = await api.request(`/api/leads/${lead.id}`, { method: "PATCH", body: { status: "QUALIFIED" } });
    expect((await ok.json()).status).toBe("QUALIFIED");

    const back = await api.request(`/api/leads/${lead.id}`, { method: "PATCH", body: { status: "NEW" } });
    expect(back.status).toBe(409);
    expect((await back.json()).error).toEqual({
      code: "INVALID_TRANSITION",
      message: "Cannot change status from QUALIFIED to NEW",
      details: { from: "QUALIFIED", to: "NEW" },
    });
    expect(background.tasks).toHaveLength(1); // only the create; a status change doesn't re-analyse
  });

  it("PATCH of the message resets analysis to PENDING and schedules a new one", async () => {
    const { body: lead } = await create();
    const res = await api.request(`/api/leads/${lead.id}`, { method: "PATCH", body: { message: "Changed" } });
    expect(await res.json()).toMatchObject({ message: "Changed", analysisStatus: "PENDING" });
    expect(background.tasks).toHaveLength(2);
  });

  it("PATCH with an empty body is a 400, an unknown lead a 404", async () => {
    const { body: lead } = await create();
    expect((await api.request(`/api/leads/${lead.id}`, { method: "PATCH", body: {} })).status).toBe(400);
    expect((await api.request("/api/leads/nope", { method: "PATCH", body: { status: "CLOSED" } })).status).toBe(404);
  });

  it("DELETE returns 204 with no body, then 404", async () => {
    const { body: lead } = await create();
    const first = await api.request(`/api/leads/${lead.id}`, { method: "DELETE" });
    expect(first.status).toBe(204);
    expect(await first.text()).toBe("");
    const again = await api.request(`/api/leads/${lead.id}`, { method: "DELETE" });
    expect(again.status).toBe(404);
  });
});

describe("POST /api/leads/:id/analyze and /notify", () => {
  it("analyze returns { outcome, lead }; without a key the outcome is FAILED", async () => {
    const { body: lead } = await create();
    const res = await api.request(`/api/leads/${lead.id}/analyze`, { method: "POST" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.outcome).toEqual({ status: "FAILED", error: "AI is not configured (ANTHROPIC_API_KEY is missing)" });
    expect(body.lead).toMatchObject({ id: lead.id, analysisStatus: "FAILED", integrationLogs: [] });
  });

  it("analyze 404s for a missing lead", async () => {
    const res = await api.request("/api/leads/x/analyze", { method: "POST" });
    expect(res.status).toBe(404);
  });

  it("notify skips a non-HOT lead and 404s for a missing one", async () => {
    const { body: lead } = await create();
    const res = await api.request(`/api/leads/${lead.id}/notify`, { method: "POST" });
    expect(await res.json()).toEqual({ status: "SKIPPED", reason: "NOT_HOT" });
    const missing = await api.request("/api/leads/x/notify", { method: "POST" });
    expect(missing.status).toBe(404);
  });

  it("GET /api/notifications/status says whether Slack is configured", async () => {
    const res = await api.request("/api/notifications/status");
    expect(await res.json()).toEqual({ slack: { configured: false } });
  });
});

describe("other routes", () => {
  it("unknown routes return the JSON error shape", async () => {
    const res = await api.request("/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "NOT_FOUND", message: "Route not found" } });
  });

  it("GET /api/health answers without touching the database", async () => {
    expect(await (await api.request("/api/health")).json()).toEqual({ status: "ok" });
  });
});
