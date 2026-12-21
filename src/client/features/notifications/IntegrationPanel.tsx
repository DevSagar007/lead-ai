"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApiAction } from "@/client/hooks/useApiAction";

type Log = {
  id: string;
  success: boolean;
  statusCode: number | null;
  error: string | null;
  attempts: number;
  createdAt: string;
};

type Props = {
  leadId: string;
  isHot: boolean;
  configured: boolean;
  logs: Log[];
};

const SKIP_MESSAGES: Record<string, string> = {
  NOT_HOT: "Only HOT leads are sent to Slack.",
  ALREADY_SENT: "Already sent to Slack.",
  NOT_CONFIGURED: "Slack is not configured.",
};

export function IntegrationPanel({ leadId, isHot, configured, logs }: Props) {
  const router = useRouter();
  const { busy, error, run } = useApiAction();
  const [info, setInfo] = useState<string | null>(null);
  const message = error ?? info;

  const sent = logs.some((l) => l.success);

  async function retry() {
    setInfo(null);
    const result = await run<{ status: string; reason?: string }>(`/api/leads/${leadId}/notify`, { method: "POST" });
    if (!result) return;
    if (result.ok && result.data?.status === "SKIPPED") {
      setInfo(SKIP_MESSAGES[result.data.reason ?? ""] ?? "Skipped");
    }
    router.refresh();
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Slack notification</h2>
        {isHot && configured && !sent && (
          <button className="btn" onClick={retry} disabled={busy}>
            {busy ? "Sending…" : logs.length ? "Retry" : "Send now"}
          </button>
        )}
      </div>

      {message && <p className="muted">{message}</p>}

      {!configured ? (
        <p className="muted">
          Slack is not configured (set SLACK_BOT_TOKEN and SLACK_CHANNEL_ID). Leads are still saved and analysed.
        </p>
      ) : !isHot ? (
        <p className="muted">Only HOT leads are posted to the sales channel.</p>
      ) : logs.length === 0 ? (
        <p className="muted">Not sent yet.</p>
      ) : null}

      {logs.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Result</th>
              <th>Attempts</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="muted">{new Date(l.createdAt).toLocaleString()}</td>
                <td>
                  {l.success ? (
                    <span className="badge badge-ok">sent ✓</span>
                  ) : (
                    <span className="field-error">
                      failed: {l.error ?? "unknown"}
                      {l.statusCode ? ` (HTTP ${l.statusCode})` : ""}
                    </span>
                  )}
                </td>
                <td>{l.attempts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
