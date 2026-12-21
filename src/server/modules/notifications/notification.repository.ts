import { prisma } from "@/server/shared/db/prisma";
import type { NotifyResult } from "./notification.types";

/** Data access for IntegrationLog, plus reading the lead it reports on. */
export const notificationRepository = {
  findLead(id: string) {
    return prisma.lead.findUnique({ where: { id } });
  },

  async hasSuccessfulDelivery(leadId: string, provider: string): Promise<boolean> {
    const log = await prisma.integrationLog.findFirst({ where: { leadId, provider, success: true } });
    return log !== null;
  },

  async logAttempt(leadId: string, provider: string, result: NotifyResult) {
    await prisma.integrationLog.create({
      data: {
        leadId,
        provider,
        success: result.success,
        statusCode: result.statusCode ?? null,
        error: result.error ?? null,
        attempts: result.attempts,
      },
    });
  },
};
