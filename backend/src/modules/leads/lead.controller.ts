import type { Request, Response } from "express";
import * as leadService from "./lead.service";
import { parseLeadCreate, parseLeadListQuery, parseLeadUpdate } from "./lead.validation";
import type { LeadHooks } from "./lead.types";

function queryParams(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.originalUrl, "http://api.local").searchParams);
}

export function createLeadController(hooks: LeadHooks) {
  return {
    async list(req: Request, res: Response) {
      const query = parseLeadListQuery(queryParams(req));
      res.json(await leadService.listLeads(query));
    },

    async stats(_req: Request, res: Response) {
      res.json(await leadService.getLeadStats());
    },

    async get(req: Request<{ id: string }>, res: Response) {
      res.json(await leadService.getLead(req.params.id));
    },

    async create(req: Request, res: Response) {
      const input = parseLeadCreate(req.body);
      const lead = await leadService.createLead(input);
      res.status(201).json(lead);
      hooks.onLeadContentChanged(lead.id);
    },

    async update(req: Request<{ id: string }>, res: Response) {
      const input = parseLeadUpdate(req.body);
      const { lead, messageChanged } = await leadService.updateLead(req.params.id, input);
      res.json(lead);
      if (messageChanged) hooks.onLeadContentChanged(lead.id);
    },

    async remove(req: Request<{ id: string }>, res: Response) {
      await leadService.deleteLead(req.params.id);
      res.status(204).end();
    },
  };
}
