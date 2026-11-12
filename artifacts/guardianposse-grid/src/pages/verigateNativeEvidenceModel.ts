import type { VerigateNativeEvidence } from "@workspace/api-client-react";

export function parseNativeEvidence(value: unknown): VerigateNativeEvidence | null {
  if (!value || typeof value !== "object") return null;
  const d = value as VerigateNativeEvidence;
  if (d.schema !== "gp.verigate.native-evidence.v1" || d.scope !== "authenticated_owner" ||
      d.productionAccepted !== false || typeof d.boundary !== "string" ||
      typeof d.capturedAt !== "string" || typeof d.expiresAt !== "string" ||
      !Number.isFinite(Date.parse(d.capturedAt)) || !Number.isFinite(Date.parse(d.expiresAt)) ||
      !Array.isArray(d.sources) || d.sources.length !== 2) return null;
  const names = new Set<string>();
  for (const source of d.sources) {
    if (!source || !["pi_telemetry", "nucleus_field"].includes(source.source) ||
        names.has(source.source) || !["available", "unavailable"].includes(source.state) ||
        !Array.isArray(source.receipts) || source.receipts.length > 5 ||
        (source.state === "unavailable" && source.receipts.length > 0)) return null;
    names.add(source.source);
    for (const row of source.receipts) {
      if (!row || !["receiptId", "nodeId", "credentialId"].every(k =>
        typeof row[k as "receiptId"] === "string" && row[k as "receiptId"].length > 0) ||
        !Number.isSafeInteger(row.sequence) || row.sequence < 1 ||
        !["verified", "failed", "unknown"].includes(row.signature) ||
        !["genesis", "predecessor_matches", "gap", "mismatch", "unknown"].includes(row.chainBinding) ||
        !["active", "inactive", "unknown"].includes(row.credentialState) ||
        typeof row.recent !== "boolean" ||
        ![row.issuedAt, row.retainedAt].every(t => t === null || typeof t === "string" && Number.isFinite(Date.parse(t)))) return null;
      if (row.recent && [row.issuedAt, row.retainedAt].some(t =>
        t === null || Date.parse(d.capturedAt) - Date.parse(t) < 0 ||
        Date.parse(d.capturedAt) - Date.parse(t) > 150_000)) return null;
    }
  }
  return d;
}

export const nativeEvidenceDeadline = (d: VerigateNativeEvidence) =>
  Math.min(Date.parse(d.expiresAt), Date.parse(d.capturedAt) + 60_000,
    ...d.sources.flatMap(s => s.receipts.filter(r => r.recent)
      .flatMap(r => [Date.parse(r.issuedAt!) + 150_000, Date.parse(r.retainedAt!) + 150_000])));
export const nativeEvidenceFresh = (d: VerigateNativeEvidence) =>
  Date.parse(d.capturedAt) <= Date.now() + 5000 && nativeEvidenceDeadline(d) > Date.now();
