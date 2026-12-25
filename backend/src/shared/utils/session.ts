import { createHmac } from "node:crypto";
import { safeEqual } from "./basic-auth";

// Stateless cookie "<expiry>.<HMAC>", keyed by the login: changing the password revokes it.
export type Credentials = { user: string; password: string };

export const SESSION_COOKIE = "lead_session";
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const sign = (expires: string, { user, password }: Credentials) =>
  createHmac("sha256", JSON.stringify([user, password])).update(expires).digest("hex");

export function createSession(credentials: Credentials, now = Date.now()): string {
  const expires = String(now + SESSION_TTL_MS);
  return `${expires}.${sign(expires, credentials)}`;
}

export function isValidSession(token: string | undefined, credentials: Credentials, now = Date.now()): boolean {
  const [expires, signature, ...rest] = token?.split(".") ?? [];
  if (!expires || !signature || rest.length > 0) return false;
  return safeEqual(signature, sign(expires, credentials)) && Number(expires) > now;
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  const pair = header?.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${name}=`));
  return pair?.slice(name.length + 1);
}
