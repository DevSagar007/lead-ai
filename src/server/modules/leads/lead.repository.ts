import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/shared/db/prisma";
import type { LeadCreateInput, LeadListQuery } from "./lead.validation";

/** Data access for leads. No business rules here: only queries. */

function whereFor(query: LeadListQuery): Prisma.LeadWhereInput {
  return {
    status: query.status,
    category: query.category,
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q } },
            { email: { contains: query.q } },
            { company: { contains: query.q } },
          ],
        }
      : {}),
  };
}

export const leadRepository = {
  create(data: LeadCreateInput) {
    return prisma.lead.create({ data });
  },

  async findPage(query: LeadListQuery) {
    const where = whereFor(query);
    const [items, total] = await prisma.$transaction([
      prisma.lead.findMany({
        where,
        // Hottest first, then newest. Rank is denormalised so this stays a DB sort.
        orderBy: [{ categoryRank: "desc" }, { createdAt: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.lead.count({ where }),
    ]);
    return { items, total };
  },

  findById(id: string) {
    return prisma.lead.findUnique({ where: { id } });
  },

  findByIdWithLogs(id: string) {
    return prisma.lead.findUnique({
      where: { id },
      include: { integrationLogs: { orderBy: { createdAt: "desc" }, take: 10 } },
    });
  },

  update(id: string, data: Prisma.LeadUpdateInput) {
    return prisma.lead.update({ where: { id }, data });
  },

  delete(id: string) {
    return prisma.lead.delete({ where: { id } });
  },

  async countByCategory() {
    const [total, hot, warm, cold] = await prisma.$transaction([
      prisma.lead.count(),
      prisma.lead.count({ where: { category: "HOT" } }),
      prisma.lead.count({ where: { category: "WARM" } }),
      prisma.lead.count({ where: { category: "COLD" } }),
    ]);
    return { total, hot, warm, cold };
  },
};
