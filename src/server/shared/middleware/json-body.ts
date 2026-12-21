import type { RequestHandler } from "express";
import { AppError } from "@/server/shared/errors/app-error";

/** A lead is a few KB at most; anything bigger is a mistake or an attack. */
export const MAX_BODY_BYTES = 16 * 1024;

const tooLarge = () => new AppError("PAYLOAD_TOO_LARGE", `Request body must be under ${MAX_BODY_BYTES / 1024} KB`);

/**
 * Reads a JSON body safely into `req.body`:
 * - requires `Content-Type: application/json` (plain HTML forms can't send it cross-site),
 * - rejects bodies over MAX_BODY_BYTES (checked on the header and while reading),
 * - turns malformed JSON into a 400 instead of a 500.
 */
export const jsonBody: RequestHandler = async (req, _res, next) => {
  const type = req.headers["content-type"] ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new AppError("UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json");
  }

  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw tooLarge();

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw tooLarge(); // stop reading: don't buffer an attacker's body
    chunks.push(chunk);
  }

  try {
    req.body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new AppError("VALIDATION_ERROR", "Request body must be valid JSON");
  }
  next();
};
