/**
 * ENCLAVE SECURITY EVENT SINK (hash-chained, single-writer)
 * ─────────────────────────────────────────────────────────────────────────────
 * Routes security-significant events that occur INSIDE the enclave process
 * (egress denials, boot/crypto posture) into the hash-chained audit stream so a
 * verifier can later prove the sequence was not deleted, reordered, or spliced.
 *
 * HONESTY BOUNDARY — why this is sound and where it stops:
 *   * The chain's sequence guarantee depends on a SINGLE writer per stream. Only
 *     the enclave server process appends to DEFAULT_SECURITY_STREAM; the main
 *     API server (a separate process) does NOT, so the chain head is never
 *     forked between processes. This is the reason the sink lives here, not in
 *     shared middleware that also runs in the main server.
 *   * Like the rest of the audit envelope it is dormant until AUDIT_SIGNING_KEY
 *     is provisioned — without a key the rows are written unsigned and the
 *     verifier reports the stream as unverifiable rather than faking integrity.
 *   * Writes are fire-and-forget: a failure to record a security event must
 *     never break the action that triggered it. Failures are logged, not thrown.
 */

import { appendChainedAudit } from "../lib/audit-chain.js";

/** Default stream name shared by the appender and the monitor's chain check. */
export const DEFAULT_SECURITY_STREAM = "enclave-security";

/** The configured security stream (operator override via env, else default). */
export function securityStream(): string {
  const v = (process.env.ENCLAVE_AUDIT_CHAIN_STREAM ?? "").trim();
  return v || DEFAULT_SECURITY_STREAM;
}

/**
 * Append one security event to the chained stream. Never throws — returns the
 * new row id or null. Safe to call from hot paths (e.g. an egress denial).
 */
export async function recordSecurityEvent(
  eventType: string,
  metadata: Record<string, unknown> = {},
): Promise<number | null> {
  try {
    return await appendChainedAudit({
      stream: securityStream(),
      eventType,
      statusCode: metadata.statusCode != null ? Number(metadata.statusCode) : 200,
      metadata,
    });
  } catch (err: any) {
    console.error(
      `[security-events] failed to record "${eventType}" — ${err?.message}`,
    );
    return null;
  }
}
