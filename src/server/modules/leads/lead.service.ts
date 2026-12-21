import { AppError } from "@/server/shared/errors/app-error";
import { isRecordNotFound, isUniqueViolation } from "@/server/shared/db/prisma-errors";
import { canTransition } from "@/shared/leads/rules";
import { leadRepository } from "./lead.repository";
import type { LeadCreateInput, LeadListQuery, LeadUpdateInput } from "./lead.validation";
import type { LeadPage, LeadStats } from "./lead.types";

/** Business logic for leads: duplicate emails, the status pipeline, what counts as a content change. */

const duplicateEmail = () =>
  new AppError("CONFLICT", "A lead with this email already exists", { field: "email" });
const notFound = () => new AppError("NOT_FOUND", "Lead not found");

export async function createLead(input: LeadCreateInput) {
  try {
    return await leadRepository.create(input);
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateEmail();
    throw err;
  }
}

export async function listLeads(query: LeadListQuery): Promise<LeadPage> {
  const { items, total } = await leadRepository.findPage(query);
  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

export async function getLead(id: string) {
  const lead = await leadRepository.findByIdWithLogs(id);
  if (!lead) throw notFound();
  return lead;
}

export async function updateLead(id: string, input: LeadUpdateInput) {
  const current = await leadRepository.findById(id);
  if (!current) throw notFound();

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
    const lead = await leadRepository.update(id, {
      ...input,
      ...(messageChanged ? { analysisStatus: "PENDING", analysisError: null } : {}),
    });
    return { lead, messageChanged };
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicateEmail();
    if (isRecordNotFound(err)) throw notFound();
    throw err;
  }
}

export async function deleteLead(id: string): Promise<void> {
  try {
    await leadRepository.delete(id);
  } catch (err) {
    if (isRecordNotFound(err)) throw notFound();
    throw err;
  }
}

/** Counts for the dashboard cards: all leads and how many the AI put in each category. */
export async function getLeadStats(): Promise<LeadStats> {
  const { total, hot, warm, cold } = await leadRepository.countByCategory();
  return { total, hot, warm, cold, unscored: total - hot - warm - cold };
}
