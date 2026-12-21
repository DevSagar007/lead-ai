"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Send } from "lucide-react";
import { useApiAction } from "@/client/hooks/useApiAction";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";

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
    <Card>
      <CardHeader>
        <CardTitle>Slack notification</CardTitle>
        <CardDescription>HOT leads are posted to the sales channel once.</CardDescription>
        {isHot && configured && !sent && (
          <CardAction>
            <Button variant="outline" size="sm" onClick={retry} disabled={busy}>
              <Send />
              {busy ? "Sending…" : logs.length ? "Retry" : "Send now"}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {message && <p className="text-muted-foreground">{message}</p>}

        {!configured ? (
          <p className="text-muted-foreground">
            Slack is not configured (set SLACK_BOT_TOKEN and SLACK_CHANNEL_ID). Leads are still saved and analysed.
          </p>
        ) : !isHot ? (
          <p className="text-muted-foreground">Only HOT leads are posted to the sales channel.</p>
        ) : logs.length === 0 ? (
          <p className="text-muted-foreground">Not sent yet.</p>
        ) : null}

        {logs.length > 0 && (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-3">When</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead className="pr-3 text-right">Attempts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="pl-3 text-muted-foreground">{new Date(l.createdAt).toLocaleString()}</TableCell>
                    <TableCell>
                      {l.success ? (
                        <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">sent ✓</Badge>
                      ) : (
                        <span className="text-destructive">
                          failed: {l.error ?? "unknown"}
                          {l.statusCode ? ` (HTTP ${l.statusCode})` : ""}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="pr-3 text-right tabular-nums">{l.attempts}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
