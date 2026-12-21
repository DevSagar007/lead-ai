"use client";

import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { CategoryBadge } from "@/client/components/lead-badges";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/client/components/ui/card";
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
    <Card>
      <CardHeader>
        <CardTitle>AI analysis</CardTitle>
        <CardDescription>Category, summary and next step from Claude.</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={reanalyze} disabled={busy || (props.status === "PENDING" && !exhausted)}>
            <RefreshCw className={busy ? "animate-spin" : undefined} />
            {busy ? "Analysing…" : "Re-analyze"}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {props.status === "COMPLETED" ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-muted-foreground">Category</dt>
            <dd className="flex items-center gap-2">
              {props.category && <CategoryBadge category={props.category} />}
              {props.confidence !== null && (
                <span className="text-muted-foreground">{Math.round(props.confidence * 100)}% confidence</span>
              )}
            </dd>
            <dt className="text-muted-foreground">Summary</dt>
            <dd>{props.summary}</dd>
            <dt className="text-muted-foreground">Next action</dt>
            <dd className="font-medium">{props.nextAction}</dd>
            {props.reasoning && (
              <>
                <dt className="text-muted-foreground">Why</dt>
                <dd className="text-muted-foreground">{props.reasoning}</dd>
              </>
            )}
            {props.analyzedAt && (
              <>
                <dt className="text-muted-foreground">Analysed</dt>
                <dd className="text-muted-foreground">{new Date(props.analyzedAt).toLocaleString()}</dd>
              </>
            )}
          </dl>
        ) : props.status === "FAILED" ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>Analysis unavailable: {props.error ?? "unknown error"}</AlertDescription>
          </Alert>
        ) : exhausted ? (
          <p className="text-sm text-muted-foreground">Analysis is taking longer than expected. Try Re-analyze.</p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Analysing lead…
          </p>
        )}
      </CardContent>
    </Card>
  );
}
