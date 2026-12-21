import { NextResponse, after } from "next/server";
import { toErrorResponse } from "@/server/errors";
import { readJson } from "@/server/http";
import { analyzeLeadSafely } from "@/server/services/analysisService";
import { createLead, listLeads } from "@/server/services/leadService";
import { LeadCreateSchema, LeadListQuerySchema } from "@/server/validation/lead";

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
    after(() => analyzeLeadSafely(lead.id));
    return NextResponse.json(lead, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
