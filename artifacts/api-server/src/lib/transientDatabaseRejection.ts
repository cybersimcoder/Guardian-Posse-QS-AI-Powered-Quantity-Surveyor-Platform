// Import the class-only leaf, not the ORM root: the bootstrap must remain
// lightweight and bind HTTP before the application/database graph loads.
import { DrizzleQueryError } from "drizzle-orm/errors";

const TRANSIENT_DATABASE_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "08000",
  "08001",
  "08003",
  "08004",
  "08006",
  "08007",
  "08P01",
  "57P01",
  "57P02",
  "57P03",
]);

const TRANSIENT_DATABASE_MESSAGES = new Set([
  "timeout exceeded when trying to connect",
  "Connection terminated due to connection timeout",
]);

function stringProperty(reason: unknown, property: "code" | "message"): string | undefined {
  if (!reason || typeof reason !== "object" || !(property in reason)) return undefined;
  const value = reason[property as keyof typeof reason];
  return typeof value === "string" ? value : undefined;
}

/**
 * Narrowly identifies transient database connectivity failures emitted during
 * background table initialization. Unknown rejections remain fatal.
 */
export function transientDatabaseRejection(reason: unknown): {
  transient: boolean;
  detail?: string;
} {
  const code = stringProperty(reason, "code");
  if (code && TRANSIENT_DATABASE_CODES.has(code)) {
    return { transient: true, detail: `code=${code}` };
  }

  const message = stringProperty(reason, "message");
  if (message && TRANSIENT_DATABASE_MESSAGES.has(message)) {
    return { transient: true, detail: `message=${message}` };
  }

  // Drizzle wraps a pg failure with SQL context. Inspect only this recognized
  // wrapper, not arbitrary application errors whose cause happens to be a
  // network failure. Do not include query text in the classification detail.
  let wrapped = reason;
  for (let depth = 0; depth < 4; depth++) {
    // DrizzleQueryError leaves Error.name as "Error". Constructor-name checks
    // would also fail after minification; use the actual class identity.
    if (!(wrapped instanceof DrizzleQueryError)
      || !wrapped.message.startsWith("Failed query:") || !("cause" in wrapped)) break;
    wrapped = wrapped.cause;
    const causeCode = stringProperty(wrapped, "code");
    const causeMessage = stringProperty(wrapped, "message");
    if (causeCode && TRANSIENT_DATABASE_CODES.has(causeCode)) {
      return { transient: true, detail: `cause.code=${causeCode}` };
    }
    if (causeMessage && TRANSIENT_DATABASE_MESSAGES.has(causeMessage)) {
      return { transient: true, detail: `cause.message=${causeMessage}` };
    }
  }

  return { transient: false };
}