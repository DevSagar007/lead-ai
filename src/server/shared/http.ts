import "server-only";
import { AppError } from "@/server/shared/errors";

/** A lead is a few KB at most; anything bigger is a mistake or an attack. */
export const MAX_BODY_BYTES = 16 * 1024;

/**
 * Reads a JSON body safely:
 * - requires `Content-Type: application/json` (plain HTML forms can't send it cross-site),
 * - rejects bodies over MAX_BODY_BYTES (checked on the header and on the real size),
 * - turns malformed JSON into a 400 instead of a 500.
 */
export async function readJson(req: Request): Promise<unknown> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new AppError("UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json");
  }

  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    throw new AppError("PAYLOAD_TOO_LARGE", `Request body must be under ${MAX_BODY_BYTES / 1024} KB`);
  }

  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    throw new AppError("PAYLOAD_TOO_LARGE", `Request body must be under ${MAX_BODY_BYTES / 1024} KB`);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("VALIDATION_ERROR", "Request body must be valid JSON");
  }
}
