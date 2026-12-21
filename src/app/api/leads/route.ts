import { NextResponse, after } from "next/server";
import { toErrorResponse } from "@/server/shared/errors";
import { readJson } from "@/server/shared/http";
import { LeadCreateSchema, LeadListQuerySchema, createLead, listLeads } from "@/server/modules/leads";
import { enrichLeadInBackground } from "@/server/workflows/lead-enrichment";

// GET /api/leads?status=&category=&q=&page=&pageSize=
export async function GET(req: Request) {
  try {
    const params = Object.fromEntries(new URL(req.url).searchParams);
    const query = LeadListQuerySchema.parse(params);
    return NextResponse.json(await listLeads(query));
  } catch (err) {
    return toErrorResponse(err);
  }
}

// POST /api/leads
export async function POST(req: Request) {
  try {
    const input = LeadCreateSchema.parse(await readJson(req));
    const lead = await createLead(input);
    // The lead is saved first; AI analysis runs after the response is sent,
    // so a slow or failing AI provider never delays or loses a lead.
    after(() => enrichLeadInBackground(lead.id));
    return NextResponse.json(lead, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
