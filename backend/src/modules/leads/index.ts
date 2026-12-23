/**
 * Leads module — public API.
 * Owns: lead contact fields and the status pipeline (CRUD, validation, transition rules).
 * Depends on: shared only.
 */
export * from "./lead.types";
export { LeadCreateSchema, LeadUpdateSchema, LeadListQuerySchema } from "./lead.validation";
export { canTransition, categoryRank } from "./lead.rules";
export { createLead, listLeads, getLead, updateLead, deleteLead, getLeadStats } from "./lead.service";
export { createLeadRouter } from "./lead.routes";
