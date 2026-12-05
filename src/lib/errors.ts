/**
 * Expected business failures. Services throw AppError; action wrappers turn it
 * into a safe ActionResult. Anything else is treated as an unexpected error and
 * never shown to the user.
 */
export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "REAUTH_REQUIRED"
  | "VALIDATION"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INVALID_TOKEN";

const HTTP_STATUS: Record<AppErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  REAUTH_REQUIRED: 403,
  VALIDATION: 422,
  RATE_LIMITED: 429,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INVALID_TOKEN: 400,
};

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(code: AppErrorCode, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; code: AppErrorCode | "ERROR"; message: string; fieldErrors?: Record<string, string[]> };

export const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

/** Converts any thrown value into a safe ActionResult. */
export function toActionError(error: unknown): Extract<ActionResult, { ok: false }> {
  if (error instanceof AppError) {
    return { ok: false, code: error.code, message: error.message, fieldErrors: error.fieldErrors };
  }
  console.error("[unexpected error]", error);
  return { ok: false, code: "ERROR", message: GENERIC_ERROR_MESSAGE };
}

/** Flattens Zod issues into { field: [messages] } for forms. */
export function zodFieldErrors(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const issue of issues) {
    const field = issue.path.map(String).join(".") || "_form";
    (result[field] ??= []).push(issue.message);
  }
  return result;
}
