import { BackendUnavailableError } from "./recoverableReadiness.js";

/** Keep internal exception messages out of public 5xx responses. */
export function apiErrorResponse(error: unknown): {
  status: number;
  body: { error: string };
} {
  if (error instanceof BackendUnavailableError) {
    return { status: 503, body: { error: "backend_temporarily_unavailable" } };
  }
  const details = error && typeof error === "object"
    ? error as { status?: unknown; statusCode?: unknown; message?: unknown }
    : {};
  const candidate = details.status ?? details.statusCode;
  const status = typeof candidate === "number" && Number.isInteger(candidate)
    && candidate >= 400 && candidate <= 599 ? candidate : 500;
  return {
    status,
    body: {
      error: status >= 500 ? "internal_server_error"
        : typeof details.message === "string" && details.message
          ? details.message : "request_failed",
    },
  };
}
