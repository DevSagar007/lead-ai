import { describe, expect, it } from "vitest";
import { validateEnv } from "@/config/env";

const DATABASE_URL = "file:./dev.db";
const invalidNames = (source: Record<string, string>) => {
  const result = validateEnv({ DATABASE_URL, ...source });
  return result.ok ? [] : result.issues.map((i) => i.path);
};

describe("validateEnv", () => {
  it("needs only DATABASE_URL and fills in the defaults", () => {
    expect(validateEnv({ DATABASE_URL })).toEqual({
      ok: true,
      value: {
        NODE_ENV: "development",
        API_PORT: 4000,
        DATABASE_URL,
        ANTHROPIC_MODEL: "claude-opus-5-5",
        TRUST_PROXY: 0,
        APP_BASE_URL: "http://localhost:3000",
      },
    });
  });

  it('treats an empty optional setting as "not configured"', () => {
    const result = validateEnv({ DATABASE_URL, ANTHROPIC_API_KEY: "", SLACK_BOT_TOKEN: "", DASHBOARD_USER: "admin" });
    expect(result.ok && result.value).toMatchObject({
      ANTHROPIC_API_KEY: undefined,
      SLACK_BOT_TOKEN: undefined,
      DASHBOARD_USER: "admin",
    });
  });

  it("reports a missing or empty DATABASE_URL", () => {
    expect(validateEnv({}).ok).toBe(false);
    expect(invalidNames({ DATABASE_URL: "" })).toEqual(["DATABASE_URL"]);
  });

  it("checks ports, numbers, URLs and NODE_ENV", () => {
    for (const API_PORT of ["0", "65536", "80.5", "abc", ""]) expect(invalidNames({ API_PORT }), API_PORT).toEqual(["API_PORT"]);
    for (const TRUST_PROXY of ["-1", "x"]) expect(invalidNames({ TRUST_PROXY })).toEqual(["TRUST_PROXY"]);
    for (const APP_BASE_URL of ["", "nope", "//a.co"]) expect(invalidNames({ APP_BASE_URL })).toEqual(["APP_BASE_URL"]);
    expect(invalidNames({ NODE_ENV: "prod" })).toEqual(["NODE_ENV"]);
    expect(invalidNames({ API_PORT: "8080", TRUST_PROXY: "1", APP_BASE_URL: "https://app.example.com" })).toEqual([]);
  });

  it("never puts a value in the error, only names", () => {
    const result = validateEnv({ DATABASE_URL, APP_BASE_URL: "secret-value", API_PORT: "secret-port" });
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});
