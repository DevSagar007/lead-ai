import { NextResponse } from "next/server";
import { toErrorResponse } from "@/server/errors";
import { readJson } from "@/server/http";
import { deleteLead, getLead, updateLead } from "@/server/services/leadService";
import { LeadUpdateSchema } from "@/server/validation/lead";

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
    const { lead } = await updateLead(id, input);
    // Phase 2: re-run AI analysis when the message changed.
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
