#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";

export const DEMO_VERSION = "gp-meza-critical-demo-v1";

export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function sha256(value) {
  return crypto.createHash("sha256").update(typeof value === "string" ? value : canonicalJson(value)).digest("hex");
}

function receipt(candidateId, decision, reasons, input, output) {
  const body = {
    schema: "gp.meza.critical-demo.receipt.v1",
    candidateId,
    demoVersion: DEMO_VERSION,
    decision,
    reasons: [...reasons].sort(),
    inputHash: sha256(input),
    output,
  };
  return { ...body, receiptHash: sha256(body) };
}

export function compileControlGraph(input) {
  const checks = Array.isArray(input?.checks) ? input.checks : [];
  const ids = new Set();
  const reasons = [];
  for (const check of checks) {
    if (!check?.id || ids.has(check.id)) reasons.push("INVALID_OR_DUPLICATE_CHECK_ID");
    else ids.add(check.id);
  }
  for (const check of checks) {
    for (const dependency of check.dependencies ?? []) {
      if (!ids.has(dependency)) reasons.push(`UNRESOLVED_DEPENDENCY:${check.id}:${dependency}`);
    }
  }
  const visiting = new Set();
  const visited = new Set();
  const byId = new Map(checks.map(check => [check.id, check]));
  const visit = id => {
    if (visiting.has(id)) { reasons.push(`DEPENDENCY_CYCLE:${id}`); return; }
    if (visited.has(id) || !byId.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id).dependencies ?? []) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of ids) visit(id);
  const output = {
    controlId: String(input?.controlId ?? ""),
    graphVersion: String(input?.graphVersion ?? ""),
    nodes: checks.map(check => ({
      id: check.id,
      evidenceInputIds: [...(check.evidenceInputIds ?? [])].sort(),
      dependencies: [...(check.dependencies ?? [])].sort(),
    })).sort((a, b) => a.id.localeCompare(b.id)),
  };
  return receipt("GP-MEZA-01", reasons.length ? "UNRESOLVED" : "EXECUTABLE", reasons, input, output);
}

export function evaluateEvidenceFitness(input) {
  const reasons = [];
  const collectedAt = Date.parse(input?.evidence?.collectedAt ?? "");
  const expiresAt = Date.parse(input?.evidence?.expiresAt ?? "");
  const observedAt = Date.parse(input?.observedAt ?? "");
  if (![collectedAt, expiresAt, observedAt].every(Number.isFinite)) reasons.push("INVALID_TIME");
  else {
    if (collectedAt > observedAt) reasons.push("COLLECTED_IN_FUTURE");
    if (expiresAt < observedAt) reasons.push("EVIDENCE_EXPIRED");
  }
  if (input?.evidence?.authority !== input?.requiredAuthority) reasons.push("AUTHORITY_MISMATCH");
  if (input?.evidence?.context !== input?.requiredContext) reasons.push("CONTEXT_MISMATCH");
  if (input?.evidence?.predecessorHash !== input?.expectedPredecessorHash) reasons.push("PREDECESSOR_MISMATCH");
  return receipt("GP-MEZA-02", reasons.length ? "REJECTED" : "ACCEPTED", reasons, input, {
    evidenceId: String(input?.evidence?.id ?? ""),
    observedAt: String(input?.observedAt ?? ""),
  });
}

export function reconcileDualView(input) {
  const reasons = [];
  const inside = input?.inside;
  const outside = input?.outside;
  if (!inside) reasons.push("INSIDE_VIEW_MISSING");
  if (!outside) reasons.push("OUTSIDE_VIEW_MISSING");
  const observedAt = Date.parse(input?.observedAt ?? "");
  const maxAgeMs = Number(input?.maxAgeMs);
  for (const [name, view] of [["INSIDE", inside], ["OUTSIDE", outside]]) {
    if (!view) continue;
    const viewAt = Date.parse(view.observedAt ?? "");
    if (!Number.isFinite(viewAt) || !Number.isFinite(observedAt) || !Number.isFinite(maxAgeMs)) reasons.push(`${name}_VIEW_TIME_INVALID`);
    else if (observedAt - viewAt > maxAgeMs) reasons.push(`${name}_VIEW_STALE`);
  }
  let decision = "AGREED";
  let nextAction = "NONE";
  if (reasons.length) { decision = "UNRESOLVED"; nextAction = "COLLECT_MISSING_OR_FRESH_VIEW"; }
  else if (inside.state !== outside.state || inside.evidenceHash !== outside.evidenceHash) {
    decision = "DISAGREEMENT";
    nextAction = "VERIFY_SOURCE_AND_PREDECESSOR";
    reasons.push("VIEW_STATE_OR_EVIDENCE_MISMATCH");
  }
  return receipt("GP-MEZA-03", decision, reasons, input, {
    subjectId: String(input?.subjectId ?? ""),
    insideState: inside?.state ?? null,
    outsideState: outside?.state ?? null,
    nextAction,
  });
}

