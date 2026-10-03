import type { NextFunction, Request, Response } from "express";
import crypto from "crypto";

const DEVELOPMENT_PLACEHOLDERS = new Set([
  "changeme",
  "default",
  "defaultsecret",
  "devsecret",
  "developmentsecret",
  "example",
  "insecure",
  "password",
  "placeholder",
  "replaceme",
  "secret",
  "sessionsecret",
  "testsecret",
  "todo",
  "yoursecret",
]);

/**
 * Return the configured Mac Hub receipt key only when it is suitable for HMAC.
 * The key itself is deliberately never included in errors or diagnostics.
 */
export function getMacHubReceiptSigningKey(
  configuredSecret: string | undefined = process.env.SESSION_SECRET,
): string | null {
  if (typeof configuredSecret !== "string" || !configuredSecret.trim()) return null;
  if (Buffer.byteLength(configuredSecret, "utf8") < 32) return null;

  const compact = configuredSecret.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (DEVELOPMENT_PLACEHOLDERS.has(compact) || /(devsecret|changeme|replaceme|placeholder)/.test(compact)) {
    return null;
  }

  const nonWhitespace = [...configuredSecret].filter((character) => !/\s/.test(character));
  if (
    Buffer.byteLength(nonWhitespace.join(""), "utf8") < 32 ||
    new Set(nonWhitespace).size < 8 ||
    nonWhitespace.every((character) => character === nonWhitespace[0])
  ) {
    return null;
  }

  return configuredSecret;
}

export function requireMacHubReceiptSigning(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!getMacHubReceiptSigningKey()) {
    res.status(503).json({ error: "Receipt signing unavailable" });
    return;
  }
  next();
}

export function signMacHubReceipt(payload: object): string {
  const key = getMacHubReceiptSigningKey();
  if (!key) throw new Error("Receipt signing unavailable");
  return crypto
    .createHmac("sha256", key)
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 32);
}