import type { ErrorRequestHandler, RequestHandler } from "express";
import { toErrorResponse } from "@/server/shared/errors/app-error";

/** Unknown routes get the same JSON error shape as everything else. */
export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
};

/** Last middleware: every thrown error becomes `{ error: { code, message, details } }`. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const { status, body } = toErrorResponse(err);
  res.status(status).json(body);
};
