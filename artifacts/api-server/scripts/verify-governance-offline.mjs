#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const EXPECTED_STEPS = [
  ["input", "INPUT-CR", "local.input.hash"],
  ["pcm", "NFSC-CR", "local.codec.deflate"],
  ["vg-a", "VGA-CR", "local.verigate.structural"],
  ["vg-b", "VGB-CR", "local.verigate.semantic"],
  ["governer", "GGAV-CR", "local.govrnd.decision"],
  ["spiderclaw", "SC2VG-CR", "local.agent.action-review"],
  ["pi-mesh", "PCTHB-CR", "local.govrnd.dispatch-feedback"],
  ["evidence", "EVCC-CR", "local.evidence.projection"],
  ["compliance", "OICDB-CR", "local.compliance.posture"],
  ["legal", "SLNB-CR", "local.legal.references"],
  ["seal", "CRTA-CR", "local.audit.terminal-verification"],
];

const DIGEST = /^[0-9a-f]{64}$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(["passed", "queued", "degraded", "failed", "skipped"]);

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}

function sha256Json(value) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function equalJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function addCheck(checks, id, valid, detail) {
  checks.push({ id, valid: Boolean(valid), detail });
}

export function verifyGovernanceEvidence(payload) {
  const checks = [];
  const warnings = [
    "This verifies offline structural consistency only.",
    "Origin, signer authenticity, and audit HMAC are not established by this unsigned export.",
  ];
  const objectValid = Boolean(payload && typeof payload === "object" && !Array.isArray(payload));
  addCheck(checks, "schema.object", objectValid, objectValid ? "root object present" : "root must be an object");
  if (!objectValid) return report(payload, checks, warnings);

  const root = payload;
  addCheck(
    checks,
    "schema.contract",
    root.contract === "GP-GOVERNANCE-EVIDENCE/v1",
    "portable governance evidence contract",
  );
  addCheck(checks, "run.id", UUID.test(root.runId ?? ""), "runId must be a UUID");
  addCheck(
    checks,
    "run.status",
    ["completed", "degraded", "failed"].includes(root.status),
    "run status must use the governance contract",
  );

  const request =
    root.request && typeof root.request === "object" && !Array.isArray(root.request)
      ? root.request
      : null;
  addCheck(
    checks,
    "request.shape",
    Boolean(
      request &&
        typeof request.subject === "string" &&
        typeof request.operation === "string" &&
        Object.prototype.hasOwnProperty.call(request, "input"),
    ),
    "normalized governed request retained",
  );

  const receipts = Array.isArray(root.receipts) ? root.receipts : [];
  addCheck(
    checks,
    "receipts.count",
    receipts.length === EXPECTED_STEPS.length,
    `expected ${EXPECTED_STEPS.length} receipts`,
  );
  const uniqueIndices = new Set(receipts.map((receipt) => receipt?.step_index));
  const uniqueReceiptIds = new Set(receipts.map((receipt) => receipt?.receipt_id));
  addCheck(
    checks,
    "receipts.unique",
    uniqueIndices.size === receipts.length && uniqueReceiptIds.size === receipts.length,
    "step indices and receipt IDs must be unique",
  );

  let predecessor = sha256Json(`governance-proof:${root.runId}:genesis`);
  let receiptContractValid = receipts.length === EXPECTED_STEPS.length;
  let inputHashesValid = receiptContractValid;
  let outputHashesValid = receiptContractValid;
  let predecessorValid = receiptContractValid;
  let auditReferencesValid = receiptContractValid;
  let replayIdentityValid = true;

  for (let index = 0; index < receipts.length; index += 1) {
    const receipt = receipts[index];
    const expected = EXPECTED_STEPS[index];
    if (!receipt || typeof receipt !== "object" || !expected) {
      receiptContractValid = false;
      inputHashesValid = false;
      outputHashesValid = false;
      predecessorValid = false;
      continue;
    }
    receiptContractValid &&=
      receipt.step_index === index &&
      receipt.step_id === expected[0] &&
      receipt.receipt_id === expected[1] &&
      receipt.capability === expected[2] &&
      STATUSES.has(receipt.status) &&
      receipt.result !== null &&
      typeof receipt.result === "object" &&
      !Array.isArray(receipt.result) &&
      (receipt.failure_reason === null || typeof receipt.failure_reason === "string");
    inputHashesValid &&=
      DIGEST.test(receipt.input_hash ?? "") &&
      sha256Json(receipt.input_payload) === receipt.input_hash;
    const outputPayload = receipt.output_payload;
    outputHashesValid &&=
      outputPayload !== null &&
      typeof outputPayload === "object" &&
      !Array.isArray(outputPayload) &&
      outputPayload.runId === root.runId &&
      outputPayload.receiptId === receipt.receipt_id &&
      outputPayload.status === receipt.status &&
      equalJson(outputPayload.result, receipt.result) &&
      (outputPayload.failureReason === null ||
        typeof outputPayload.failureReason === "string") &&
      DIGEST.test(receipt.output_hash ?? "") &&
      sha256Json(outputPayload) === receipt.output_hash;
    predecessorValid &&=
      DIGEST.test(receipt.predecessor_hash ?? "") &&
      receipt.predecessor_hash === predecessor;
    auditReferencesValid &&=
      receipt.audit_log_id === null ||
      (Number.isInteger(receipt.audit_log_id) && receipt.audit_log_id > 0);
    if (receipt.replay !== null && receipt.replay !== undefined) {
      const replay = receipt.replay;
      replayIdentityValid &&=
        typeof replay === "object" &&
        replay.runId === root.runId &&
        replay.capability === "relay.replay" &&
        replay.method === "POST" &&
        replay.endpoint ===
          `/api/gpcr/governance-runs/${encodeURIComponent(root.runId)}/replay`;
    }
    predecessor = receipt.output_hash;
  }

  addCheck(checks, "receipts.contract", receiptContractValid, "ordered step identities and statuses match");
  addCheck(checks, "receipts.input-hashes", inputHashesValid, "all retained input preimages recompute");
  addCheck(checks, "receipts.output-hashes", outputHashesValid, "all output commitments recompute");
  addCheck(checks, "receipts.predecessors", predecessorValid, "receipt predecessor chain is intact");
  addCheck(checks, "receipts.audit-references", auditReferencesValid, "audit references are bounded identifiers");
  addCheck(checks, "replay.identity", replayIdentityValid, "replay metadata is bound to this run");

  addCheck(
    checks,
    "request.input-binding",
    Boolean(request && receipts[0] && equalJson(receipts[0].input_payload, request)),
    "INPUT-CR preimage equals the exported governed request",
  );
  addCheck(
    checks,
    "evidence.projection",
    Boolean(receipts[7] && equalJson(receipts[7].result, root.evidenceProjection)),
    "EVCC-CR result equals the exported evidence projection",
  );

  const seal = receipts[10];
  const candidateHash = sha256Json({
    runId: root.runId,
    subject: request?.subject,
    steps: receipts.slice(0, 10).map((receipt) => [
      receipt?.receipt_id,
      receipt?.output_hash,
      receipt?.status,
    ]),
  });
  addCheck(
    checks,
    "terminal.candidate",
    Boolean(
      seal &&
        DIGEST.test(candidateHash) &&
        seal.result?.candidateHash === candidateHash &&
        root.terminal?.candidateHash === candidateHash,
    ),
    "terminal candidate is recomputed from the first ten receipts",
  );

  const allAudited = receipts.every(
    (receipt) => Number.isInteger(receipt?.audit_log_id) && receipt.audit_log_id > 0,
  );
  const hasQueued = receipts.some(
    (receipt) => receipt?.status === "queued" || receipt?.status === "degraded",
  );
  const hasFailure = receipts.some(
    (receipt) => receipt?.status === "failed" || receipt?.status === "skipped",
  );
  const terminalSealed =
    seal?.step_id === "seal" &&
    seal.status === "passed" &&
    Number.isInteger(seal.audit_log_id) &&
    seal.audit_log_id > 0;
  const expectedStatus =
    terminalSealed && root.terminal?.verified === true && allAudited && !hasFailure
      ? hasQueued
        ? "degraded"
        : "completed"
      : "failed";
  addCheck(
    checks,
    "run.status-semantics",
    root.status === expectedStatus,
    "run status matches receipt, audit-reference, relay-degradation, and terminal facts",
  );

  const boundaries = root.trustBoundaries;
  addCheck(
    checks,
    "trust.boundaries",
    Boolean(
      boundaries &&
        boundaries.structuralOnly === true &&
        boundaries.provenanceAuthenticated === false &&
        boundaries.auditHmacVerifiedOffline === false &&
        boundaries.hardwareRooted === false &&
        boundaries.legalConclusion === false &&
        boundaries.complianceCertification === false,
    ),
    "unsigned structural-only boundaries are explicit",
  );
  addCheck(
    checks,
    "timestamps",
    Boolean(
      root.timestamps &&
        !Number.isNaN(Date.parse(root.timestamps.startedAt)) &&
        !Number.isNaN(Date.parse(root.timestamps.finishedAt)) &&
        Date.parse(root.timestamps.finishedAt) >= Date.parse(root.timestamps.startedAt),
    ),
    "run timestamps are ordered ISO timestamps",
  );

  const unsigned = { ...root };
  delete unsigned.exportDigest;
  addCheck(
    checks,
    "export.digest",
    DIGEST.test(root.exportDigest ?? "") && sha256Json(unsigned) === root.exportDigest,
    "whole-export SHA-256 recomputes",
  );
  return report(root, checks, warnings);
}

