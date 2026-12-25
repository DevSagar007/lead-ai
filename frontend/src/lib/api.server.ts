import "server-only";
import { headers } from "next/headers";
import { API_URL } from "./api";

type BackendResult<T> = { ok: true; data: T } | { ok: false; status: number };

export async function backendGet<T>(path: string): Promise<BackendResult<T>> {
  const authorization = (await headers()).get("authorization");
  const res = await fetch(`${API_URL}${path}`, {
    headers: authorization ? { authorization } : undefined,
  });
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, data: (await res.json()) as T };
}

export class BackendError extends Error {
  constructor(public status: number, path: string) {
    super(`API request failed: GET ${path} → ${status}`);
  }
}
