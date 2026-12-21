type HeaderValue = string | string[] | undefined;
const first = (v: HeaderValue) => (Array.isArray(v) ? v[0] : v);

/**
 * Best-effort client IP. X-Forwarded-For is set by the Next.js rewrite proxy (and by load
 * balancers); it is only trustworthy behind a proxy that overwrites it.
 */
export function clientIp(headers: Record<string, HeaderValue>, remoteAddress?: string): string {
  const forwarded = first(headers["x-forwarded-for"])?.split(",")[0]?.trim();
  return forwarded || first(headers["x-real-ip"]) || remoteAddress || "unknown";
}

/**
 * CSRF defence for state-changing calls: browsers always send `Origin` on cross-site
 * POST/PATCH/DELETE, so an unknown Origin means another site is calling us.
 * Allowed: no Origin (curl, server-to-server), the API's own host, or a configured
 * frontend origin (the Next.js app, whose /api/* calls are proxied here).
 */
export function isAllowedOrigin(origin: string | undefined, host: string | undefined, allowedOrigins: string[]): boolean {
  if (!origin) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (allowedOrigins.includes(parsed.origin)) return true;
  return Boolean(host) && parsed.host === host;
}
