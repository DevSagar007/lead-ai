/**
 * CSRF defence for state-changing calls: browsers always send `Origin` on cross-site
 * POST/PATCH/DELETE, so an unknown Origin means another site is calling us.
 * Allowed: no Origin (curl, server-to-server), the API's own host, or the frontend's origin.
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
