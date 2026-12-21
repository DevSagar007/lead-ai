import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { AppError } from "@/server/shared/errors";
import { getLead } from "@/server/modules/leads";
import { ArrowLeft } from "lucide-react";
import { CategoryBadge, StatusBadge } from "@/client/components/lead-badges";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Skeleton } from "@/client/components/ui/skeleton";
import { LeadActions } from "@/client/features/leads/LeadActions";
import { AnalysisPanel } from "@/client/features/analysis/AnalysisPanel";
import { LeadAnalysisSchema } from "@/server/modules/analysis";
import { IntegrationPanel } from "@/client/features/notifications/IntegrationPanel";
import { slackConfigured } from "@/server/modules/notifications";

type Params = PageProps<"/leads/[id]">["params"];

/** aiRaw is our own validated JSON, but parse defensively anyway. */
function parseRaw(aiRaw: string | null) {
  if (!aiRaw) return null;
  try {
    const parsed = LeadAnalysisSchema.safeParse(JSON.parse(aiRaw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export default function LeadDetailPage({ params }: PageProps<"/leads/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <LeadDetail params={params} />
    </Suspense>
  );
}

async function LeadDetail({ params }: { params: Params }) {
  const { id } = await params;
  let lead;
  try {
    lead = await getLead(id);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
    throw err;
  }
  const raw = parseRaw(lead.aiRaw);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Button variant="ghost" size="sm" className="-ml-2 w-fit" render={<Link href="/" />} nativeButton={false}>
          <ArrowLeft /> All leads
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{lead.name}</h1>
          <StatusBadge status={lead.status} />
          {lead.category && <CategoryBadge category={lead.category} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Contact</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[6rem_1fr] gap-3 text-sm">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="break-all">{lead.email}</dd>
                <dt className="text-muted-foreground">Phone</dt>
                <dd>{lead.phone ?? "—"}</dd>
                <dt className="text-muted-foreground">Company</dt>
                <dd>{lead.company ?? "—"}</dd>
                <dt className="text-muted-foreground">Created</dt>
                <dd>{lead.createdAt.toLocaleString()}</dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Message</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm whitespace-pre-wrap">{lead.message}</p>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <AnalysisPanel
            leadId={lead.id}
            status={lead.analysisStatus}
            error={lead.analysisError}
            category={lead.category}
            summary={lead.aiSummary}
            nextAction={lead.aiNextAction}
            reasoning={raw?.reasoning ?? null}
            confidence={raw?.confidence ?? null}
            analyzedAt={lead.analyzedAt?.toISOString() ?? null}
          />

          <IntegrationPanel
            leadId={lead.id}
            isHot={lead.category === "HOT"}
            configured={slackConfigured()}
            logs={lead.integrationLogs.map((l) => ({
              id: l.id,
              success: l.success,
              statusCode: l.statusCode,
              error: l.error,
              attempts: l.attempts,
              createdAt: l.createdAt.toISOString(),
            }))}
          />

          <LeadActions
            lead={{
              id: lead.id,
              status: lead.status,
              name: lead.name,
              email: lead.email,
              phone: lead.phone ?? "",
              company: lead.company ?? "",
              message: lead.message,
            }}
          />
        </div>
      </div>
    </div>
  );
}
