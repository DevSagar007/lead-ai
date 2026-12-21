/**
 * Leads module — public API.
 * Owns: lead contact fields and the status pipeline (CRUD, validation, transition rules).
 * Depends on: shared only.
 */
export * from "./types";
export {
  LeadCreateSchema,
  LeadUpdateSchema,
  LeadListQuerySchema,
  type LeadCreateInput,
  type LeadUpdateInput,
  type LeadListQuery,
} from "./validation";
export { canTransition, categoryRank } from "./rules";
export { createLead, listLeads, getLead, updateLead, deleteLead } from "./service";
