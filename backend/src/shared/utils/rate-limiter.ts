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
