/**
 * Small, dependency-free request guards used by src/proxy.ts.
 * Pure functions so they can be unit-tested without a server.
 */
import "server-only";

/** Compares two strings in time that doesn't depend on where they differ. */
export function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Validates an `Authorization: Basic …` header against the configured credentials. */
export function checkBasicAuth(header: string | null, user: string, password: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = atob(header.slice(6).trim());
  } catch {
    return false;
  }
  const sep = decoded.indexOf(":");
  if (sep < 0) return false;
  // Evaluate both comparisons so timing doesn't reveal which part was wrong.
  const userOk = safeEqual(decoded.slice(0, sep), user);
  const passOk = safeEqual(decoded.slice(sep + 1), password);
  return userOk && passOk;
}

/**
 * CSRF defence for state-changing API calls: browsers always send `Origin` on
 * cross-site POST/PATCH/DELETE, so a mismatch means another site is calling us.
 * Requests without Origin (curl, server-to-server) are allowed.
 */
export function isAllowedOrigin(origin: string | null, host: string | null): boolean {
  if (!origin) return true;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Fixed-window in-memory rate limiter. Good enough for a single instance;
 * multiple instances would need a shared store (e.g. Redis).
 */
export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private limit: number,
    private windowMs: number,
    private now: () => number = Date.now,
  ) {}

  /** Returns the seconds to wait if the key is over the limit, otherwise null. */
  check(key: string): number | null {
    const t = this.now();
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= t) {
      this.hits.set(key, { count: 1, resetAt: t + this.windowMs });
      this.prune(t);
      return null;
    }
    entry.count++;
    if (entry.count > this.limit) return Math.ceil((entry.resetAt - t) / 1000);
    return null;
  }

  /** Keeps the map from growing without bound. */
  private prune(t: number) {
    if (this.hits.size < 10_000) return;
    for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
  }
}

/** Best-effort client IP. Only trustworthy behind a proxy that sets the header. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}
