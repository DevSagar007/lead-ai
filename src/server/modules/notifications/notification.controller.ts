import type { Request, Response } from "express";
import * as notificationService from "./notification.service";

export const notificationController = {
  // POST /api/leads/:id/notify — manual retry of the Slack notification for a HOT lead.
  // Slack failures return 200 with status FAILED (the attempt is logged on the lead).
  async notify(req: Request<{ id: string }>, res: Response) {
    res.json(await notificationService.notifyHotLead(req.params.id));
  },

  // GET /api/notifications/status — is Slack set up? (no secrets, just a flag for the UI)
  status(_req: Request, res: Response) {
    res.json(notificationService.getNotificationStatus());
  },
};
