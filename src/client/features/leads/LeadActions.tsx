"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { canTransition } from "@/shared/leads/rules";
import { LEAD_STATUSES, type LeadStatusValue } from "@/shared/leads/types";
import { AlertCircle, Pencil, Trash2 } from "lucide-react";
import { useApiAction } from "@/client/hooks/useApiAction";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Label } from "@/client/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";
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
    <Card>
      <CardHeader>
        <CardTitle>{editing ? "Edit lead" : "Actions"}</CardTitle>
        <CardDescription>
          {editing ? "Changing the message re-runs the AI analysis." : "Status moves forward only; Closed is final."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {editing ? (
          <LeadForm leadId={id} initial={formValues} onDone={() => setEditing(false)} />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="status">Status</Label>
            <Select
              items={allowed.map((s) => ({ value: s, label: s }))}
              value={status}
              disabled={busy || allowed.length <= 1}
              onValueChange={(v) => {
                if (v && v !== status) changeStatus(String(v));
              }}
            >
              <SelectTrigger id="status" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowed.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => setEditing(true)} disabled={busy}>
              <Pencil /> Edit
            </Button>
            <Button variant="destructive" onClick={remove} disabled={busy}>
              <Trash2 /> Delete
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
