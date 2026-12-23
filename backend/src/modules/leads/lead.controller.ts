import type { Request, Response } from "express";
import * as leadService from "./lead.service";
import { LeadCreateSchema, LeadListQuerySchema, LeadUpdateSchema } from "./lead.validation";
import type { LeadHooks } from "./lead.types";

/** HTTP in, HTTP out: parse and validate the request, call the service, shape the response. */

/** Query string as a flat object; a repeated key keeps its last value (as before). */
function queryParams(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.originalUrl, "http://api.local").searchParams);
}

export function createLeadController(hooks: LeadHooks) {
  return {
    // GET /api/leads?status=&category=&q=&page=&pageSize=
    async list(req: Request, res: Response) {
      const query = LeadListQuerySchema.parse(queryParams(req));
      res.json(await leadService.listLeads(query));
    },

    // GET /api/leads/stats
    async stats(_req: Request, res: Response) {
      res.json(await leadService.getLeadStats());
    },

    // GET /api/leads/:id
    async get(req: Request<{ id: string }>, res: Response) {
      res.json(await leadService.getLead(req.params.id));
    },

    // POST /api/leads
    async create(req: Request, res: Response) {
      const input = LeadCreateSchema.parse(req.body);
      const lead = await leadService.createLead(input);
      res.status(201).json(lead);
      // The lead is saved and the response sent first; AI analysis runs afterwards,
      // so a slow or failing AI provider never delays or loses a lead.
      hooks.onLeadContentChanged(lead.id);
    },

    // PATCH /api/leads/:id
    async update(req: Request<{ id: string }>, res: Response) {
      const input = LeadUpdateSchema.parse(req.body);
      const { lead, messageChanged } = await leadService.updateLead(req.params.id, input);
      res.json(lead);
      // A new message makes the old analysis meaningless: re-run it in the background.
      if (messageChanged) hooks.onLeadContentChanged(lead.id);
    },

    // DELETE /api/leads/:id
    async remove(req: Request<{ id: string }>, res: Response) {
      await leadService.deleteLead(req.params.id);
      res.status(204).end();
    },
  };
}
