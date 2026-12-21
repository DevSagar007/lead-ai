import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Flame, Snowflake, Sun, Users } from "lucide-react";
import type { LeadPageDto, LeadStatsDto } from "@/shared/leads/api-types";
import { AnalysisBadge, StatusBadge } from "@/client/components/lead-badges";
import { Button } from "@/client/components/ui/button";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { LeadFilters } from "@/client/features/leads/LeadFilters";
import { BackendError, backendGet } from "./_lib/backend";

// The heading renders instantly; DB-backed parts stream in (required by cacheComponents).
export default function LeadsPage({ searchParams }: PageProps<"/">) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Leads</h1>
        <p className="text-sm text-muted-foreground">
          Every lead is scored by AI as Hot, Warm or Cold. Hottest first.
        </p>
      </div>

      <Suspense fallback={<StatsSkeleton />}>
        <Stats />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <LeadsList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const CARDS = [
  { key: "total", label: "Total leads", icon: Users, hint: "All leads in the pipeline" },
  { key: "hot", label: "Hot", icon: Flame, hint: "Ready to buy: follow up today" },
  { key: "warm", label: "Warm", icon: Sun, hint: "Interested, needs nurturing" },
  { key: "cold", label: "Cold", icon: Snowflake, hint: "No clear buying intent" },
] as const;

async function Stats() {
  const res = await backendGet<LeadStatsDto>("/api/leads/stats");
  if (!res.ok) throw new BackendError(res.status, "/api/leads/stats");
  const stats = res.data;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {CARDS.map((card) => (
        <div key={card.key} className="rounded-xl border bg-card p-4 text-card-foreground shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{card.label}</span>
            <card.icon className="size-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums">{stats[card.key]}</div>
          <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
        </div>
      ))}
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {CARDS.map((c) => (
        <Skeleton key={c.key} className="h-[104px] rounded-xl" />
      ))}
    </div>
  );
}

const LIST_PARAMS = ["status", "category", "q", "page", "pageSize"] as const;

async function LeadsList({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const raw = await searchParams;
  // Pass the known filters on; the API validates them.
  const params = new URLSearchParams();
  for (const key of LIST_PARAMS) {
    const value = raw[key];
    const last = Array.isArray(value) ? value.at(-1) : value;
    if (last) params.set(key, last);
  }

  let res = await backendGet<LeadPageDto>(`/api/leads?${params}`);
  let filters = Object.fromEntries(params) as { q?: string; status?: string; category?: string };
  // Bad query params fall back to defaults instead of crashing the page (the API answers 400).
  if (!res.ok && res.status === 400) {
    res = await backendGet<LeadPageDto>("/api/leads");
    filters = {};
  }
  if (!res.ok) throw new BackendError(res.status, "/api/leads");
  const result = res.data;
  const query = { ...filters, page: result.page };

  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (query.status) p.set("status", query.status);
    if (query.category) p.set("category", query.category);
    if (query.q) p.set("q", query.q);
    p.set("page", String(page));
    return `/?${p}`;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* key: reset the filter inputs when the URL changes (e.g. sidebar "Hot leads" link) */}
      <LeadFilters key={JSON.stringify(query)} q={query.q} status={query.status} category={query.category} />

      <div className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs">
        {result.items.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            No leads found.{" "}
            <Link href="/leads/new" className="font-medium text-foreground underline underline-offset-4">
              Create the first one
            </Link>
            .
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Name</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-4">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell className="pl-4">
                    <Link href={`/leads/${lead.id}`} className="font-medium hover:underline">
                      {lead.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">{lead.email}</div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{lead.company ?? "—"}</TableCell>
                  <TableCell>
                    <AnalysisBadge category={lead.category} analysisStatus={lead.analysisStatus} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={lead.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-muted-foreground">{new Date(lead.createdAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="flex items-center justify-between border-t px-4 py-3">
          <span className="text-sm text-muted-foreground">
            Page {result.page} of {result.totalPages} · {result.total} leads
          </span>
          <div className="flex gap-2">
            {query.page > 1 && (
              <Button variant="outline" size="sm" render={<Link href={pageHref(query.page - 1)} />} nativeButton={false}>
                <ChevronLeft /> Prev
              </Button>
            )}
            {query.page < result.totalPages && (
              <Button variant="outline" size="sm" render={<Link href={pageHref(query.page + 1)} />} nativeButton={false}>
                Next <ChevronRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
