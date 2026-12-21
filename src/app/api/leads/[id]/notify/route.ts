import { NextResponse } from "next/server";
import { toErrorResponse } from "@/server/shared/errors";
import { notifyHotLead } from "@/server/modules/notifications";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/leads/:id/notify — manual retry of the Slack notification for a HOT lead.
// Slack failures return 200 with status FAILED (the attempt is logged on the lead).
export async function POST(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json(await notifyHotLead(id));
  } catch (err) {
    return toErrorResponse(err);
  }
}
