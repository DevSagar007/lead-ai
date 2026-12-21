import { Router } from "express";
import { notificationController } from "./notification.controller";

/** Mounted at /api. */
export function createNotificationRouter(): Router {
  const router = Router();
  router.post("/leads/:id/notify", notificationController.notify);
  router.get("/notifications/status", notificationController.status);
  return router;
}
