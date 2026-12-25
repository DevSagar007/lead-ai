import type { Request, Response } from "express";
import { getLead } from "@/modules/leads";
import type { AnalysisHooks } from "./analysis.types";

export function createAnalysisController(hooks: AnalysisHooks) {
  return {
    async analyze(req: Request<{ id: string }>, res: Response) {
      const outcome = await hooks.runAnalysis(req.params.id);
      const lead = await getLead(req.params.id);
      res.json({ outcome, lead });
    },
  };
}
