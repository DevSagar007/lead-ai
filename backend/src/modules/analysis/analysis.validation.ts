import { LEAD_CATEGORIES, type LeadCategoryValue } from "@/modules/leads/lead.types";
import { number, oneOf, text, validateObject, type Validated } from "@/shared/validation/validate";

export type LeadAnalysis = {
  category: LeadCategoryValue;
  summary: string;
  nextAction: string;
  reasoning: string;
  confidence: number;
};

/**
 * JSON schema we ask the model to follow. Free of length and range limits because structured
 * outputs support only some keywords; validateLeadAnalysis enforces those afterwards.
 */
export const AI_OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    category: { enum: LEAD_CATEGORIES },
    summary: { type: "string" },
    nextAction: { type: "string" },
    reasoning: { type: "string" },
    confidence: { type: "number" },
  },
  required: ["category", "summary", "nextAction", "reasoning", "confidence"],
  additionalProperties: false,
} as const;

/** What we accept and store. Never trust the model's output shape or sizes blindly. */
export function validateLeadAnalysis(output: unknown): Validated<LeadAnalysis> {
  return validateObject<LeadAnalysis>(
    output,
    {
      category: oneOf(LEAD_CATEGORIES),
      summary: text({ min: 1, max: 300 }),
      nextAction: text({ min: 1, max: 300 }),
      reasoning: text({ max: 600 }),
      confidence: number({ min: 0, max: 1 }),
    },
    { unknownKeys: "ignore" },
  );
}
