import type { RequestHandler, Response } from "express";
import { BASIC_AUTH_CHALLENGE, checkBasicAuth } from "@/shared/utils/basic-auth";
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  createSession,
  isValidSession,
  readCookie,
  type Credentials,
} from "@/shared/utils/session";

function loginRequired(res: Response) {
  res
    .status(401)
    .set("WWW-Authenticate", BASIC_AUTH_CHALLENGE)
    .json({ error: { code: "UNAUTHORIZED", message: "Login required" } });
}

/**
 * Optional login: the API holds customer PII. `null` credentials = no login.
 * Accepts HTTP Basic (the frontend's server, curl) or the login cookie (the browser).
 */
export function requireLogin(credentials: Credentials | null): RequestHandler {
  return (req, res, next) => {
    if (
      !credentials ||
      checkBasicAuth(req.headers.authorization, credentials.user, credentials.password) ||
      isValidSession(readCookie(req.headers.cookie, SESSION_COOKIE), credentials)
    ) {
      return next();
    }
    loginRequired(res);
  };
}

/**
 * GET /api/auth/check: the frontend asks this before showing a page. 401 = ask for the login;
 * 204 = fine, with a login cookie. Only Basic counts here, so a cookie can't renew itself.
 */
export function checkLogin(
  credentials: Credentials | null,
  cookie: { secure: boolean; domain?: string },
): RequestHandler {
  return (req, res) => {
    if (credentials) {
      if (!checkBasicAuth(req.headers.authorization, credentials.user, credentials.password)) return loginRequired(res);
      res.cookie(SESSION_COOKIE, createSession(credentials), {
        ...cookie,
        httpOnly: true, // not readable by scripts
        sameSite: "strict", // not sent from other sites
        maxAge: SESSION_TTL_MS,
        path: "/",
      });
    }
    res.set("Cache-Control", "no-store").status(204).end();
  };
}
