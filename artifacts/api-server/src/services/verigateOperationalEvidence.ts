import { AttestationReceiptSchema, digestReceipt } from "@workspace/verigate-contract";
import { GetVerigateOperationalEvidenceResponse } from "@workspace/api-zod";
import { classifyEvidenceAck } from "../lib/verigateAckClassification.js";

export type OperationalReceiptRow = Record<string, unknown>;
type VerigateOperationalEvidence = ReturnType<typeof GetVerigateOperationalEvidenceResponse.parse>;
const WINDOW_MS = 300_000;
function timestamp(value: unknown): string | null {
  const ms = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** Retention observations only. Anonymous legacy receipts do not establish an issuer. */
export function buildVerigateOperationalEvidence(
  input: OperationalReceiptRow[], transportConnected: boolean, now = Date.now(),
): VerigateOperationalEvidence {
  const rows = input.slice(0, 25);
  const checked = rows.map(row => {
    const parsed = AttestationReceiptSchema.safeParse({
      receiptId: row.receiptId, contractVersion: row.contractVersion, inputHash: row.inputHash,
      codebookVersion: row.codebookVersion, verdict: row.verdict, confidence: row.confidence,
      checksRun: row.checksRun, latencyMicros: row.latencyMicros, issuedAt: row.issuedAt, digest: row.digest,
    });
    let integrity: "matches" | "mismatch" | "unavailable" = "unavailable";
    if (parsed.success) {
      const { digest, ...preimage } = parsed.data;
      integrity = digestReceipt(preimage) === digest ? "matches" : "mismatch";
    }
    const issuedAt = timestamp(row.issuedAt), retainedAt = timestamp(row.createdAt);
    const fresh = integrity === "matches" && issuedAt !== null && retainedAt !== null
      && [issuedAt, retainedAt].every(t => now - Date.parse(t) >= 0 && now - Date.parse(t) < WINDOW_MS);
    const acknowledged = integrity === "matches" && typeof row.receiptId === "string"
      && typeof row.digest === "string" && typeof row.relayStatus === "string"
      && classifyEvidenceAck(row.relayStatus, row.gpAck, row.receiptId, row.digest).ackVerified;
    return { row, integrity, issuedAt, retainedAt, fresh, acknowledged };
  });
  const latest = checked[0];
  const plausible = latest !== undefined && latest.issuedAt !== null && latest.retainedAt !== null
    && Date.parse(latest.issuedAt) <= now && Date.parse(latest.retainedAt) <= now;
  return {
    capturedAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(),
    scope: "installation_admin_legacy_unbound",
    retentionState: !latest ? "empty" : latest.integrity !== "matches" || !plausible ? "invalid" : latest.fresh ? "recent" : "stale",
    sampledReceiptCount: rows.length, recentRetainedCount: checked.filter(r => r.fresh).length,
    latestReceiptId: typeof latest?.row.receiptId === "string" ? latest.row.receiptId : null,
    latestIssuedAt: latest?.issuedAt ?? null, latestRetainedAt: latest?.retainedAt ?? null,
    digestIntegrity: latest?.integrity ?? "unavailable", transportConnected,
    sampledReceiptBoundAcknowledgements: checked.filter(r => r.acknowledged).length,
    sourceHostVerified: false, productionReady: false,
    blockers: [
      "Legacy ledger rows do not bind a verified physical issuer or owner; recent retention is not authenticated issuance.",
      "Receipt digests are unkeyed checksums, not signatures.",
      "Require fresh Mac mini Nucleus, SpiderClaw, PCM and VeriGate execution evidence plus enrolled Pi1-Sovereign receipts.",
      "Transport and stored receipt-bound acknowledgements do not establish current receiver custody or signed release acceptance.",
    ],
  };
}
