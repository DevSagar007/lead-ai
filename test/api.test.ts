/**
 * HTTP contract tests: call the real route handlers (as Next.js would) against the
 * test database and pin status codes and response shapes. Written before the
 * modular-monolith refactor so the refactor can prove it changed nothing.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// after() needs a live Next.js request scope; capture the callbacks instead.
const scheduled: (() => unknown)[] = [];
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: (fn: () => unknown) => void scheduled.push(fn) };
});

import * as collection from "@/app/api/leads/route";
import * as item from "@/app/api/leads/[id]/route";
import * as analyze from "@/app/api/leads/[id]/analyze/route";
import * as notify from "@/app/api/leads/[id]/notify/route";
import { prisma } from "@/server/shared/db";

const BASE = "http://localhost:3000/api/leads";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

function json(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

const valid = { name: "Jane Doe", email: "Jane@Acme.example", company: "Acme", message: "Need 50 seats" };

async function create(body: unknown = valid) {
  const res = await collection.POST(json("POST", BASE, body));
  return { res, body: await res.json() };
}

beforeEach(async () => {
  scheduled.length = 0;
  await prisma.lead.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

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
    expect(scheduled).toHaveLength(1);
  });

  it("runs the scheduled analysis: without an API key the failure is stored", async () => {
    const { body } = await create();
    await scheduled[0]();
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
  });

  it("400 with field details on invalid input", async () => {
    const { res, body } = await create({ name: "", email: "bad", message: "hi", status: "CLOSED" });
    expect(res.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.map((d: { path: string }) => d.path)).toEqual(["name", "email", ""]);
  });

  it("400 on malformed JSON, 415 on wrong content type, 413 on oversized body", async () => {
    expect((await collection.POST(json("POST", BASE, "{oops"))).status).toBe(400);
    const plain = new Request(BASE, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" });
    expect((await collection.POST(plain)).status).toBe(415);
    const big = await collection.POST(json("POST", BASE, { ...valid, message: "x".repeat(20_000) }));
    expect(big.status).toBe(413);
  });
});

describe("GET /api/leads", () => {
  it("lists HOT first with pagination metadata", async () => {
    const a = (await create({ ...valid, email: "a@x.example" })).body;
    await create({ ...valid, email: "b@x.example" });
    await prisma.lead.update({ where: { id: a.id }, data: { category: "HOT", categoryRank: 3 } });

    const res = await collection.GET(new Request(`${BASE}?pageSize=1`));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    expect(body.items[0].email).toBe("a@x.example");
  });

  it("filters and searches", async () => {
    await create({ ...valid, email: "a@x.example", company: "Northwind" });
    await create({ ...valid, email: "b@x.example", company: "Other" });
    const body = await (await collection.GET(new Request(`${BASE}?q=north&status=NEW`))).json();
    expect(body.items.map((l: { company: string }) => l.company)).toEqual(["Northwind"]);
  });

  it("400 on an invalid filter", async () => {
    const res = await collection.GET(new Request(`${BASE}?status=WON`));
    expect(res.status).toBe(400);
  });
});

describe("/api/leads/:id", () => {
  it("GET returns the lead with integrationLogs; 404 when missing", async () => {
    const { body: lead } = await create();
    const res = await item.GET(new Request(`${BASE}/${lead.id}`), ctx(lead.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: lead.id, integrationLogs: [] });

    const missing = await item.GET(new Request(`${BASE}/nope`), ctx("nope"));
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: { code: "NOT_FOUND", message: "Lead not found" } });
  });

  it("PATCH moves status forward, rejects going back with 409", async () => {
    const { body: lead } = await create();
    const ok = await item.PATCH(json("PATCH", `${BASE}/${lead.id}`, { status: "QUALIFIED" }), ctx(lead.id));
    expect((await ok.json()).status).toBe("QUALIFIED");

    const back = await item.PATCH(json("PATCH", `${BASE}/${lead.id}`, { status: "NEW" }), ctx(lead.id));
    expect(back.status).toBe(409);
    expect((await back.json()).error).toEqual({
      code: "INVALID_TRANSITION",
      message: "Cannot change status from QUALIFIED to NEW",
      details: { from: "QUALIFIED", to: "NEW" },
    });
    expect(scheduled).toHaveLength(1); // only the create; a status change doesn't re-analyse
  });

  it("PATCH of the message resets analysis to PENDING and schedules a new one", async () => {
    const { body: lead } = await create();
    const res = await item.PATCH(json("PATCH", `${BASE}/${lead.id}`, { message: "Changed" }), ctx(lead.id));
    expect(await res.json()).toMatchObject({ message: "Changed", analysisStatus: "PENDING" });
    expect(scheduled).toHaveLength(2);
  });

  it("PATCH with an empty body is a 400", async () => {
    const { body: lead } = await create();
    const res = await item.PATCH(json("PATCH", `${BASE}/${lead.id}`, {}), ctx(lead.id));
    expect(res.status).toBe(400);
  });

  it("DELETE returns 204, then 404", async () => {
    const { body: lead } = await create();
    const first = await item.DELETE(new Request(`${BASE}/${lead.id}`, { method: "DELETE" }), ctx(lead.id));
    expect(first.status).toBe(204);
    const again = await item.DELETE(new Request(`${BASE}/${lead.id}`, { method: "DELETE" }), ctx(lead.id));
    expect(again.status).toBe(404);
  });
});

describe("POST /api/leads/:id/analyze and /notify", () => {
  it("analyze returns { outcome, lead }; without a key the outcome is FAILED", async () => {
    const { body: lead } = await create();
    const res = await analyze.POST(new Request(`${BASE}/${lead.id}/analyze`, { method: "POST" }), ctx(lead.id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.outcome).toEqual({ status: "FAILED", error: "AI is not configured (ANTHROPIC_API_KEY is missing)" });
    expect(body.lead).toMatchObject({ id: lead.id, analysisStatus: "FAILED", integrationLogs: [] });
  });

  it("analyze 404s for a missing lead", async () => {
    const res = await analyze.POST(new Request(`${BASE}/x/analyze`, { method: "POST" }), ctx("x"));
    expect(res.status).toBe(404);
  });

  it("notify skips a non-HOT lead and 404s for a missing one", async () => {
    const { body: lead } = await create();
    const res = await notify.POST(new Request(`${BASE}/${lead.id}/notify`, { method: "POST" }), ctx(lead.id));
    expect(await res.json()).toEqual({ status: "SKIPPED", reason: "NOT_HOT" });
    const missing = await notify.POST(new Request(`${BASE}/x/notify`, { method: "POST" }), ctx("x"));
    expect(missing.status).toBe(404);
  });
});
