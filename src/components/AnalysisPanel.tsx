"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge } from "@/components/Badge";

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [polls, setPolls] = useState(0);

  // Analysis runs in the background after create/edit: refresh until it lands.
  useEffect(() => {
    if (props.status !== "PENDING" || polls >= MAX_POLLS) return;
    const t = setTimeout(() => {
      setPolls((n) => n + 1);
      router.refresh();
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [props.status, polls, router]);

  async function reanalyze() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${props.leadId}/analyze`, { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error?.message ?? "Request failed");
      }
      router.refresh();
    } catch {
      setError("Network error — please try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>AI analysis</h2>
        <button className="btn" onClick={reanalyze} disabled={busy || (props.status === "PENDING" && polls < MAX_POLLS)}>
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
      ) : polls >= MAX_POLLS ? (
        <p className="muted">Analysis is taking longer than expected. Try Re-analyze.</p>
      ) : (
        <p className="muted">Analysing lead…</p>
      )}
    </div>
  );
}
