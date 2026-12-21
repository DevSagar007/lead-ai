import type { Request, Response } from "express";
import { getLead } from "@/server/modules/leads";
import type { AnalysisHooks } from "./analysis.types";

export function createAnalysisController(hooks: AnalysisHooks) {
  return {
    // POST /api/leads/:id/analyze — manual (re-)run, waits for the result.
    // AI failures come back as 200 with outcome FAILED: the request itself worked,
    // and the failure reason is stored on the lead for the UI.
    async analyze(req: Request<{ id: string }>, res: Response) {
      const outcome = await hooks.runAnalysis(req.params.id);
      const lead = await getLead(req.params.id);
      res.json({ outcome, lead });
    },
  };
}
