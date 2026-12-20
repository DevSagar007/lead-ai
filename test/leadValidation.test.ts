import { describe, expect, it } from "vitest";
import {
  LeadCreateSchema,
  LeadListQuerySchema,
  LeadUpdateSchema,
} from "@/server/validation/lead";

const valid = {
  name: "  Jane Doe ",
  email: "Jane@Example.COM",
  phone: "+1 (555) 123-4567",
  company: "Acme",
  message: "We need 50 seats next month.",
};

describe("LeadCreateSchema", () => {
  it("accepts valid input and normalises it", () => {
    const out = LeadCreateSchema.parse(valid);
    expect(out.name).toBe("Jane Doe");
    expect(out.email).toBe("jane@example.com");
  });

  it("turns empty optional fields into null", () => {
    const out = LeadCreateSchema.parse({ ...valid, phone: "", company: "  " });
    expect(out.phone).toBeNull();
    expect(out.company).toBeNull();
  });

  it("rejects a bad email", () => {
    expect(LeadCreateSchema.safeParse({ ...valid, email: "nope" }).success).toBe(false);
  });

  it("rejects a bad phone", () => {
    expect(LeadCreateSchema.safeParse({ ...valid, phone: "call me" }).success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const r = LeadCreateSchema.safeParse({ email: "a@b.co" });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["name", "message"]));
  });

  it("rejects over-long messages", () => {
    expect(LeadCreateSchema.safeParse({ ...valid, message: "x".repeat(2001) }).success).toBe(false);
  });

  it("rejects unknown fields (no mass-assignment of status/AI fields)", () => {
    expect(LeadCreateSchema.safeParse({ ...valid, category: "HOT" }).success).toBe(false);
  });
});

describe("LeadUpdateSchema", () => {
  it("accepts a status-only update", () => {
    expect(LeadUpdateSchema.parse({ status: "CONTACTED" })).toEqual({ status: "CONTACTED" });
  });

  it("does not null out fields that were not sent", () => {
    expect(LeadUpdateSchema.parse({ name: "New" })).toEqual({ name: "New" });
  });

  it("rejects an empty update", () => {
    expect(LeadUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("rejects an invalid status", () => {
    expect(LeadUpdateSchema.safeParse({ status: "WON" }).success).toBe(false);
  });
});

describe("LeadListQuerySchema", () => {
  it("applies paging defaults and coerces numbers", () => {
    expect(LeadListQuerySchema.parse({ page: "2" })).toMatchObject({ page: 2, pageSize: 20 });
  });

  it("caps page size", () => {
    expect(LeadListQuerySchema.safeParse({ pageSize: "500" }).success).toBe(false);
  });
});
