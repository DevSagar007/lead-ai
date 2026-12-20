import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { AppError } from "@/server/errors";
import { getLead } from "@/server/services/leadService";
import { Badge } from "@/components/Badge";
import { LeadActions } from "@/components/LeadActions";

type Params = PageProps<"/leads/[id]">["params"];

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

      <div className="card">
        <h2>AI analysis</h2>
        {lead.analysisStatus === "COMPLETED" ? (
          <div className="grid2">
            <span className="muted">Category</span><span>{lead.category && <Badge value={lead.category} />}</span>
            <span className="muted">Summary</span><span>{lead.aiSummary}</span>
            <span className="muted">Next action</span><span>{lead.aiNextAction}</span>
          </div>
        ) : lead.analysisStatus === "FAILED" ? (
          <p className="alert">Analysis unavailable: {lead.analysisError ?? "unknown error"}</p>
        ) : (
          <p className="muted">Analysis pending.</p>
        )}
      </div>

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
