import { z } from "zod";
import { LEAD_CATEGORIES } from "@/server/modules/leads/types";

/**
 * Shape we ask the model for. Kept free of length/range constraints because the
 * structured-output JSON schema only supports a subset of keywords; the business
 * limits are enforced afterwards by LeadAnalysisSchema.
 */
export const AiOutputSchema = z.object({
  category: z.enum(LEAD_CATEGORIES),
  summary: z.string(),
  nextAction: z.string(),
  reasoning: z.string(),
  confidence: z.number(),
});

/** What we accept and store. Never trust the model's output shape or sizes blindly. */
export const LeadAnalysisSchema = AiOutputSchema.extend({
  summary: z.string().trim().min(1).max(300),
  nextAction: z.string().trim().min(1).max(300),
  reasoning: z.string().trim().max(600),
  confidence: z.number().min(0).max(1),
});

export type LeadAnalysis = z.infer<typeof LeadAnalysisSchema>;
