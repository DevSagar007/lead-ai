"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { canTransition } from "@/shared/leads/rules";
import { LEAD_STATUSES, type LeadStatusValue } from "@/shared/leads/types";
import { useApiAction } from "@/client/hooks/useApiAction";
import { LeadForm, type LeadFormValues } from "./LeadForm";

type Props = { lead: LeadFormValues & { id: string; status: LeadStatusValue } };

export function LeadActions({ lead }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const { busy, error, run } = useApiAction();

  // Same rule the server enforces — the UI only offers valid moves.
  const allowed = LEAD_STATUSES.filter((s) => canTransition(lead.status, s));

  async function call(method: "PATCH" | "DELETE", body?: unknown) {
    const result = await run(`/api/leads/${lead.id}`, { method, body });
    return Boolean(result?.ok);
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
