import { NextResponse, type NextRequest } from "next/server";
import { API_URL } from "@/lib/api";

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
    // Backend down: let the page show its error state. No lead data is stored here.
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
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
