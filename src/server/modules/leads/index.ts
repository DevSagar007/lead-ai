/**
 * Leads module — public API.
 * Owns: lead contact fields and the status pipeline (CRUD, validation, transition rules).
 * Depends on: shared only.
 */
import "server-only";
export * from "@/shared/leads/types";
export {
  LeadCreateSchema,
  LeadUpdateSchema,
  LeadListQuerySchema,
  type LeadCreateInput,
  type LeadUpdateInput,
  type LeadListQuery,
} from "./validation";
export { canTransition, categoryRank } from "@/shared/leads/rules";
export { createLead, listLeads, getLead, updateLead, deleteLead, getLeadStats } from "./service";
