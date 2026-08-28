#!/usr/bin/env node

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const STEPS = [
  ["input", "INPUT-CR", "local.input.hash", "passed"],
  ["pcm", "NFSC-CR", "local.codec.deflate", "passed"],
  ["vg-a", "VGA-CR", "local.verigate.structural", "passed"],
  ["vg-b", "VGB-CR", "local.verigate.semantic", "passed"],
  ["governer", "GGAV-CR", "local.govrnd.decision", "passed"],
  ["spiderclaw", "SC2VG-CR", "local.agent.action-review", "degraded"],
  ["pi-mesh", "PCTHB-CR", "local.govrnd.dispatch-feedback", "queued"],
  ["evidence", "EVCC-CR", "local.evidence.projection", "passed"],
  ["compliance", "OICDB-CR", "local.compliance.posture", "passed"],
  ["legal", "SLNB-CR", "local.legal.references", "passed"],
  ["seal", "CRTA-CR", "local.audit.terminal-verification", "passed"],
];

const runId = "6dd73173-9608-4f5f-9db1-797da99b42ba";
const startedAt = "2026-08-28T12:00:00.000Z";
const request = {
  subject: "DOE facility governance demonstration",
  operation: "governed-decision",
  input: { source: "fixed-offline-fixture", execution: "structural-proof" },
};

const canonicalJson = (value) => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
};
const hash = (value) =>
  createHash("sha256").update(canonicalJson(value)).digest("hex");

let predecessorHash = hash(`governance-proof:${runId}:genesis`);
const receipts = STEPS.map(([stepId, receiptId, capability, status], index) => {
  const inputPayload =
    index === 0 ? request : { runId, predecessorHash, fixtureStep: stepId };
  let result = { fixture: true, stepId, accepted: status === "passed" };
  let failureReason = null;
  let replay = null;
  if (stepId === "spiderclaw") {
    failureReason = "relay down; queued for replay";
    replay = {
      capability: "relay.replay",
      runId,
      reason: failureReason,
      endpoint: `/api/gpcr/governance-runs/${runId}/replay`,
      method: "POST",
    };
  }
  if (stepId === "pi-mesh") {
    failureReason = "relay unavailable; work queued";
    replay = {
      capability: "relay.replay",
      runId,
      reason: failureReason,
      endpoint: `/api/gpcr/governance-runs/${runId}/replay`,
      method: "POST",
    };
  }
  if (stepId === "evidence") {
    result = {
      packageId: `GP-GOV-EP-${runId}`,
      generatedAt: startedAt,
      subject: request.subject,
      source: "governance-run",
      chainRoot: "e".repeat(64),
      chainRootAlgorithm: "SHA-256 structural fixture",
      receiptIds: STEPS.slice(0, index).map((step) => step[1]),
      status: "projected",
      disclaimer: "Synthetic fixed fixture; not certification evidence.",
    };
  }
  const outputPayload = {
    runId,
    receiptId,
    status,
    result,
    failureReason,
  };
  const receipt = {
    step_index: index,
    step_id: stepId,
    receipt_id: receiptId,
    capability,
    status,
    input_hash: hash(inputPayload),
    input_payload: inputPayload,
    output_hash: hash(outputPayload),
    output_payload: outputPayload,
    predecessor_hash: predecessorHash,
    audit_log_id: 100 + index,
    result,
    failure_reason: failureReason,
    replay,
    created_at: new Date(Date.parse(startedAt) + index * 1000).toISOString(),
  };
  predecessorHash = receipt.output_hash;
  return receipt;
});

const candidateHash = hash({
  runId,
  subject: request.subject,
  steps: receipts.slice(0, 10).map((receipt) => [
    receipt.receipt_id,
    receipt.output_hash,
    receipt.status,
  ]),
});
receipts[10].result = {
  candidateHash,
  stream: `governance-proof:${runId}`,
};
receipts[10].output_payload = {
  runId,
  receiptId: receipts[10].receipt_id,
  status: receipts[10].status,
  result: receipts[10].result,
  failureReason: null,
};
receipts[10].output_hash = hash(receipts[10].output_payload);

const exported = {
  contract: "GP-GOVERNANCE-EVIDENCE/v1",
  runId,
  status: "degraded",
  request,
  receipts,
  evidenceProjection: receipts[7].result,
  relay: {
    state: "queued",
    replayedAt: null,
    replayAuditId: null,
    lastReplayError: null,
  },
  terminal: {
    candidateHash,
    verified: true,
    failureReason: null,
  },
  timestamps: {
    startedAt,
    finishedAt: "2026-08-28T12:00:15.000Z",
  },
  trustBoundaries: {
    structuralOnly: true,
    provenanceAuthenticated: false,
    auditHmacVerifiedOffline: false,
    hardwareRooted: false,
    legalConclusion: false,
    complianceCertification: false,
  },
  verification: {
    status: "PASS",
    summary:
      "The server reconstructed the complete owner-scoped eleven-receipt export. Run the independent offline verifier to recompute structural integrity.",
    boundaries: [
      "structural consistency only",
      "origin and signer authenticity not established",
      "audit HMAC not verified offline",
    ],
    failures: [],
  },
};

const fixture = { ...exported, exportDigest: hash(exported) };
const target = resolve(
  process.cwd(),
  process.argv[2] ?? "fixtures/governance-offline-fixed-v1.json",
);
writeFileSync(target, `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
console.log(target);