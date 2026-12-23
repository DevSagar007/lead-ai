import type { RequestHandler } from "express";
import type { RateLimiter } from "@/shared/utils/rate-limiter";

/**
 * Per-IP limit on one group of endpoints. 429 + Retry-After when exceeded.
 * req.ip is the connecting address, or X-Forwarded-For only behind TRUST_PROXY proxies.
 */
export function rateLimit(limiter: RateLimiter): RequestHandler {
  return (req, res, next) => {
    const wait = limiter.check(req.ip ?? "unknown");
    if (wait === null) return next();
    res
      .status(429)
      .set("Retry-After", String(wait))
      .json({ error: { code: "RATE_LIMITED", message: "Too many requests — try again shortly" } });
  };
}
