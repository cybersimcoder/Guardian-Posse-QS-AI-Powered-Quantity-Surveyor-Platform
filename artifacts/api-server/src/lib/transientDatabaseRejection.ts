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

  return { transient: false };
}