import { NextResponse } from "next/server";
import { toErrorResponse } from "@/server/errors";
import { analyzeLead } from "@/server/services/analysisService";
import { getLead } from "@/server/services/leadService";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/leads/:id/analyze — manual (re-)run, waits for the result.
// AI failures come back as 200 with outcome FAILED: the request itself worked,
// and the failure reason is stored on the lead for the UI.
export async function POST(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const outcome = await analyzeLead(id);
    const lead = await getLead(id);
    return NextResponse.json({ outcome, lead });
  } catch (err) {
    return toErrorResponse(err);
  }
}
