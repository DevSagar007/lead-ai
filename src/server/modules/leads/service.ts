import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/server/shared/db";
import { AppError } from "@/server/shared/errors";
import { canTransition } from "@/shared/leads/rules";
import type {
  LeadCreateInput,
  LeadListQuery,
  LeadUpdateInput,
} from "./validation";

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function isNotFound(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";
}

const duplicateEmail = () =>
  new AppError("CONFLICT", "A lead with this email already exists", { field: "email" });

export async function createLead(input: LeadCreateInput) {
  try {
    return await prisma.lead.create({ data: input });
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateEmail();
    throw err;
  }
}

export async function listLeads(query: LeadListQuery) {
  const where: Prisma.LeadWhereInput = {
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

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

export async function getLead(id: string) {
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { integrationLogs: { orderBy: { createdAt: "desc" }, take: 10 } },
  });
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found");
  return lead;
}

export async function updateLead(id: string, input: LeadUpdateInput) {
  const current = await prisma.lead.findUnique({ where: { id } });
  if (!current) throw new AppError("NOT_FOUND", "Lead not found");

  if (input.status && !canTransition(current.status, input.status)) {
    throw new AppError(
      "INVALID_TRANSITION",
      `Cannot change status from ${current.status} to ${input.status}`,
      { from: current.status, to: input.status },
    );
  }

  // A new message means the old AI analysis no longer describes this lead.
  const messageChanged = input.message !== undefined && input.message !== current.message;

  try {
    const updated = await prisma.lead.update({
      where: { id },
      data: {
        ...input,
        ...(messageChanged ? { analysisStatus: "PENDING", analysisError: null } : {}),
      },
    });
    return { lead: updated, messageChanged };
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateEmail();
    if (isNotFound(err)) throw new AppError("NOT_FOUND", "Lead not found");
    throw err;
  }
}

export async function deleteLead(id: string) {
  try {
    await prisma.lead.delete({ where: { id } });
  } catch (err) {
    if (isNotFound(err)) throw new AppError("NOT_FOUND", "Lead not found");
    throw err;
  }
}

/** Counts for the dashboard cards: all leads and how many the AI put in each category. */
export async function getLeadStats() {
  const [total, hot, warm, cold] = await prisma.$transaction([
    prisma.lead.count(),
    prisma.lead.count({ where: { category: "HOT" } }),
    prisma.lead.count({ where: { category: "WARM" } }),
    prisma.lead.count({ where: { category: "COLD" } }),
  ]);
  return { total, hot, warm, cold, unscored: total - hot - warm - cold };
}
