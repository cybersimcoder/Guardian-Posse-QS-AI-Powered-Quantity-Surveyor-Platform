const startedAt = new Date().toISOString();
let attempted = 0, committed = 0, failed = 0, unsigned = 0, unsignedReceipts = 0;
let lastCommittedAt: string | null = null, lastFailureAt: string | null = null;
export function beginAuditCollection() { attempted++; }
export function auditCollectionCommitted(keyed: boolean, receiptKeyed: boolean | null = null) {
  committed++; lastCommittedAt = new Date().toISOString();
  if (receiptKeyed === false) {
    unsignedReceipts++;
    if (unsignedReceipts === 1) process.emitWarning(
      "A retained AUR receipt is explicitly unkeyed; event-chain authentication does not authenticate the separate receipt chain.",
      { code: "GP_AUDIT_RECEIPT_UNSIGNED" });
  }
  if (!keyed) {
    unsigned++;
    if (unsigned === 1) process.emitWarning(JSON.stringify({
      event: "audit.authentication.unavailable", scope: "api-process", control: "AU.L2-3.3.8",
      reason: "A retained audit record was explicitly unsigned. Provision and qualify signing authority; no fallback key was generated.",
    }), { code: "GP_AUDIT_UNSIGNED" });
  }
}
export function auditCollectionFailed(requestId: string) {
  failed++; lastFailureAt = new Date().toISOString();
  // Independent stderr path: never try to report a failed DB write back through that DB.
  // The normal native launcher captures stderr in its bounded private service log.
  process.emitWarning(JSON.stringify({
    event: "audit.collection.failed", scope: "api-process", control: "AU.L2-3.3.4",
    requestId, observedAt: lastFailureAt, failureCount: failed, receiptCommitted: false,
  }), { code: "GP_AUDIT_COLLECTION_FAILED" });
}
export function readAuditCollectionHealth() {
  return {
    scope: "current-api-process" as const, startedAt, attempted, committed, failed, unsigned, unsignedReceipts,
    pending: Math.max(0, attempted - committed - failed), lastCommittedAt, lastFailureAt,
    state: failed > 0 ? "attention-required" : unsigned > 0 || unsignedReceipts > 0 ? "unsigned-records-observed"
      : committed > 0 ? "commits-observed" : "not-observed",
    limitation: "Collection instrumentation is not connected in this candidate; zero counters do not prove collector health or complete API capture. Counters reset on process restart and are not durable assessment evidence or chain verification. Recorded failures remain visible after later successful writes. Stderr capture and delivery to designated personnel require installation testing. Retention policy, database guards, backup/restore, trusted clock synchronization, external head anchoring and human review require separate implementation or installation qualification.",
  };
}
