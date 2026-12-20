import { z } from "zod";

export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"] as const;
export const LEAD_CATEGORIES = ["HOT", "WARM", "COLD"] as const;

export type LeadStatusValue = (typeof LEAD_STATUSES)[number];
export type LeadCategoryValue = (typeof LEAD_CATEGORIES)[number];

// Empty optional fields from HTML forms arrive as "" — treat them as absent.
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const PHONE_RE = /^\+?[0-9\s\-().]{7,20}$/;

export const LeadCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .pipe(z.email("Invalid email address")),
    phone: optionalText(20).refine((v) => v === null || PHONE_RE.test(v), {
      message: "Invalid phone number",
    }),
    company: optionalText(100),
    message: z.string().trim().min(1, "Message is required").max(2000),
  })
  .strict();

export const LeadUpdateSchema = LeadCreateSchema.partial()
  .extend({ status: z.enum(LEAD_STATUSES).optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const LeadListQuerySchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  category: z.enum(LEAD_CATEGORIES).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type LeadCreateInput = z.infer<typeof LeadCreateSchema>;
export type LeadUpdateInput = z.infer<typeof LeadUpdateSchema>;
export type LeadListQuery = z.infer<typeof LeadListQuerySchema>;
