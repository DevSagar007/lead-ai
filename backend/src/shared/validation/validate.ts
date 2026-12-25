type Issue = { path: string; message: string };
export type Field<T> = (value: unknown) => { ok: true; value: T } | { ok: false; message: string };
export type Validated<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

export const valid = <T>(value: T) => ({ ok: true, value }) as const;
export const invalid = (message: string) => ({ ok: false, message }) as const;

const wrongType = (expected: string, value: unknown) =>
  invalid(`Invalid input: expected ${expected}, received ${typeName(value)}`);

function typeName(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (Number.isNaN(value)) return "NaN";
  return typeof value;
}

export function text(rules: { trim?: boolean; min?: number; minMessage?: string; max?: number } = {}): Field<string> {
  const { trim = true, min = 0, minMessage, max = Infinity } = rules;
  return (value) => {
    if (typeof value !== "string") return wrongType("string", value);
    const result = trim ? value.trim() : value;
    if (result.length < min) return invalid(minMessage ?? `Too small: expected string to have >=${min} characters`);
    if (result.length > max) return invalid(`Too big: expected string to have <=${max} characters`);
    return valid(result);
  };
}

export const boolean: Field<boolean> = (value) =>
  typeof value === "boolean" ? valid(value) : wrongType("boolean", value);

export function number(rules: { min: number; max: number }): Field<number> {
  return (value) => {
    if (typeof value !== "number" || Number.isNaN(value)) return wrongType("number", value);
    if (!Number.isFinite(value)) return invalid(`Invalid input: expected number, received ${value}`);
    if (value < rules.min) return invalid(`Too small: expected number to be >=${rules.min}`);
    if (value > rules.max) return invalid(`Too big: expected number to be <=${rules.max}`);
    return valid(value);
  };
}

export function integerText(rules: { min: number; max?: number }): Field<number> {
  const inRange = number({ min: rules.min, max: rules.max ?? Infinity });
  return (value) => {
    if (typeof value !== "string") return wrongType("string", value);
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      if (!Number.isInteger(parsed)) return invalid("Invalid input: expected int, received number");
      if (parsed > Number.MAX_SAFE_INTEGER) return invalid(`Too big: expected int to be <=${Number.MAX_SAFE_INTEGER}`);
    }
    return inRange(parsed);
  };
}

export function oneOf<const T extends string>(options: readonly T[]): Field<T> {
  return (value) => {
    const match = options.find((option) => option === value);
    return match === undefined
      ? invalid(`Invalid option: expected one of ${options.map((o) => `"${o}"`).join("|")}`)
      : valid(match);
  };
}

export function optional<T>(field: Field<T>): Field<T | undefined> {
  return (value) => (value === undefined ? valid(undefined) : field(value));
}

export function withDefault<T>(field: Field<T>, fallback: T): Field<T> {
  return (value) => (value === undefined ? valid(fallback) : field(value));
}

export function validateObject<T extends object>(
  input: unknown,
  fields: { [K in keyof T]-?: Field<T[K]> },
  { unknownKeys }: { unknownKeys: "reject" | "ignore" },
): Validated<T> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, issues: [{ path: "", message: wrongType("object", input).message }] };
  }
  const source = input as Record<string, unknown>;
  const result: Partial<T> = {};
  const issues: Issue[] = [];

  for (const key of Object.keys(fields) as (keyof T & string)[]) {
    const checked = fields[key](source[key]);
    if (!checked.ok) issues.push({ path: key, message: checked.message });
    // A field that was not sent stays absent, so an update doesn't touch it.
    else if (checked.value !== undefined || key in source) result[key] = checked.value;
  }

  if (unknownKeys === "reject") {
    const unknown = Object.keys(source).filter((key) => !Object.hasOwn(fields, key));
    if (unknown.length > 0) {
      const names = unknown.map((key) => `"${key}"`).join(", ");
      issues.push({ path: "", message: `Unrecognized key${unknown.length > 1 ? "s" : ""}: ${names}` });
    }
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: result as T };
}
