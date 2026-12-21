import { NextResponse, type NextRequest } from "next/server";
import {
  RateLimiter,
  checkBasicAuth,
  clientIp,
  isAllowedOrigin,
} from "@/server/shared/security/guards";

/**
 * Runs before every matched request:
 * 1. Optional dashboard login (HTTP Basic) — the app holds customer PII.
 * 2. Same-origin check on state-changing API calls (CSRF).
 * 3. Rate limits on endpoints that create data or spend money (AI, Slack).
 */

// Lead creation: generous for humans, stops scripted floods.
const createLimiter = new RateLimiter(20, 60_000);
// AI analysis and Slack sends cost money / can spam a channel.
const actionLimiter = new RateLimiter(10, 60_000);

const MUTATING = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function apiError(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // 1. Login, enabled only when both credentials are configured.
  const user = process.env.DASHBOARD_USER;
  const password = process.env.DASHBOARD_PASSWORD;
  if (user && password && !checkBasicAuth(request.headers.get("authorization"), user, password)) {
    return new NextResponse(isApi ? JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Login required" } }) : "Login required", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="Lead AI", charset="UTF-8"',
        "Content-Type": isApi ? "application/json" : "text/plain",
      },
    });
  }

  if (!isApi || !MUTATING.has(request.method)) return NextResponse.next();

  // 2. CSRF: refuse cross-site writes.
  if (!isAllowedOrigin(request.headers.get("origin"), request.headers.get("host"))) {
    return apiError(403, "FORBIDDEN", "Cross-origin request blocked");
  }

  // 3. Rate limits.
  const ip = clientIp(request.headers);
  let wait: number | null = null;
  if (request.method === "POST" && pathname === "/api/leads") {
    wait = createLimiter.check(ip);
  } else if (request.method === "POST" && /\/(analyze|notify)$/.test(pathname)) {
    wait = actionLimiter.check(ip);
  }
  if (wait !== null) {
    return apiError(429, "RATE_LIMITED", "Too many requests — try again shortly", {
      "Retry-After": String(wait),
    });
  }

  return NextResponse.next();
}

export const config = {
  // Everything except static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
