/**
 * Browser-side calls to our own JSON API. The server is the source of truth for validation;
 * this only sends the request and returns the server's error body in a typed shape.
 */

export type ApiErrorDetail = { path?: string; field?: string; message?: string };

export type ApiError = {
  code: string;
  message: string;
  details?: ApiErrorDetail[] | { field?: string };
};

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: ApiError | null };

export const NETWORK_ERROR = "Network error — please try again";
export const REQUEST_FAILED = "Request failed";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

/**
 * Sends a request and parses the JSON body (null for empty bodies such as 204).
 * Never throws for HTTP errors; throws only when the network fails.
 */
export async function apiRequest<T = unknown>(
  url: string,
  { method = "GET", body }: { method?: Method; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (res.ok) return { ok: true, status: res.status, data: data as T };
  return { ok: false, status: res.status, error: (data as { error?: ApiError } | null)?.error ?? null };
}
