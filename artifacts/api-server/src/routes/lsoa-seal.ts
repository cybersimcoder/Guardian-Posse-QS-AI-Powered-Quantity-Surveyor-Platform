/**
 * FAM-LSOA Seal Engine
 * GP-#2257 — Pre-Execution Cryptographic Sealing
 *
 * Builds tamper-evident CRTA-style receipts for every LSOA agent action.
 * Each record is HMAC-SHA256 signed and hash-linked to the prior record in
 * the chain. Modifying any field in any record breaks the chain from that
 * point forward — making tampering cryptographically provable.
 *
 * Chain structure:
 *   preSealHash = HMAC(actionId | sessionId | actionType | instruction | timestamp)
 *   chainHash   = HMAC(preSealHash | priorChainHash)
 *
 * The pre-seal is created BEFORE execution; the result is appended AFTER.
 * An auditor can verify: the intent was recorded before the act happened.
 */

import crypto from "node:crypto";

/** Derive the HMAC key from SESSION_SECRET so the key rotates with the deployment */
function getKey(): string {
  return process.env.SESSION_SECRET
    ? `lsoa-seal:${process.env.SESSION_SECRET}`
    : "lsoa-seal:dev-insecure-key";
}

/** HMAC-SHA256 over pipe-joined parts */
export function hmac(parts: string[]): string {
  return crypto
    .createHmac("sha256", getKey())
    .update(parts.join("|"))
    .digest("hex");
}

/** SHA-256 of arbitrary bytes (for result content hashing) */
export function sha256(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

export interface PreSeal {
  preSealHash: string;
  chainHash: string;
}

/**
 * Build a pre-execution seal.
 *
 * @param actionId    UUID of the action being sealed
 * @param sessionId   Active LSOA session
 * @param actionType  Category of action (chat | file_read | ...)
 * @param instruction The user instruction that triggered this action
 * @param timestamp   ISO-8601 timestamp of the seal creation
 * @param priorHash   chainHash of the previous record, or null for the first record
 */
export function buildPreSeal(params: {
  actionId: string;
  sessionId: string;
  actionType: string;
  instruction: string;
  timestamp: string;
  priorHash: string | null;
}): PreSeal {
  const preSealHash = hmac([
    params.actionId,
    params.sessionId,
    params.actionType,
    params.instruction,
    params.timestamp,
  ]);
  const chainHash = hmac([preSealHash, params.priorHash ?? "LSOA-GENESIS"]);
  return { preSealHash, chainHash };
}

/**
 * Verify a single chain link.
 * Returns true if the preSealHash and chainHash recompute correctly.
 */
export function verifyLink(params: {
  actionId: string;
  sessionId: string;
  actionType: string;
  instruction: string;
  timestamp: string;
  priorHash: string | null;
  storedPreSealHash: string;
  storedChainHash: string;
}): boolean {
  const { preSealHash, chainHash } = buildPreSeal({
    actionId: params.actionId,
    sessionId: params.sessionId,
    actionType: params.actionType,
    instruction: params.instruction,
    timestamp: params.timestamp,
    priorHash: params.priorHash,
  });
  return (
    preSealHash === params.storedPreSealHash &&
    chainHash === params.storedChainHash
  );
}
