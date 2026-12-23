import "server-only";
import { headers } from "next/headers";
import { API_URL } from "./api";

/**
 * Calls to the backend API while Next.js renders a page (the browser uses lib/api.ts).
 * The visitor's login header is forwarded, so the API applies the same access rule.
 */

export type BackendResult<T> = { ok: true; data: T } | { ok: false; status: number };

export async function backendGet<T>(path: string): Promise<BackendResult<T>> {
  const authorization = (await headers()).get("authorization");
  const res = await fetch(`${API_URL}${path}`, {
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
