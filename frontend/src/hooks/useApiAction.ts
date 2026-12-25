import { useState } from "react";
import { NETWORK_ERROR, REQUEST_FAILED, apiRequest, type ApiResult } from "@/lib/api";

export function useApiAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T = unknown>(
    path: string,
    init?: Parameters<typeof apiRequest>[1],
  ): Promise<ApiResult<T> | null> {
    setBusy(true);
    setError(null);
    try {
      const result = await apiRequest<T>(path, init);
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
