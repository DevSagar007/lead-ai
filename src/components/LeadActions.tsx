"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { canTransition } from "@/server/modules/leads/rules";
import { LEAD_STATUSES, type LeadStatusValue } from "@/server/modules/leads/types";
import { LeadForm, type LeadFormValues } from "@/components/LeadForm";

type Props = { lead: LeadFormValues & { id: string; status: LeadStatusValue } };

export function LeadActions({ lead }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Same rule the server enforces — the UI only offers valid moves.
  const allowed = LEAD_STATUSES.filter((s) => canTransition(lead.status, s));

  async function call(method: "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error?.message ?? "Request failed");
        return false;
      }
      return true;
    } catch {
      setError("Network error — please try again");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(status: string) {
    if (await call("PATCH", { status })) router.refresh();
  }

  async function remove() {
    if (!confirm(`Delete lead "${lead.name}"? This cannot be undone.`)) return;
    if (await call("DELETE")) {
      router.push("/");
      router.refresh();
    }
  }

  const { id, status, ...formValues } = lead;

  return (
    <div className="card">
      <h2>Actions</h2>
      {error && <div className="alert" style={{ marginBottom: 12 }}>{error}</div>}
      {editing ? (
        <LeadForm leadId={id} initial={formValues} onDone={() => setEditing(false)} />
      ) : (
        <div className="row">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            value={status}
            disabled={busy || allowed.length <= 1}
            onChange={(e) => changeStatus(e.target.value)}
          >
            {allowed.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <button className="btn" onClick={() => setEditing(true)} disabled={busy}>
            Edit
          </button>
          <button className="btn btn-danger" onClick={remove} disabled={busy}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
