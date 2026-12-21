import { Router } from "express";
import { createAnalysisController } from "./analysis.controller";
import type { AnalysisHooks } from "./analysis.types";

/** Mounted at /api. */
export function createAnalysisRouter(hooks: AnalysisHooks): Router {
  const controller = createAnalysisController(hooks);
  const router = Router();
  router.post("/leads/:id/analyze", controller.analyze);
  return router;
}
