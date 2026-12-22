import { AppError } from "@/server/lib/errors";

export function statusForAppError(code: string): number {
  switch (code) {
    case "UNAUTHENTICATED":
      return 401;
    case "FORBIDDEN":
    case "BILLING_NOT_LINKED":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "VALIDATION_ERROR":
    case "UNKNOWN_LOCATION":
      return 400;
    case "PAYMENT_REQUIRED":
    case "PLAN_LIMIT_REACHED":
    case "INSUFFICIENT_CREDITS":
      return 402;
    case "CONFLICT":
    case "STARTER_OFFER_USED":
      return 409;
    case "RATE_LIMITED":
      return 429;
    case "UPSTREAM_UNAVAILABLE":
      return 503;
    default:
      return 500;
  }
}

// Maps a thrown error to a Response for raw API routes (which, unlike server
// functions, have no error middleware). AppErrors carry their status; anything
// else becomes a 500 with the given fallback message.
export function responseForAppError(
  error: unknown,
  fallbackMessage: string,
): Response {
  if (error instanceof AppError) {
    return new Response(error.message, {
      status: statusForAppError(error.code),
    });
  }
  return new Response(fallbackMessage, { status: 500 });
}

// Raw API routes: an AppError the person can act on (a 4xx) answers as its
// bare code, which the client maps to its own copy; anything else rethrows.
export function refusalResponse(error: unknown): Response {
  if (!(error instanceof AppError)) throw error;
  const status = statusForAppError(error.code);
  if (status >= 500) throw error;
  return new Response(error.code, { status });
}
