import { pool } from "@workspace/db";

/** Operational hints only: never infer a rollback or a provider outage from an error. */
function classifyOne(error: unknown): string {
  if (!error || typeof error !== "object") return "unknown";
  const { code, message } = error as { code?: unknown; message?: unknown };
  switch (code) {
    case "53300": return "connection-limit";
    case "57014": return "query-cancelled";
    case "55P03": return "lock-unavailable";
    case "40001": case "40P01": return "transaction-conflict";
    case "ETIMEDOUT": return "connection-timeout";
    case "ECONNREFUSED": case "ECONNRESET": case "EPIPE":
    case "08000": case "08001": case "08003": case "08006":
    case "57P01": case "57P02": case "57P03": return "connection-unavailable";
  }
  // node-postgres acquisition failures often have no code. These exact library
  // messages do not distinguish waiting for a pool slot from opening a socket.
  if (message === "timeout exceeded when trying to connect" ||
      message === "Connection terminated due to connection timeout") return "connection-acquisition-timeout";
  if (message === "Connection terminated unexpectedly") return "connection-unavailable";
  return "unknown";
}
function classify(error: unknown): string {
  // Drizzle wraps driver errors in cause. Bound traversal even for cyclic or
  // arbitrarily deep objects; never serialize any part of the error.
  let current = error;
  for (let depth = 0; depth < 3; depth++) {
    const category = classifyOne(current);
    if (category !== "unknown") return category;
    if (!current || typeof current !== "object") break;
    current = (current as { cause?: unknown }).cause;
  }
  return "unknown";
}
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;

/** No DB calls, raw errors, SQL, identities, credentials, or connection configuration. */
export function auditFailureDiagnostics(error?: unknown) {
  try {
    return {
      failureClass: classify(error),
      poolSnapshot: { total: count(pool.totalCount), idle: count(pool.idleCount), waiting: count(pool.waitingCount) },
      diagnosticScope: "current-process-at-failure-not-incident-root-cause" as const,
    };
  } catch {
    // Diagnostics must not replace the original failure, including exotic error getters.
    return { failureClass: "unknown", poolSnapshot: null,
      diagnosticScope: "current-process-at-failure-not-incident-root-cause" as const };
  }
}
