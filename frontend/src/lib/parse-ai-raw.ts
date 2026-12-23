/**
 * The extra AI fields kept in `aiRaw` (our own JSON, written after validation).
 * Read defensively anyway: anything unexpected gives null.
 */
export function parseAiRaw(aiRaw: string | null): { reasoning: string | null; confidence: number | null } | null {
  if (!aiRaw) return null;
  try {
    const raw: unknown = JSON.parse(aiRaw);
    if (typeof raw !== "object" || raw === null) return null;
    const { reasoning, confidence } = raw as Record<string, unknown>;
    return {
      reasoning: typeof reasoning === "string" ? reasoning : null,
      confidence: typeof confidence === "number" && confidence >= 0 && confidence <= 1 ? confidence : null,
    };
  } catch {
    return null;
  }
}
