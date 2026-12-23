import { describe, expect, it, vi } from "vitest";
import { checkBasicAuth, safeEqual } from "@/shared/utils/basic-auth";
import { RateLimiter } from "@/shared/utils/rate-limiter";
import { isAllowedOrigin } from "@/shared/utils/request";
import { BackgroundTasks } from "@/shared/utils/background-tasks";
import { SESSION_TTL_MS, createSession, isValidSession, readCookie } from "@/shared/utils/session";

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
  const FRONTEND = ["http://localhost:3000"];

  it("allows the API's own host, the configured frontend and requests without Origin", () => {
    expect(isAllowedOrigin("http://localhost:4000", "localhost:4000", FRONTEND)).toBe(true);
    expect(isAllowedOrigin("http://localhost:3000", "localhost:4000", FRONTEND)).toBe(true);
    expect(isAllowedOrigin(undefined, "localhost:4000", FRONTEND)).toBe(true);
  });

  it("blocks cross-site and malformed origins", () => {
    expect(isAllowedOrigin("https://evil.example", "localhost:4000", FRONTEND)).toBe(false);
    expect(isAllowedOrigin("null", "localhost:4000", FRONTEND)).toBe(false);
    expect(isAllowedOrigin("http://localhost:3000.evil.example", "localhost:4000", FRONTEND)).toBe(false);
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

describe("login session token", () => {
  const LOGIN = { user: "admin", password: "s3cret" };
  const token = createSession(LOGIN, 1000);

  it("is valid until it expires", () => {
    expect(isValidSession(token, LOGIN, 1000)).toBe(true);
    expect(isValidSession(token, LOGIN, 1000 + SESSION_TTL_MS)).toBe(false);
  });

  it("rejects a changed expiry, a changed password and garbage", () => {
    const [expires, signature] = token.split(".");
    expect(isValidSession(`${Number(expires) + 1}.${signature}`, LOGIN, 1000)).toBe(false);
    expect(isValidSession(token, { ...LOGIN, password: "new" }, 1000)).toBe(false);
    for (const bad of [undefined, "", ".", "abc", `${token}.x`]) expect(isValidSession(bad, LOGIN, 1000)).toBe(false);
  });

  it("is found among other cookies", () => {
    expect(readCookie("a=1; lead_session=x.y; b=2", "lead_session")).toBe("x.y");
    expect(readCookie("not_lead_session=x", "lead_session")).toBeUndefined();
    expect(readCookie(undefined, "lead_session")).toBeUndefined();
  });
});

describe("BackgroundTasks", () => {
  it("runs a task after the current call returns and tracks it until it settles", async () => {
    const tasks = new BackgroundTasks();
    const order: string[] = [];
    tasks.run(async () => void order.push("task"));
    order.push("caller");
    expect(tasks.size).toBe(1);
    expect(await tasks.drain(1000)).toBe(0);
    expect(order).toEqual(["caller", "task"]);
  });

  it("logs a failing task instead of throwing", async () => {
    const tasks = new BackgroundTasks();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    tasks.run(async () => {
      throw new Error("boom");
    });
    expect(await tasks.drain(1000)).toBe(0);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("drain stops waiting at the deadline and reports what is still running", async () => {
    const tasks = new BackgroundTasks();
    tasks.run(() => new Promise(() => {})); // never settles
    expect(await tasks.drain(20)).toBe(1);
  });
});
