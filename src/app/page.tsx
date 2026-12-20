import Link from "next/link";
import { Suspense } from "react";
import { listLeads } from "@/server/services/leadService";
import {
  LEAD_CATEGORIES,
  LEAD_STATUSES,
  LeadListQuerySchema,
} from "@/server/validation/lead";
import { Badge } from "@/components/Badge";

// The shell renders instantly; the DB-backed list streams in (required by cacheComponents).
export default function LeadsPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="muted">Loading leads…</p>}>
      <LeadsList searchParams={searchParams} />
    </Suspense>
  );
}

async function LeadsList({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const raw = await searchParams;
  // Bad query params fall back to defaults instead of crashing the page.
  const parsed = LeadListQuerySchema.safeParse(raw);
  const query = parsed.success ? parsed.data : LeadListQuerySchema.parse({});
  const result = await listLeads(query);

  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (query.status) p.set("status", query.status);
    if (query.category) p.set("category", query.category);
    if (query.q) p.set("q", query.q);
    p.set("page", String(page));
    return `/?${p}`;
  };

  return (
    <>
      <h1>Leads</h1>

      <form className="filters" method="get">
        <input name="q" placeholder="Search name, email, company" defaultValue={query.q ?? ""} />
        <select name="status" defaultValue={query.status ?? ""}>
          <option value="">All statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select name="category" defaultValue={query.category ?? ""}>
          <option value="">All categories</option>
          {LEAD_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <button className="btn" type="submit">Filter</button>
        <Link className="btn" href="/">Reset</Link>
      </form>

      <div className="card">
        {result.items.length === 0 ? (
          <p className="muted">
            No leads found. <Link href="/leads/new">Create the first one</Link>.
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Company</th>
                <th>Category</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((lead) => (
                <tr key={lead.id}>
                  <td>
                    <Link href={`/leads/${lead.id}`}>{lead.name}</Link>
                    <div className="muted">{lead.email}</div>
                  </td>
                  <td>{lead.company ?? "—"}</td>
                  <td>
                    {lead.category ? (
                      <Badge value={lead.category} />
                    ) : (
                      <span className="muted">{lead.analysisStatus.toLowerCase()}</span>
                    )}
                  </td>
                  <td><Badge value={lead.status} /></td>
                  <td className="muted">{lead.createdAt.toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="pager">
          {query.page > 1 && <Link href={pageHref(query.page - 1)}>← Prev</Link>}
          <span className="muted">
            Page {result.page} of {result.totalPages} · {result.total} leads
          </span>
          {query.page < result.totalPages && <Link href={pageHref(query.page + 1)}>Next →</Link>}
        </div>
      </div>
    </>
  );
}
