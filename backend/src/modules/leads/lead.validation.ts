import { AppError } from "@/shared/errors/app-error";
import {
  integerText,
  invalid,
  oneOf,
  optional,
  text,
  valid,
  validateObject,
  withDefault,
  type Field,
  type Validated,
} from "@/shared/validation/validate";
import { LEAD_CATEGORIES, LEAD_STATUSES, type LeadCategoryValue, type LeadStatusValue } from "./lead.types";

export type LeadCreateInput = {
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  message: string;
};

/** Only the fields that were sent. */
export type LeadUpdateInput = Partial<LeadCreateInput> & { status?: LeadStatusValue };

export type LeadListQuery = {
  status?: LeadStatusValue;
  category?: LeadCategoryValue;
  q?: string;
  page: number;
  pageSize: number;
};

const PHONE_RE = /^\+?[0-9\s\-().]{7,20}$/;
// Practical, not RFC-complete: no leading, trailing or double dots before the @, a dotted domain,
// and a top-level domain of 2+ letters.
const EMAIL_RE =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

const email: Field<string> = (value) => {
  const checked = text({ max: 254 })(typeof value === "string" ? value.toLowerCase() : value);
  if (!checked.ok) return checked;
  return EMAIL_RE.test(checked.value) ? checked : invalid("Invalid email address");
};

/** Empty optional fields from HTML forms arrive as "": store them, null and missing alike as null. */
const optionalText =
  (max: number): Field<string | null> =>
  (value) => {
    if (value === undefined || value === null) return valid(null);
    const checked = text({ max })(value);
    return checked.ok ? valid(checked.value || null) : checked;
  };

const phone: Field<string | null> = (value) => {
  const checked = optionalText(20)(value);
  if (!checked.ok || checked.value === null) return checked;
  return PHONE_RE.test(checked.value) ? checked : invalid("Invalid phone number");
};

const createFields = {
  name: text({ min: 1, minMessage: "Name is required", max: 100 }),
  email,
  phone,
  company: optionalText(100),
  message: text({ min: 1, minMessage: "Message is required", max: 2000 }),
};

const updateFields = {
  name: optional(createFields.name),
  email: optional(createFields.email),
  phone: optional(createFields.phone),
  company: optional(createFields.company),
  message: optional(createFields.message),
  status: optional(oneOf(LEAD_STATUSES)),
};

const listQueryFields = {
  status: optional(oneOf(LEAD_STATUSES)),
  category: optional(oneOf(LEAD_CATEGORIES)),
  q: optional(text({ max: 100 })),
  page: withDefault(integerText({ min: 1 }), 1),
  pageSize: withDefault(integerText({ min: 1, max: 100 }), 20),
};

/** The value, or the API's 400 error with one entry per problem. */
function orThrow<T>(result: Validated<T>): T {
  if (!result.ok) throw new AppError("VALIDATION_ERROR", "Invalid input", result.issues);
  return result.value;
}

/** POST body. Unknown keys are refused, so a client can't set status or the AI fields. */
export function parseLeadCreate(body: unknown): LeadCreateInput {
  return orThrow(validateObject<LeadCreateInput>(body, createFields, { unknownKeys: "reject" }));
}

/** PATCH body: same rules, every field optional, at least one required. */
export function parseLeadUpdate(body: unknown): LeadUpdateInput {
  const input = orThrow(validateObject<LeadUpdateInput>(body, updateFields, { unknownKeys: "reject" }));
  if (Object.keys(input).length === 0) {
    throw new AppError("VALIDATION_ERROR", "Invalid input", [{ path: "", message: "No fields to update" }]);
  }
  return input;
}

/** Query string of GET /api/leads. Unknown parameters are ignored. */
export function parseLeadListQuery(query: unknown): LeadListQuery {
  return orThrow(validateObject<LeadListQuery>(query, listQueryFields, { unknownKeys: "ignore" }));
}