function report(payload, checks, warnings) {
  const passed = checks.filter((check) => check.valid).length;
  const failed = checks.length - passed;
  return {
    schema: "gp-governance-offline-verification/v1",
    valid: failed === 0,
    status: failed === 0 ? "PASS" : "FAIL",
    runId:
      payload && typeof payload === "object" && typeof payload.runId === "string"
        ? payload.runId
        : null,
    checks,
    failures: checks.filter((check) => !check.valid).map((check) => check.id),
    warnings,
    summary: { passed, failed, warnings: warnings.length },
    boundaries: {
      structuralOnly: true,
      provenanceAuthenticated: false,
      auditHmacVerifiedOffline: false,
      hardwareRooted: false,
      legalConclusion: false,
      complianceCertification: false,
    },
  };
}

function usage() {
  console.error("Usage: node verify-governance-offline.mjs [--json] <evidence.json>");
}

function main() {
  const args = process.argv.slice(2);
  const json = args[0] === "--json";
  const file = json ? args[1] : args[0];
  if (!file || args.length !== (json ? 2 : 1)) {
    usage();
    process.exit(2);
  }
  let payload;
  try {
    payload = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    const result = {
      schema: "gp-governance-offline-verification/v1",
      valid: false,
      status: "FAIL",
      checks: [
        {
          id: "fixture.readable",
          valid: false,
          detail: error instanceof Error ? error.message : String(error),
        },
      ],
      failures: ["fixture.readable"],
      warnings: [],
      summary: { passed: 0, failed: 1, warnings: 0 },
    };
    if (json) console.log(JSON.stringify(result));
    else console.error("Governance offline structural verification FAIL");
    process.exit(1);
  }

  let result;
  try {
    result = verifyGovernanceEvidence(payload);
  } catch (error) {
    result = {
      schema: "gp-governance-offline-verification/v1",
      valid: false,
      status: "FAIL",
      runId: payload?.runId ?? null,
      checks: [
        {
          id: "fixture.malformed",
          valid: false,
          detail: error instanceof Error ? error.message : String(error),
        },
      ],
      failures: ["fixture.malformed"],
      warnings: ["Malformed nested evidence prevented complete verification."],
      summary: { passed: 0, failed: 1, warnings: 1 },
    };
  }
  if (json) {
    console.log(JSON.stringify(result));
  } else {
    console.log(
      `Governance offline structural verification ${result.valid ? "PASS" : "FAIL"}`,
    );
    console.log(`Run: ${result.runId ?? "unknown"}`);
    console.log(
      `Checks: ${result.summary.passed} passed, ${result.summary.failed} failed`,
    );
    for (const warning of result.warnings) console.log(`WARN ${warning}`);
  }
  process.exit(result.valid ? 0 : 1);
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href) main();