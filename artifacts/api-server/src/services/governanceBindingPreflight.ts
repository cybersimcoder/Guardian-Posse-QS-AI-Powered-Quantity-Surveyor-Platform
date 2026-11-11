import { createHash, createPublicKey } from "node:crypto";
import type { ObserverBindingPreflight, ObserverBindingPreflightInput } from "@workspace/api-zod";
import { ObserverError, type ObserverPool } from "./governanceObserver.js";

/** Live metadata adapter ONLY. No fixture imports, migrations, enrollment or evidence acquisition. */
export async function governanceBindingPreflight(
  pool: ObserverPool, owner: string, input: ObserverBindingPreflightInput,
): Promise<ObserverBindingPreflight> {
  if (!/^clerk:[A-Za-z0-9_-]{1,128}$/.test(owner)) {
    throw new ObserverError(403, "cloud_observer_owner_required");
  }
  const client = await pool.connect();
  let sourceState: ObserverBindingPreflight["sourceState"] = "NOT_OWNED_OR_UNAVAILABLE";
  try {
    // Enforce read-only at PostgreSQL, not merely by convention. No ensureTables call.
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await client.query("SET LOCAL statement_timeout = '2000ms'");
    await client.query("SET LOCAL lock_timeout = '500ms'");
    const keys = await client.query<{ public_key_pem: string; algorithm: string }>(
      `SELECT public_key_pem, algorithm FROM pi_telemetry_node_keys
       WHERE owner_id=$1 AND public_node_id=$2 AND status='active'
       ORDER BY key_id LIMIT 2`, [owner, input.sourceNodeId]);
    if (keys.rows.length > 1) {
      sourceState = "AMBIGUOUS_ACTIVE_KEYS";
    } else if (keys.rows.length === 1) {
      const saved = keys.rows[0];
      sourceState = "INVALID_KEY_METADATA";
      if (saved.algorithm === "Ed25519" && typeof saved.public_key_pem === "string" &&
          saved.public_key_pem.length <= 4096 &&
          saved.public_key_pem.startsWith("-----BEGIN PUBLIC KEY-----")) {
        try {
          const key = createPublicKey(saved.public_key_pem);
          if (key.asymmetricKeyType === "ed25519") {
            const fingerprint = createHash("sha256")
              .update(key.export({ type: "spki", format: "der" })).digest("hex");
            sourceState = fingerprint === input.expectedSpkiSha256
              ? "OWNER_SCOPED_METADATA_MATCH" : "PIN_MISMATCH";
          }
        } catch { /* Fail closed without emitting stored key bytes or OpenSSL errors. */ }
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  const match = sourceState === "OWNER_SCOPED_METADATA_MATCH";
  return {
    schema: "gp-observer-live-preflight-v1", stage: "LIVE_METADATA_PREFLIGHT",
    checkedAt: new Date(), sourceNodeId: input.sourceNodeId, sourceState,
    operationalStatus: "NOT_QUALIFIED", admission: "BLOCKED", mutationsPerformed: false,
    underlyingReceiptVerification: "NOT_PERFORMED",
    checks: [
      { id: "cloud-session", status: "CONFIRMED",
        detail: "Server-verified cloud subject; not legal ownership or authority over legacy evidence." },
      { id: "owner-scoped-key-metadata", status: match ? "CONFIRMED" : "NOT_CONFIRMED",
        detail: match ? "One active owner-scoped Ed25519 key matches the supplied DER SPKI pin. This is registry metadata only."
          : "No unambiguous matching active owner-scoped key was confirmed. Ownerless, foreign and missing sources are not disclosed." },
      { id: "prospective-binding-protocol", status: "NOT_IMPLEMENTED",
        detail: "The synthetic protocol is not a production admission service; no binding was issued." },
      { id: "independent-owner-review", status: "NOT_EVALUATED",
        detail: "Real owner authority and distinct reviewer approval require separately authenticated evidence." },
      { id: "local-source-witness", status: "NOT_EVALUATED",
        detail: "No Pi1 or MacBook identity, possession, installed version or physical observation was verified." },
      { id: "local-custody-and-retention", status: "NOT_EVALUATED",
        detail: "No source-specific receipt acquisition or local retention approval was recorded by this lookup." },
      { id: "capture-and-receipts", status: "NOT_EVALUATED",
        detail: "No collector was activated or inspected, and no receipts, payloads or trust files were acquired or verified." },
    ],
  };
}
