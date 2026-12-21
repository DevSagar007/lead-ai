import { useState } from "react";
import { NETWORK_ERROR, REQUEST_FAILED, apiRequest, type ApiResult } from "@/client/lib/api";

/**
 * State for a button that calls the API: `busy` while the request runs, `error` with the
 * server's message (or a network error). `run` returns the result, or null if the network failed.
 */
export function useApiAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T = unknown>(
    url: string,
    init?: Parameters<typeof apiRequest>[1],
  ): Promise<ApiResult<T> | null> {
    setBusy(true);
    setError(null);
    try {
      const result = await apiRequest<T>(url, init);
      if (!result.ok) setError(result.error?.message ?? REQUEST_FAILED);
      return result;
    } catch {
      setError(NETWORK_ERROR);
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}
