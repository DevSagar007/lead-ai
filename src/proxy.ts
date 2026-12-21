import { NextResponse, type NextRequest } from "next/server";
import { BASIC_AUTH_CHALLENGE, checkBasicAuth } from "@/shared/security/basic-auth";

/**
 * Frontend login: the pages show customer PII, so when DASHBOARD_USER and DASHBOARD_PASSWORD
 * are both set, every page asks for them (HTTP Basic).
 *
 * /api/* is not handled here: it is proxied to the Express API (see next.config.ts), which
 * runs the same login plus the CSRF check, rate limits and body limits itself.
 */
export function proxy(request: NextRequest) {
  const user = process.env.DASHBOARD_USER;
  const password = process.env.DASHBOARD_PASSWORD;
  if (user && password && !checkBasicAuth(request.headers.get("authorization"), user, password)) {
    return new NextResponse("Login required", {
      status: 401,
      headers: { "WWW-Authenticate": BASIC_AUTH_CHALLENGE, "Content-Type": "text/plain" },
    });
  }
  return NextResponse.next();
}

export const config = {
  // Everything except the proxied API and static assets.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico).*)"],
};
