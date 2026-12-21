import { NextResponse } from "next/server";
import { toErrorResponse } from "@/server/errors";
import { notifyHotLead } from "@/server/services/notificationService";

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
