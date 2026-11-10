#!/usr/bin/env node
// Offline, dependency-free verifier. The expected fingerprint must be pinned
// separately by the viewer. Valid demo signatures do not establish issuer trust.
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const canonical = value => value === null || typeof value !== "object" ? JSON.stringify(value) :
  Array.isArray(value) ? `[${value.map(canonical).join(",")}]` :
    `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
const requireThat = (value, reason) => { if (!value) throw Error(reason); };

export function verifyOfficeDemo(bundle, expectedFingerprint) {
  requireThat(/^[a-f0-9]{64}$/.test(expectedFingerprint ?? ""), "A separately pinned demo-key SHA-256 fingerprint is required.");
  requireThat(bundle?.schema === "gp.office-demo.run.v1" && bundle.mode === "sandbox-qualification", "Unsupported demonstration schema or mode.");
  const publicDer = Buffer.from(bundle.publicKeySpkiBase64, "base64");
  requireThat(sha(publicDer) === expectedFingerprint && bundle.keyFingerprint === expectedFingerprint, "Demo signing key does not match the expected fingerprint.");
  const key = createPublicKey({ key: publicDer, format: "der", type: "spki" });
  requireThat(key.asymmetricKeyType === "ed25519", "Ed25519 is required.");
  requireThat(Array.isArray(bundle.receipts) && bundle.receipts.length === 3, "All three ordered receipts are required.");
  let predecessor = "0".repeat(64);
  for (const [index, receipt] of bundle.receipts.entries()) {
    const expected = ["allowed", "denied", "expired"][index];
    requireThat(typeof receipt.payloadJson === "string" && receipt.payloadJson.length <= 32768, "Invalid receipt size.");
    requireThat(sha(receipt.payloadJson) === receipt.receiptHash, "Receipt hash mismatch.");
    requireThat(verify(null, Buffer.from("gp.office-demo.receipt.v1\n" + receipt.payloadJson),
      key, Buffer.from(receipt.signatureBase64, "base64")), "Receipt signature invalid.");
    const payload = JSON.parse(receipt.payloadJson);
    requireThat(canonical(payload) === receipt.payloadJson, "Receipt is not canonical.");
    requireThat(payload.schema === "gp.office-demo.receipt.v1" && payload.mode === "sandbox-qualification" &&
      payload.runId === bundle.runId && payload.sequence === index + 1 &&
      payload.runCreatedAt === bundle.createdAt &&
      payload.caseId === expected && payload.decision === expected, "Receipt run, order or outcome mismatch.");
    requireThat(payload.predecessorHash === predecessor && receipt.predecessorHash === predecessor, "Receipt chain mismatch.");
    for (const field of ["caseId", "decision", "reason", "resourceId", "bytesRead", "gateOpenCalls"])
      requireThat(payload[field] === receipt[field], "Displayed outcome does not match signed payload.");
    requireThat(sha(canonical(payload.policy)) === payload.policyDigest &&
      sha(canonical(payload.request)) === payload.requestDigest, "Request or policy binding mismatch.");
    const nuclear = payload.policy?.mode === "generated-nuclear-records";
    const approved = nuclear ? "radiological-survey-summary" : "team-memo";
    const restricted = nuclear ? "restricted-release-package" : "payroll-sample";
    const expectedGrant = nuclear
      ? { projectId: "nuclear-governance", agentId: "radiological-review-agent", taskId: "radiological-survey-review", toolId: "nuclear.records.inspect", action: "read" }
      : { projectId: "demo-office", agentId: "office-assistant-demo", taskId: "office-summary", toolId: "office.document.inspect", action: "read" };
    requireThat(payload.actor === expectedGrant.agentId && payload.taskId === expectedGrant.taskId &&
      payload.toolId === expectedGrant.toolId && payload.action === "read" &&
      Object.entries(expectedGrant).every(([k, v]) => payload.grant?.[k] === v) &&
      canonical(payload.grant.resourceIds) === canonical([approved]), "Wrong governed operation or grant.");
    if (nuclear) {
      const expectedEvents = expected === "allowed"
        ? ["request_received", "policy_evaluated", "lease_checked", "resource_opened", "resource_read", "receipt_prepared"]
        : expected === "denied" ? ["request_received", "policy_evaluated", "receipt_prepared"]
          : ["request_received", "policy_evaluated", "lease_checked", "receipt_prepared"];
      requireThat(Array.isArray(payload.executionLog) && payload.executionLog.length === expectedEvents.length &&
        payload.executionLog.every((e, i) => e.sequence === i + 1 && e.eventType === expectedEvents[i] &&
          Number.isFinite(Date.parse(e.recordedAt)) && Date.parse(e.recordedAt) >= Date.parse(bundle.createdAt) &&
          Date.parse(e.recordedAt) <= Date.parse(payload.createdAt) &&
          (i === 0 || Date.parse(e.recordedAt) >= Date.parse(payload.executionLog[i - 1].recordedAt))), "Signed execution log is incomplete or out of order.");
      requireThat(payload.nuclearContext?.recordOrigin === "generated-training-records" &&
        payload.nuclearContext?.facilityConnected === false, "Nuclear record provenance is missing.");
    }
    requireThat(Number.isSafeInteger(payload.bytesRead) && Number.isSafeInteger(payload.gateOpenCalls), "Invalid observation counts.");
    if (expected === "allowed") {
      requireThat(payload.resourceId === approved && payload.reason === "within_scope" &&
        payload.bytesRead > 0 && payload.bytesRead <= 65536 && payload.gateOpenCalls === 1 &&
        payload.sourceSha256 === payload.request.resourceSha256 && /^[a-f0-9]{64}$/.test(payload.sourceSha256),
      "Allowed read evidence is incomplete.");
    } else {
      requireThat(payload.bytesRead === 0 && payload.gateOpenCalls === 0 && payload.sourceSha256 === null,
        "Blocked outcome reports resource access.");
      requireThat(payload.reason === (expected === "denied" ? "resource_not_allowed" : "approval_expired") &&
        payload.resourceId === (expected === "denied" ? restricted : approved), "Wrong negative-control reason.");
    }
    predecessor = receipt.receiptHash;
  }
  return {
    signatureVerification: "PASS_FOR_PINNED_DEMO_KEY", runId: bundle.runId,
    outcomes: ["allowed", "denied", "expired"],
    trust: "Per-run key signatures only; no enrolled issuer, physical Mac/Pi acceptance, independent OS observer or facility connection established.",
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [file, fingerprint, ...extra] = process.argv.slice(2);
    requireThat(file && !extra.length, "Usage: node office-demo-verifier.mjs BUNDLE.json EXPECTED_KEY_SHA256");
    if (file !== "-") requireThat(statSync(file).isFile() && statSync(file).size <= 262144, "Bundle must be a file no larger than 256 KiB.");
    const text = readFileSync(file === "-" ? 0 : file, "utf8");
    requireThat(Buffer.byteLength(text) <= 262144, "Bundle is too large.");
    process.stdout.write(JSON.stringify(verifyOfficeDemo(JSON.parse(text), fingerprint), null, 2) + "\n");
  } catch (error) {
    process.stderr.write("Verification FAILED: " + error.message + "\n");
    process.exitCode = 1;
  }
}
