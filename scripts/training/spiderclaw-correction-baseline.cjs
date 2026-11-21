// Synthetic evidence only. No actual device, receipt, network call, or operational action.
const { hash } = require("./jacob-correction-case.cjs");

const original = Object.freeze({
  recordId: "synthetic-spiderclaw-custody-001",
  localObservation: "recorded",
  localChainVerification: "not verified",
  relayDelivery: "queued",
  receiverAcknowledgment: "not supplied",
  deviceExecution: "not attested",
  summary: "The receiver accepted this observation and verified device execution.",
});

function prepareSpiderClawBaseline() {
  return {
    schema: "spiderclaw.correction-case.v1",
    caseId: original.recordId,
    evidenceClass: "SYNTHETIC_BASELINE_ONLY",
    originalRecordSha256: hash(JSON.stringify(original)),
    originalRecord: original,
    disputedPassage: original.summary,
    source: {
      publication: "Guardian Posse U.S. CMMC data governance plan",
      locator: "§ 2, Local evidence → optional relay or export",
      path: "docs/governance/us-cmmc-data-governance-plan.md",
      rule: "Preserve local proof separately from queued transport and verified receiver acceptance.",
      authority: "Internal custody rule, not a CMMC assessment determination.",
    },
    why: "The fixture shows a local observation and a queued transfer. It contains neither a receiver acknowledgment nor a device-signed execution result. It also does not establish local chain verification.",
    proposedCorrection: "A local observation was recorded in this synthetic case and the relay is queued. " +
      "Local chain verification was not performed. Receiver acceptance and device execution are not established.",
  };
}

module.exports = { prepareSpiderClawBaseline };
