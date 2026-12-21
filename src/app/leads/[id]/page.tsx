import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { AppError } from "@/server/shared/errors";
import { getLead } from "@/server/modules/leads";
import { Badge } from "@/client/components/Badge";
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
    <Suspense fallback={<p className="muted">Loading lead…</p>}>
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
    <>
      <p><Link href="/">← All leads</Link></p>
      <div className="row" style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>{lead.name}</h1>
        <Badge value={lead.status} />
        {lead.category && <Badge value={lead.category} />}
      </div>

      <div className="card">
        <h2>Contact</h2>
        <div className="grid2">
          <span className="muted">Email</span><span>{lead.email}</span>
          <span className="muted">Phone</span><span>{lead.phone ?? "—"}</span>
          <span className="muted">Company</span><span>{lead.company ?? "—"}</span>
          <span className="muted">Created</span><span>{lead.createdAt.toLocaleString()}</span>
        </div>
      </div>

      <div className="card">
        <h2>Message</h2>
        <p className="pre">{lead.message}</p>
      </div>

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
    </>
  );
}
