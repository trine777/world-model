// ============================================================
// API-008: 统一错误格式 + ErrorHandler
// ============================================================

import type { Context } from "hono";

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
  timestamp: number;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
  }

  toBody(): ApiErrorBody {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      timestamp: Date.now(),
    };
  }
}

// Common factory helpers
export const Errors = {
  badRequest: (message: string, details?: unknown) =>
    new ApiError(400, "BAD_REQUEST", message, details),
  validation: (message: string, details?: unknown) =>
    new ApiError(400, "VALIDATION_ERROR", message, details),
  notFound: (resource: string, id: string) =>
    new ApiError(404, "NOT_FOUND", `${resource} '${id}' not found`),
  forbidden: (message: string, details?: unknown) =>
    new ApiError(403, "FORBIDDEN", message, details),
  conflict: (message: string, details?: unknown) =>
    new ApiError(409, "CONFLICT", message, details),
  lawViolation: (violations: string[]) =>
    new ApiError(409, "LAW_VIOLATION", "Constraint check failed", { violations }),
  internal: (message = "Internal server error") =>
    new ApiError(500, "INTERNAL_ERROR", message),
  tooManyRequests: (message = "Too many requests", details?: unknown) =>
    new ApiError(429, "BACKPRESSURE", message, details),
};

// Hono error handler middleware
export function errorHandler(err: Error, c: Context): Response {
  if (err instanceof ApiError) {
    return c.json(err.toBody(), err.statusCode as any);
  }
  const body: ApiErrorBody = {
    code: "INTERNAL_ERROR",
    message: err.message || "Internal server error",
    timestamp: Date.now(),
  };
  return c.json(body, 500);
}
