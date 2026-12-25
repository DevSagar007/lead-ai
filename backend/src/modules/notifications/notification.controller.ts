import type { Request, Response } from "express";
import * as notificationService from "./notification.service";

export const notificationController = {
  async notify(req: Request<{ id: string }>, res: Response) {
    res.json(await notificationService.notifyHotLead(req.params.id));
  },

  status(_req: Request, res: Response) {
    res.json(notificationService.getNotificationStatus());
  },
};
