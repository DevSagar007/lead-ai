import { LEAD_CATEGORIES, type LeadCategoryValue } from "@/modules/leads/lead.types";
import { number, oneOf, text, validateObject, type Validated } from "@/shared/validation/validate";

export type LeadAnalysis = {
  category: LeadCategoryValue;
  summary: string;
  nextAction: string;
  reasoning: string;
  confidence: number;
};

// No length or range limits: structured outputs don't support them. validateLeadAnalysis checks those.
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
