import { NextResponse, after } from "next/server";
import { toErrorResponse } from "@/server/shared/errors";
import { readJson } from "@/server/shared/http";
import { LeadUpdateSchema, deleteLead, getLead, updateLead } from "@/server/modules/leads";
import { enrichLeadInBackground } from "@/server/workflows/lead-enrichment";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json(await getLead(id));
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = LeadUpdateSchema.parse(await readJson(req));
    const { lead, messageChanged } = await updateLead(id, input);
    // A new message makes the old analysis meaningless: re-run it in the background.
    if (messageChanged) after(() => enrichLeadInBackground(lead.id));
    return NextResponse.json(lead);
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    await deleteLead(id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
