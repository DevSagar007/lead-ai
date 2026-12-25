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

// Only Basic counts here, so a login cookie can't renew itself.
export function checkLogin(
  credentials: Credentials | null,
  cookie: { secure: boolean; domain?: string },
): RequestHandler {
  return (req, res) => {
    if (credentials) {
      if (!checkBasicAuth(req.headers.authorization, credentials.user, credentials.password)) return loginRequired(res);
      res.cookie(SESSION_COOKIE, createSession(credentials), {
        ...cookie,
        httpOnly: true,
        sameSite: "strict",
        maxAge: SESSION_TTL_MS,
        path: "/",
      });
    }
    res.set("Cache-Control", "no-store").status(204).end();
  };
}
