import { describe, expect, it } from "vitest";
import { AppError } from "@/shared/errors/app-error";
import { parseLeadCreate, parseLeadListQuery, parseLeadUpdate } from "@/modules/leads";

const lead = {
  name: "  Jane Doe ",
  email: "Jane@Example.COM",
  phone: "+1 (555) 123-4567",
  company: "Acme",
  message: "We need 50 seats next month.",
};

/** The error details the API would send, or null if the input is accepted. */
function problems(parse: () => unknown) {
  try {
    parse();
    return null;
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ code: "VALIDATION_ERROR", message: "Invalid input" });
    return (err as AppError).details;
  }
}

describe("parseLeadCreate", () => {
  const create = (change: object) => problems(() => parseLeadCreate({ ...lead, ...change }));

  it("accepts valid input and normalises it", () => {
    expect(parseLeadCreate(lead)).toEqual({ ...lead, name: "Jane Doe", email: "jane@example.com" });
  });

  it("stores empty, null and missing optional fields as null", () => {
    const { name, email, message } = lead;
    for (const optional of [{ phone: "", company: "  " }, { phone: null, company: null }, {}]) {
      expect(parseLeadCreate({ name, email, message, ...optional })).toMatchObject({ phone: null, company: null });
    }
  });

  it.each(["nope", "a@b", "a..b@c.co", ".a@b.co", "a.@b.co", "a b@c.co", "a@-b.co", "a@b.c", ""])(
    "rejects the email %j",
    (email) => {
      expect(create({ email })).toEqual([{ path: "email", message: "Invalid email address" }]);
    },
  );

  it.each(["o'x+tag@b-c.co.uk", "a_b@sub.example.com"])("accepts the email %j", (email) => {
    expect(create({ email })).toBeNull();
  });

  it("checks the phone format", () => {
    for (const phone of ["call me", "123456", "++1234567"]) {
      expect(create({ phone }), phone).toEqual([{ path: "phone", message: "Invalid phone number" }]);
    }
  });

  it("reports every missing or empty required field, in order", () => {
    expect(problems(() => parseLeadCreate({ email: "a@b.co", message: " " }))).toEqual([
      { path: "name", message: "Invalid input: expected string, received undefined" },
      { path: "message", message: "Message is required" },
    ]);
  });

  it("applies length limits after trimming", () => {
    expect(create({ message: ` ${"x".repeat(2000)} ` })).toBeNull();
    expect(create({ message: "x".repeat(2001) })).toEqual([
      { path: "message", message: "Too big: expected string to have <=2000 characters" },
    ]);
    expect(create({ name: "x".repeat(101), company: "x".repeat(101), phone: "1".repeat(21) })).toHaveLength(3);
    expect(create({ email: `${"x".repeat(250)}@b.co` })).toHaveLength(1);
  });

  it("rejects wrong types instead of converting them", () => {
    for (const name of [1, null, true, [], ["Jane"], {}]) expect(create({ name }), JSON.stringify(name)).toHaveLength(1);
  });

  it("rejects unknown fields (no mass-assignment of status/AI fields)", () => {
    expect(create({ category: "HOT" })).toEqual([{ path: "", message: 'Unrecognized key: "category"' }]);
    expect(create({ status: "CLOSED", id: "1" })).toEqual([{ path: "", message: 'Unrecognized keys: "status", "id"' }]);
    expect(problems(() => parseLeadCreate(JSON.parse('{"__proto__":{"name":"x"}}')))).toContainEqual({
      path: "",
      message: 'Unrecognized key: "__proto__"',
    });
  });

  it.each([
    [null, "null"],
    [[], "array"],
    ["text", "string"],
    [5, "number"],
  ])("rejects a body that is not an object: %j", (body, received) => {
    expect(problems(() => parseLeadCreate(body))).toEqual([
      { path: "", message: `Invalid input: expected object, received ${received}` },
    ]);
  });
});

describe("parseLeadUpdate", () => {
  it("returns only the fields that were sent", () => {
    expect(parseLeadUpdate({ status: "CONTACTED" })).toEqual({ status: "CONTACTED" });
    expect(Object.keys(parseLeadUpdate({ name: " New " }))).toEqual(["name"]);
    expect(parseLeadUpdate({ phone: "" })).toEqual({ phone: null });
  });

  it("applies the same field rules as create", () => {
    expect(problems(() => parseLeadUpdate({ name: "", email: "nope", category: "HOT" }))).toEqual([
      { path: "name", message: "Name is required" },
      { path: "email", message: "Invalid email address" },
      { path: "", message: 'Unrecognized key: "category"' },
    ]);
  });

  it("rejects an empty update", () => {
    expect(problems(() => parseLeadUpdate({}))).toEqual([{ path: "", message: "No fields to update" }]);
  });

  it("rejects an invalid status", () => {
    for (const status of ["WON", "new", null]) {
      expect(problems(() => parseLeadUpdate({ status }))).toEqual([
        { path: "status", message: 'Invalid option: expected one of "NEW"|"CONTACTED"|"QUALIFIED"|"CLOSED"' },
      ]);
    }
  });
});

describe("parseLeadListQuery", () => {
  it("applies paging defaults, converts numbers and ignores unknown parameters", () => {
    expect(parseLeadListQuery({})).toEqual({ page: 1, pageSize: 20 });
    expect(parseLeadListQuery({ page: "2", q: " acme ", utm: "x" })).toEqual({ page: 2, pageSize: 20, q: "acme" });
  });

  it.each(["0", "-1", "1.5", "abc", "", "Infinity", "NaN", "1e30"])("rejects page=%j", (page) => {
    expect(problems(() => parseLeadListQuery({ page }))).toHaveLength(1);
  });

  it("caps page size and checks the filters", () => {
    expect(parseLeadListQuery({ pageSize: "100" }).pageSize).toBe(100);
    expect(problems(() => parseLeadListQuery({ pageSize: "101", status: "WON", category: "hot" }))).toHaveLength(3);
  });
});
