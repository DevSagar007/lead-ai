import { describe, expect, it, vi } from "vitest";
import { escapeSlack, postSlackMessage, type SlackDeps } from "@/server/integrations/slack/slack.client";
import { buildHotLeadPayload } from "@/server/modules/notifications/notification.message";

const config = { token: "xoxb-test", channel: "C123" };
const payload = { channel: "C123", text: "hi" };

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

/** Fake fetch that returns the given responses (or throws errors) in order. */
function deps(...steps: (Response | Error)[]) {
  const fetch = vi.fn(async () => {
    const next = steps.shift();
    if (!next) throw new Error("no more fake responses");
    if (next instanceof Error) throw next;
    return next;
  });
  const sleep = vi.fn(async () => {});
  return { fetch, sleep, d: { fetch, sleep } as unknown as SlackDeps };
}

describe("postSlackMessage", () => {
  it("sends the bot token as a Bearer header and succeeds on ok:true", async () => {
    const { fetch, d } = deps(json({ ok: true, ts: "1.2" }));
    const r = await postSlackMessage(config, payload, d);
    expect(r).toEqual({ success: true, statusCode: 200, attempts: 1 });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://slack.com/api/chat.postMessage");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer xoxb-test");
  });

  it("skips without calling Slack when not configured", async () => {
    const { fetch, d } = deps();
    const r = await postSlackMessage({ token: undefined, channel: "C1" }, payload, d);
    expect(r).toEqual({ success: false, error: "NOT_CONFIGURED", attempts: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("treats HTTP 200 with ok:false as a failure and does not retry config errors", async () => {
    const { fetch, d } = deps(json({ ok: false, error: "invalid_auth" }));
    const r = await postSlackMessage(config, payload, d);
    expect(r).toMatchObject({ success: false, error: "invalid_auth", attempts: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("honours Retry-After on 429 and then succeeds", async () => {
    const { sleep, d } = deps(json({ ok: false, error: "ratelimited" }, 429, { "Retry-After": "3" }), json({ ok: true }));
    const r = await postSlackMessage(config, payload, d);
    expect(r).toMatchObject({ success: true, attempts: 2 });
    expect(sleep).toHaveBeenCalledWith(3000);
  });

  it("caps a huge Retry-After", async () => {
    const { sleep, d } = deps(json({}, 429, { "Retry-After": "9999" }), json({ ok: true }));
    await postSlackMessage(config, payload, d);
    expect(sleep).toHaveBeenCalledWith(30_000);
  });

  it("retries 5xx with exponential backoff and gives up after 3 attempts", async () => {
    const { fetch, sleep, d } = deps(json({}, 503), json({}, 502), json({}, 500));
    const r = await postSlackMessage(config, payload, d);
    expect(r).toMatchObject({ success: false, error: "HTTP_500", statusCode: 500, attempts: 3 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => (c as unknown[])[0])).toEqual([500, 1000]);
  });

  it("retries a network error, then succeeds", async () => {
    const { d } = deps(new TypeError("fetch failed"), json({ ok: true }));
    expect(await postSlackMessage(config, payload, d)).toMatchObject({ success: true, attempts: 2 });
  });

  it("reports a timeout", async () => {
    const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
    const { d } = deps(abort, abort, abort);
    expect(await postSlackMessage(config, payload, d)).toMatchObject({ success: false, error: "TIMEOUT", attempts: 3 });
  });

  it("retries transient Slack-side errors", async () => {
    const { d } = deps(json({ ok: false, error: "internal_error" }), json({ ok: true }));
    expect(await postSlackMessage(config, payload, d)).toMatchObject({ success: true, attempts: 2 });
  });

  it("does not retry an unparseable body (a repost could duplicate the message)", async () => {
    const { fetch, d } = deps(new Response("<html>oops</html>", { status: 200 }));
    expect(await postSlackMessage(config, payload, d)).toMatchObject({ success: false, error: "INVALID_RESPONSE" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("message building", () => {
  it("escapes Slack control characters in customer text", () => {
    expect(escapeSlack("<!channel> & <http://evil|click>")).toBe("&lt;!channel&gt; &amp; &lt;http://evil|click&gt;");
  });

  it("includes summary and next action but no phone or email", () => {
    const p = buildHotLeadPayload("C1", {
      name: "Farhana <!here>",
      company: "Northwind",
      category: "HOT",
      summary: "Needs 40 seats",
      nextAction: "Book a demo",
      url: "http://localhost:3000/leads/abc",
    });
    const s = JSON.stringify(p);
    expect(s).toContain("Needs 40 seats");
    expect(s).toContain("Book a demo");
    expect(s).toContain("&lt;!here&gt;");
    expect(s).not.toContain("<!here>");
    expect(s).not.toContain("@");
  });
});
