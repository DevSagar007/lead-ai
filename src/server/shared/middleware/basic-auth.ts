import type { RequestHandler } from "express";
import { BASIC_AUTH_CHALLENGE, checkBasicAuth } from "@/shared/security/basic-auth";

/** Optional login (HTTP Basic): the API holds customer PII. `null` credentials = no login. */
export function basicAuth(credentials: { user: string; password: string } | null): RequestHandler {
  return (req, res, next) => {
    if (!credentials || checkBasicAuth(req.headers.authorization, credentials.user, credentials.password)) {
      return next();
    }
    res
      .status(401)
      .set("WWW-Authenticate", BASIC_AUTH_CHALLENGE)
      .json({ error: { code: "UNAUTHORIZED", message: "Login required" } });
  };
}
