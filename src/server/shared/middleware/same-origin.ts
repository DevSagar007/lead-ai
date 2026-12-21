import type { RequestHandler } from "express";
import { isAllowedOrigin } from "@/server/shared/utils/request";

const MUTATING = new Set(["POST", "PATCH", "PUT", "DELETE"]);

/** CSRF: refuse cross-site writes. Reads are not checked (same as before). */
export function sameOrigin(allowedOrigins: string[]): RequestHandler {
  return (req, res, next) => {
    if (!MUTATING.has(req.method)) return next();
    if (isAllowedOrigin(req.headers.origin, req.headers.host, allowedOrigins)) return next();
    res.status(403).json({ error: { code: "FORBIDDEN", message: "Cross-origin request blocked" } });
  };
}
