export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

type ApiErrorDetail = { path?: string; field?: string; message?: string };

type ApiError = {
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

export async function apiRequest<T = unknown>(
  path: string,
  { method = "GET", body }: { method?: Method; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const res = await fetch(API_URL + path, {
    method,
    credentials: "include",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (res.ok) return { ok: true, status: res.status, data: data as T };
  return { ok: false, status: res.status, error: (data as { error?: ApiError } | null)?.error ?? null };
}
