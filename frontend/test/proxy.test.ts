import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { API_URL } from "@/lib/api";
import { proxy } from "@/proxy";

afterEach(() => vi.unstubAllGlobals());

const visit = (headers: Record<string, string> = {}) => proxy(new NextRequest("http://localhost:3000/", { headers }));
const continues = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("page login (proxy.ts)", () => {
  it("asks for the login when the backend says 401", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401, headers: { "www-authenticate": 'Basic realm="Lead AI"' } }));
    const res = await visit();
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe('Basic realm="Lead AI"');
    expect(continues(res)).toBe(false);
  });

  it("sends only the visitor's login to the backend and passes its cookie on", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(null, { status: 204, headers: { "set-cookie": "lead_session=t; HttpOnly" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const res = await visit({ authorization: "Basic abc", cookie: "private=1" });
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/api/auth/check`);
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ authorization: "Basic abc" });
    expect(continues(res)).toBe(true);
    expect(res.headers.getSetCookie()).toEqual(["lead_session=t; HttpOnly"]);
  });

  it("shows the page (its error state) when the backend is down", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    expect(continues(await visit())).toBe(true);
  });
});
