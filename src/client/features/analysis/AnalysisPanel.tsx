"use client";

import { useRouter } from "next/navigation";
import { Badge } from "@/client/components/Badge";
import { useApiAction } from "@/client/hooks/useApiAction";
import { useRefreshWhile } from "@/client/hooks/useRefreshWhile";

type Props = {
  leadId: string;
  status: "PENDING" | "COMPLETED" | "FAILED";
  error: string | null;
  category: string | null;
  summary: string | null;
  nextAction: string | null;
  reasoning: string | null;
  confidence: number | null;
  analyzedAt: string | null;
};

const POLL_MS = 2000;
const MAX_POLLS = 20; // ~40s, longer than the AI timeout

export function AnalysisPanel(props: Props) {
  const router = useRouter();
  const { busy, error, run } = useApiAction();

  // Analysis runs in the background after create/edit: refresh until it lands.
  const { exhausted } = useRefreshWhile(props.status === "PENDING", { intervalMs: POLL_MS, maxPolls: MAX_POLLS });

  async function reanalyze() {
    // Refresh on success and on API errors (the failure is stored on the lead), not on network errors.
    if (await run(`/api/leads/${props.leadId}/analyze`, { method: "POST" })) router.refresh();
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>AI analysis</h2>
        <button className="btn" onClick={reanalyze} disabled={busy || (props.status === "PENDING" && !exhausted)}>
          {busy ? "Analysing…" : "Re-analyze"}
        </button>
      </div>

      {error && <div className="alert" style={{ marginBottom: 12 }}>{error}</div>}

      {props.status === "COMPLETED" ? (
        <div className="grid2">
          <span className="muted">Category</span>
          <span>
            {props.category && <Badge value={props.category} />}
            {props.confidence !== null && (
              <span className="muted"> · {Math.round(props.confidence * 100)}% confidence</span>
            )}
          </span>
          <span className="muted">Summary</span>
          <span>{props.summary}</span>
          <span className="muted">Next action</span>
          <span><strong>{props.nextAction}</strong></span>
          {props.reasoning && (
            <>
              <span className="muted">Why</span>
              <span className="muted">{props.reasoning}</span>
            </>
          )}
          {props.analyzedAt && (
            <>
              <span className="muted">Analysed</span>
              <span className="muted">{new Date(props.analyzedAt).toLocaleString()}</span>
            </>
          )}
        </div>
      ) : props.status === "FAILED" ? (
        <p className="alert">Analysis unavailable: {props.error ?? "unknown error"}</p>
      ) : exhausted ? (
        <p className="muted">Analysis is taking longer than expected. Try Re-analyze.</p>
      ) : (
        <p className="muted">Analysing lead…</p>
      )}
    </div>
  );
}
