import type { RequestHandler } from "express";
import type { RateLimiter } from "@/server/shared/utils/rate-limiter";
import { clientIp } from "@/server/shared/utils/request";

/** Per-IP limit on one group of endpoints. 429 + Retry-After when exceeded. */
export function rateLimit(limiter: RateLimiter): RequestHandler {
  return (req, res, next) => {
    const wait = limiter.check(clientIp(req.headers, req.socket.remoteAddress));
    if (wait === null) return next();
    res
      .status(429)
      .set("Retry-After", String(wait))
      .json({ error: { code: "RATE_LIMITED", message: "Too many requests — try again shortly" } });
  };
}
