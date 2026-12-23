// Every error leaves the API as { error: "<something a person can read>" }.
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) {
    res.status(400).json({ error: error.issues.map((i) => i.message).join(". ") });
  } else if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
  } else if (error.code === "P2003" || error.code === "P2025") {
    // The account was deleted while its short-lived access cookie was still valid.
    res.status(401).json({ error: "Please log in" });
  } else if (error.type === "entity.parse.failed") {
    res.status(400).json({ error: "The request body is not valid JSON" });
  } else if (error.type === "entity.too.large") {
    res.status(413).json({ error: "The request body is too large" });
  } else {
    console.error(error);
    res.status(500).json({ error: "Something went wrong on our side" });
  }
};
