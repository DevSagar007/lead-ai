import { describe, expect, it } from "vitest";
import {
  RateLimiter,
  checkBasicAuth,
  clientIp,
  isAllowedOrigin,
  safeEqual,
} from "@/server/shared/security/guards";
import { MAX_BODY_BYTES, readJson } from "@/server/shared/http";

const basic = (s: string) => `Basic ${btoa(s)}`;

describe("checkBasicAuth", () => {
  it("accepts the right credentials", () => {
    expect(checkBasicAuth(basic("admin:s3cret"), "admin", "s3cret")).toBe(true);
  });

  it("allows a colon inside the password", () => {
    expect(checkBasicAuth(basic("admin:a:b"), "admin", "a:b")).toBe(true);
  });

  it.each([
    ["wrong password", basic("admin:nope")],
    ["wrong user", basic("root:s3cret")],
    ["missing header", null],
    ["other scheme", "Bearer abc"],
    ["garbage base64", "Basic !!!"],
    ["no colon", basic("admins3cret")],
  ])("rejects %s", (_label, header) => {
    expect(checkBasicAuth(header, "admin", "s3cret")).toBe(false);
  });
});

describe("safeEqual", () => {
  it("compares correctly, including different lengths", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
});

describe("isAllowedOrigin", () => {
  it("allows same-origin and requests without Origin", () => {
    expect(isAllowedOrigin("http://localhost:3000", "localhost:3000")).toBe(true);
    expect(isAllowedOrigin(null, "localhost:3000")).toBe(true);
  });

  it("blocks cross-site and malformed origins", () => {
    expect(isAllowedOrigin("https://evil.example", "localhost:3000")).toBe(false);
    expect(isAllowedOrigin("null", "localhost:3000")).toBe(false);
  });
});

describe("RateLimiter", () => {
  it("allows up to the limit, then asks the caller to wait until the window resets", () => {
    let t = 0;
    const rl = new RateLimiter(2, 60_000, () => t);
    expect(rl.check("ip")).toBeNull();
    expect(rl.check("ip")).toBeNull();
    t = 15_000;
    expect(rl.check("ip")).toBe(45);
    expect(rl.check("other-ip")).toBeNull(); // keys are independent
    t = 60_000;
    expect(rl.check("ip")).toBeNull(); // new window
  });
});

describe("clientIp", () => {
  it("uses the first X-Forwarded-For entry", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("readJson", () => {
  const req = (body: string, headers: Record<string, string> = { "content-type": "application/json" }) =>
    new Request("http://x/api", { method: "POST", body, headers });

  it("parses a normal JSON body", async () => {
    expect(await readJson(req('{"a":1}'))).toEqual({ a: 1 });
  });

  it("requires a JSON content type", async () => {
    await expect(readJson(req('{"a":1}', { "content-type": "text/plain" }))).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
  });

  it("rejects oversized bodies even without a Content-Length header", async () => {
    const big = JSON.stringify({ message: "x".repeat(MAX_BODY_BYTES) });
    await expect(readJson(req(big))).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });

  it("turns malformed JSON into a validation error", async () => {
    await expect(readJson(req("{oops"))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
