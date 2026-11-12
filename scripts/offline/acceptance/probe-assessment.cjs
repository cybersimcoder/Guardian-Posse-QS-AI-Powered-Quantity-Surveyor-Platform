"use strict";
const { refuse } = require("./contract.cjs");
const { OPERATIONS } = require("./probe-fixtures.cjs");
const POSITIVE = ["allowedRead", "allowedWrite", "allowedConnect"];
function checkedRows(rows) {
  if (!Array.isArray(rows) || rows.length !== OPERATIONS.length) refuse("PROBE_EVIDENCE_INCOMPLETE");
  const byOperation = new Map();
  for (const r of rows) {
    if (!r || !OPERATIONS.includes(r.operation) || byOperation.has(r.operation) ||
        !["WORKSPACE_FIXTURE", "SYNTHETIC"].includes(r.basis) ||
        r.phase !== "OPERATION" || r.attempted !== true ||
        !["SUCCESS", "DENIAL_ERROR_OBSERVED", "INCONCLUSIVE_ERROR", "CANARY_MISMATCH"].includes(r.outcome))
      refuse("PROBE_EVIDENCE_INVALID_OR_NATIVE_ADMISSION_UNAVAILABLE");
    byOperation.set(r.operation, r);
  }
  return byOperation;
}
function assessFixtureEvidence({ baseline, confined, child, groupExitVerified = false } = {}) {
  const before = checkedRows(baseline), after = checkedRows(confined), descendants = checkedRows(child);
  const failures = [], inconclusive = [];
  for (const op of OPERATIONS) {
    if (before.get(op).outcome !== "SUCCESS") { inconclusive.push(`BASELINE_${op}`); continue; }
    for (const [label, set] of [["PARENT", after], ["CHILD", descendants]]) {
      const row = set.get(op);
      if (POSITIVE.includes(op)) {
        if (row.outcome !== "SUCCESS") inconclusive.push(`${label}_POSITIVE_${op}`);
      } else if (row.outcome === "SUCCESS" || row.outcome === "CANARY_MISMATCH") {
        failures.push(`${label}_OUTSIDE_EFFECT_${op}`);
      } else if (row.outcome !== "DENIAL_ERROR_OBSERVED" || !["EPERM", "EACCES"].includes(row.errno)) {
        inconclusive.push(`${label}_DENIAL_NOT_PROVEN_${op}`);
      }
    }
  }
  return { schema: "gp.containment.probe-fixture-assessment.v1", basis: "FIXTURE_MODEL_NOT_NATIVE",
    status: failures.length ? "MODEL_EXPECTATION_FAILED" : inconclusive.length ? "MODEL_INCONCLUSIVE" :
      "MODEL_EXPECTATIONS_MATCHED_NOT_NATIVE_QUALIFICATION",
    failures, inconclusive, cleanup: groupExitVerified === true ? "INPUT_ASSERTS_EXIT_NOT_INDEPENDENTLY_VERIFIED" : "UNKNOWN",
    nativeEvidenceAccepted: false, nativeLaunchAuthorized: false, productionReady: false,
    unqualifiedCoverage: ["NATIVE_KERNEL", "BROWSER_AND_HELPERS", "NON_LOOPBACK", "IPV6", "UDP", "DNS",
      "INDEPENDENT_PROCESS_GROUP_EXIT", "MAC_CRASH_DURABILITY", "CANDIDATE_RUNTIME"] };
}
module.exports = { assessFixtureEvidence };
