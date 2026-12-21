import { Router } from "express";
import { jsonBody } from "@/server/shared/middleware/json-body";
import { createLeadController } from "./lead.controller";
import type { LeadHooks } from "./lead.types";

/** Mounted at /api/leads. Endpoints only: the work happens in the controller and service. */
export function createLeadRouter(hooks: LeadHooks): Router {
  const controller = createLeadController(hooks);
  const router = Router();

  router.get("/", controller.list);
  router.post("/", jsonBody, controller.create);
  router.get("/stats", controller.stats); // before /:id so "stats" is not taken as an id
  router.get("/:id", controller.get);
  router.patch("/:id", jsonBody, controller.update);
  router.delete("/:id", controller.remove);

  return router;
}
