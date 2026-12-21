import "server-only";
import { headers } from "next/headers";

/**
 * Server-side calls from Next.js pages to the Express API (the browser instead calls
 * /api/*, which next.config.ts rewrites to the same API).
 * The visitor's login header is forwarded, so the API applies the same access rule.
 */

const API_BASE_URL = (process.env.API_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");

export type BackendResult<T> = { ok: true; data: T } | { ok: false; status: number };

export async function backendGet<T>(path: string): Promise<BackendResult<T>> {
  const authorization = (await headers()).get("authorization");
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: authorization ? { authorization } : undefined,
  });
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, data: (await res.json()) as T };
}

/** For results the page can't render without: anything but 404 becomes an error page. */
export class BackendError extends Error {
  constructor(public status: number, path: string) {
    super(`API request failed: GET ${path} → ${status}`);
  }
}
