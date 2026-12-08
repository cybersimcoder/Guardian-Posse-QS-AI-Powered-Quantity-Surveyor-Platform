import { retainCollectorWarning } from "./auditWarningCustody.js";
import { auditFailureDiagnostics } from "./auditFailureDiagnostics.js";

const startedAt = new Date().toISOString();
let attempted = 0, committed = 0, failed = 0, skipped = 0, unsigned = 0, unsignedReceipts = 0;
let lastCommittedAt: string | null = null, lastFailureAt: string | null = null;
type CapturePhase = "started" | "completed" | "interrupted" | "capacity" | "admission" | "terminal" | "delivery-pending" | "non-durable-delivery";
const capture: Record<CapturePhase, number> = {
  started: 0, completed: 0, interrupted: 0, capacity: 0, admission: 0, terminal: 0, "delivery-pending": 0, "non-durable-delivery": 0,
};
export type GovernorRecoveryReport = { selected: number; recovered: number; skipped: number; failed: number; scanFailed: boolean };
let recovery: { observedAt: string | null; lastPass: GovernorRecoveryReport | null; failedPasses: number; unknownRetained: number } =
  { observedAt: null, lastPass: null, failedPasses: 0, unknownRetained: 0 };
export function observeAuditCapture(phase: CapturePhase, requestId?: string) {
  capture[phase]++;
  if (phase !== "started" && phase !== "completed" && phase !== "interrupted") {
    lastFailureAt = new Date().toISOString();
    void retainCollectorWarning(`capture-${phase}`, requestId);
  }
}
export function observeGovernorRecovery(report: GovernorRecoveryReport) {
  if (report.scanFailed || report.failed > 0) void retainCollectorWarning("recovery-failed");
  if (report.recovered > 0) void retainCollectorWarning("recovery-unknown");
  if (report.scanFailed || report.failed > 0) lastFailureAt = new Date().toISOString();
  recovery = { observedAt: new Date().toISOString(), lastPass: { ...report },
    failedPasses: recovery.failedPasses + Number(report.scanFailed || report.failed > 0),
    unknownRetained: recovery.unknownRetained + report.recovered };
}
export async function observeAuditDelivery<T extends { keyed: boolean; receiptKeyed: boolean | null }>(
  requestId: string, write: () => Promise<T | null>,
): Promise<T | null> {
  beginAuditCollection();
  try {
    const result = await write();
    if (result) auditCollectionCommitted(result.keyed, result.receiptKeyed);
    else skipped++;
    return result;
  } catch (error) { auditCollectionFailed(requestId, error); throw error; }
}
export function beginAuditCollection() { attempted++; }
export function auditCollectionCommitted(keyed: boolean, receiptKeyed: boolean | null = null) {
  committed++; lastCommittedAt = new Date().toISOString();
  if (receiptKeyed === false) {
    unsignedReceipts++;
    void retainCollectorWarning("unsigned-receipt");
    if (unsignedReceipts === 1) process.emitWarning(
      "A retained AUR receipt is explicitly unkeyed; event-chain authentication does not authenticate the separate receipt chain.",
      { code: "GP_AUDIT_RECEIPT_UNSIGNED" });
  }
  if (!keyed) {
    unsigned++;
    void retainCollectorWarning("unsigned-event");
    if (unsigned === 1) process.emitWarning(JSON.stringify({
      event: "audit.authentication.unavailable", scope: "api-process", control: "AU.L2-3.3.8",
      reason: "A retained audit record was explicitly unsigned. Provision and qualify signing authority; no fallback key was generated.",
    }), { code: "GP_AUDIT_UNSIGNED" });
  }
}
export function auditCollectionFailed(requestId: string, error?: unknown) {
  failed++; lastFailureAt = new Date().toISOString();
  void retainCollectorWarning("delivery-unconfirmed", requestId);
  // Independent stderr path: never try to report a failed DB write back through that DB.
  // The normal native launcher captures stderr in its bounded private service log.
  process.emitWarning(JSON.stringify({
    event: "audit.collection.failed", scope: "api-process", control: "AU.L2-3.3.4",
    requestId, observedAt: lastFailureAt, failureCount: failed, commitConfirmed: false,
    phase: "delivery", ...auditFailureDiagnostics(error),
  }), { code: "GP_AUDIT_COLLECTION_FAILED" });
}
export function readAuditCollectionHealth() {
  return {
    scope: "current-api-process" as const, startedAt, attempted, committed, failed, skipped, unsigned, unsignedReceipts,
    capture: { ...capture }, recovery: { ...recovery, lastPass: recovery.lastPass && { ...recovery.lastPass } },
    pending: Math.max(0, attempted - committed - failed - skipped), lastCommittedAt, lastFailureAt,
    state: failed > 0 || Object.entries(capture).some(([phase, count]) => !["started", "completed", "interrupted"].includes(phase) && count > 0)
      || recovery.failedPasses > 0 || recovery.unknownRetained > 0 ? "attention-required" : unsigned > 0 || unsignedReceipts > 0 ? "unsigned-records-observed"
      : committed > 0 ? "commits-observed" : "not-observed",
    limitation: "Current-process API audit delivery attempts only, including manual replay; skipped attempts wrote no event in this attempt. Failed deliveries include unconfirmed commit outcomes, not proven rollbacks. Capture counters describe HTTP lifecycle stages and warnings, not unique failed actions. Commits are counted only after transaction acknowledgement; stored keyed labels are not cryptographic verification. Zero counters do not prove complete capture. Counters and sticky failures reset on process restart, are not durable alerts, and omit other writers/processes and pre-admission losses. Recovery unknowns are retained uncertainty, never automatic retries. Stderr delivery, durable alert custody, retention/restore, external head anchoring and installed/native acceptance require separate qualification.",
  };
}
