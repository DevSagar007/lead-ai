import { NextResponse, type NextRequest } from "next/server";
import { API_URL } from "@/lib/api";

/**
 * Page login. This app holds no credentials: it asks the backend whether the visitor's login is
 * valid. On success the backend also returns a short-lived login cookie, passed on here, which
 * the browser then sends with its own calls to the API.
 */
export async function proxy(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  let check: Response;
  try {
    check = await fetch(`${API_URL}/api/auth/check`, {
      headers: authorization ? { authorization } : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Backend down: nothing to protect, every lead comes from it. The page shows its error state.
    return NextResponse.next();
  }

  if (check.status === 401) {
    return new NextResponse("Login required", {
      status: 401,
      headers: { "WWW-Authenticate": check.headers.get("www-authenticate") ?? "Basic", "Content-Type": "text/plain" },
    });
  }
  const response = NextResponse.next();
  for (const cookie of check.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  return response;
}

export const config = {
  // Every page; not static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