export function composeAuditorProof(input) {
  const requested = [...new Set(input?.requestedControlIds ?? [])].sort();
  const permitted = [];
  const reasons = [];
  for (const controlId of requested) {
    const matches = (input?.evidence ?? []).filter(item => item.controlIds?.includes(controlId) && item.disclosureAllowed === true);
    if (!matches.length) reasons.push(`NO_PERMITTED_EVIDENCE:${controlId}`);
    for (const item of matches) {
      permitted.push({
        evidenceId: item.id,
        controlId,
        contentHash: item.contentHash,
        redactions: [...(item.redactions ?? [])].sort(),
      });
    }
  }
  permitted.sort((a, b) => `${a.controlId}:${a.evidenceId}`.localeCompare(`${b.controlId}:${b.evidenceId}`));
  const manifest = {
    requestId: String(input?.requestId ?? ""),
    requestedControlIds: requested,
    disclosures: permitted,
    verifier: "gp-meza-critical-demo-v1",
  };
  const output = { manifest, manifestHash: sha256(manifest) };
  return receipt("GP-MEZA-04", reasons.length ? "INCOMPLETE" : "COMPOSED", reasons, input, output);
}

export function verifyReceipt(value) {
  if (!value || typeof value !== "object") return false;
  const { receiptHash, ...body } = value;
  return typeof receiptHash === "string" && receiptHash === sha256(body);
}

export function runCriticalInstallDemo(observedAt = "2026-08-28T12:00:00.000Z") {
  const evidenceHash = sha256("gp-owned-critical-install-evidence");
  const receipts = [
    compileControlGraph({
      controlId: "GP-INSTALL-CRITICAL-01",
      graphVersion: "1.0.0",
      checks: [
        { id: "verify-package", dependencies: [], evidenceInputIds: ["package-hash"] },
        { id: "verify-readiness", dependencies: ["verify-package"], evidenceInputIds: ["readiness-probe"] },
      ],
    }),
    evaluateEvidenceFitness({
      observedAt,
      requiredAuthority: "installer",
      requiredContext: "critical-install",
      expectedPredecessorHash: sha256("install-predecessor"),
      evidence: {
        id: "install-evidence-01",
        collectedAt: "2026-08-28T11:55:00.000Z",
        expiresAt: "2026-08-28T12:05:00.000Z",
        authority: "installer",
        context: "critical-install",
        predecessorHash: sha256("install-predecessor"),
      },
    }),
    reconcileDualView({
      subjectId: "critical-install-target",
      observedAt,
      maxAgeMs: 600_000,
      inside: { state: "READY", evidenceHash, observedAt: "2026-08-28T11:58:00.000Z" },
      outside: { state: "READY", evidenceHash, observedAt: "2026-08-28T11:59:00.000Z" },
    }),
    composeAuditorProof({
      requestId: "critical-install-audit-01",
      requestedControlIds: ["GP-INSTALL-CRITICAL-01"],
      evidence: [{
        id: "install-evidence-01",
        controlIds: ["GP-INSTALL-CRITICAL-01"],
        disclosureAllowed: true,
        contentHash: evidenceHash,
        redactions: ["operator-private-note"],
      }],
    }),
  ];
  const body = {
    schema: "gp.meza.critical-install-demo.v1",
    demoVersion: DEMO_VERSION,
    evidenceClass: "local-deterministic-demonstration",
    targetReadinessEstablished: false,
    independentCertification: false,
    receipts,
  };
  return { ...body, reportHash: sha256(body), passed: receipts.every(verifyReceipt) && receipts.every(item => ["EXECUTABLE", "ACCEPTED", "AGREED", "COMPOSED"].includes(item.decision)) };
}

export function verifyReport(report) {
  if (!report || typeof report !== "object") return false;
  const { reportHash, passed: _passed, ...body } = report;
  return reportHash === sha256(body) && Array.isArray(report.receipts) && report.receipts.length === 4 && report.receipts.every(verifyReceipt);
}

const args = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  const report = runCriticalInstallDemo();
  if (args.includes("--verify-self")) {
    process.exit(verifyReport(report) && report.passed ? 0 : 1);
  }
  const outputIndex = args.indexOf("--output");
  if (outputIndex >= 0 && args[outputIndex + 1]) {
    fs.writeFileSync(args[outputIndex + 1], `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  } else {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  }
  process.exit(verifyReport(report) && report.passed ? 0 : 1);
}