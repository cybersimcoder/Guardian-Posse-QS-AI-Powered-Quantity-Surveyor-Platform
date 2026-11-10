import { describe, it, expect, beforeAll } from "vitest";
import { webcrypto } from "node:crypto";
import { verifyOfficeDemoRun, canonicalJson, RECEIPT_DOMAIN, GENESIS_HASH, toHex } from "./office-demo-verifier";

const subtle = webcrypto.subtle as unknown as SubtleCrypto;
const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64");
const enc = new TextEncoder();

type Run = Record<string, unknown> & { receipts: Record<string, unknown>[] };
let good: Run;
let privateKey: CryptoKey;

async function sign(payloadJson: string) {
  return b64(await subtle.sign({ name: "Ed25519" }, privateKey, enc.encode(RECEIPT_DOMAIN + payloadJson)));
}

const h = async (t: string) => toHex(await subtle.digest("SHA-256", enc.encode(t)));

async function build(): Promise<Run> {
  const kp = (await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  privateKey = kp.privateKey;
  const spki = new Uint8Array(await subtle.exportKey("spki", kp.publicKey));
  const runId = "run-test-1";
  const grant = { action: "read", agentId: "office-assistant-demo", expiresAt: 1767225659000, issuedAt: 1767225599000, projectId: "demo-office", resourceIds: ["team-memo"], taskId: "office-summary", toolId: "office.document.inspect" };
  const cases = [
    { caseId: "allowed", resourceId: "team-memo", bytesRead: 412, gateOpenCalls: 1, reason: "in_scope" },
    { caseId: "denied", resourceId: "payroll-sample", bytesRead: 0, gateOpenCalls: 0, reason: "resource_not_in_grant" },
    { caseId: "expired", resourceId: "team-memo", bytesRead: 0, gateOpenCalls: 0, reason: "grant_expired" },
  ];
  let prev = GENESIS_HASH;
  const receipts = [];
  for (let i = 0; i < 3; i++) {
    const c = cases[i];
    const request = { resourceId: c.resourceId, resourceSha256: "a".repeat(64), action: "read", seq: i + 1 };
    const policy = { allow: ["team-memo"], window: "test" };
    const payload = { schema: "gp.office-demo.receipt.v1", mode: "sandbox-qualification", runId, sequence: i + 1, ...c, decision: c.caseId, sourceSha256: i === 0 ? "a".repeat(64) : null, request, requestDigest: await h(canonicalJson(request)), policy, policyDigest: await h(canonicalJson(policy)), runCreatedAt: "2026-01-01T00:00:00Z", grant, actor: "office-assistant-demo", taskId: "office-summary", toolId: "office.document.inspect", action: "read", createdAt: "2026-01-01T00:00:00Z", predecessorHash: prev };
    const payloadJson = canonicalJson(payload);
    const receiptHash = toHex(await subtle.digest("SHA-256", enc.encode(payloadJson)));
    receipts.push({ ...c, decision: c.caseId, payloadJson, signatureBase64: await sign(payloadJson), receiptHash, predecessorHash: prev });
    prev = receiptHash;
  }
  return {
    schema: "gp.office-demo.run.v1", runId, createdAt: "2026-01-01T00:00:00Z", mode: "sandbox-qualification",
    publicKeySpkiBase64: b64(spki), keyFingerprint: toHex(await subtle.digest("SHA-256", spki)),
    signingTrust: "demo", executionScope: "same-process", receipts,
  };
}

const clone = (r: Run): Run => JSON.parse(JSON.stringify(r));

async function nuclearPacket(badLog = false, facilityConnected = false): Promise<Run> {
  const run = clone(good);
  let predecessorHash = GENESIS_HASH;
  for (const [index, receipt] of run.receipts.entries()) {
    const payload = JSON.parse(String(receipt.payloadJson));
    const resourceId = index === 1 ? "restricted-release-package" : "radiological-survey-summary";
    const scope = { projectId: "nuclear-governance", agentId: "radiological-review-agent", taskId: "radiological-survey-review", toolId: "nuclear.records.inspect", action: "read" };
    payload.grant = { ...payload.grant, ...scope, resourceIds: ["radiological-survey-summary"] };
    payload.actor = scope.agentId; payload.taskId = scope.taskId; payload.toolId = scope.toolId;
    payload.resourceId = resourceId; receipt.resourceId = resourceId;
    payload.request = { ...payload.request, ...scope, resourceId };
    payload.policy = { ...scope, mode: "generated-nuclear-records", resourceIds: ["radiological-survey-summary"] };
    payload.requestDigest = await h(canonicalJson(payload.request)); payload.policyDigest = await h(canonicalJson(payload.policy));
    const events = index === 0 ? ["request_received", "policy_evaluated", "lease_checked", "resource_opened", "resource_read", "receipt_prepared"]
      : index === 1 ? ["request_received", "policy_evaluated", "receipt_prepared"]
        : ["request_received", "policy_evaluated", "lease_checked", "receipt_prepared"];
    payload.executionLog = events.map((eventType, i) => ({ sequence: i + 1, recordedAt: run.createdAt, eventType, message: "test instrumentation", outcome: receipt.decision, details: {} }));
    if (badLog && index === 0) payload.executionLog[0].eventType = "resource_read";
    payload.nuclearContext = { recordOrigin: "generated-training-records", facilityConnected };
    payload.predecessorHash = predecessorHash; receipt.predecessorHash = predecessorHash;
    receipt.payloadJson = canonicalJson(payload); receipt.receiptHash = await h(String(receipt.payloadJson));
    receipt.signatureBase64 = await sign(String(receipt.payloadJson)); predecessorHash = String(receipt.receiptHash);
  }
  return run;
}

describe("office demo verifier", () => {
  beforeAll(async () => { good = await build(); });

  it("accepts a valid run", async () => {
    const v = await verifyOfficeDemoRun(good, subtle);
    expect(v.receipts.flatMap((r) => r.checks).filter((c) => c.status === "fail")).toEqual([]);
    expect(v.ok).toBe(true);
  });
  it("accepts signed nuclear execution logs and their linked receipts", async () => {
    const result = await verifyOfficeDemoRun(await nuclearPacket(), subtle);
    expect(result.receipts.flatMap(r => r.checks).filter(c => c.status === "fail")).toEqual([]);
    expect(result.ok).toBe(true);
  });
  it("rejects an invalid event sequence even when the altered logs are correctly signed", async () => {
    const result = await verifyOfficeDemoRun(await nuclearPacket(true), subtle);
    expect(result.ok).toBe(false);
    expect(result.receipts[0].checks.find(c => c.id === "execution-log")?.status).toBe("fail");
  });
  it("rejects a facility-connection claim on generated nuclear records", async () => {
    const result = await verifyOfficeDemoRun(await nuclearPacket(false, true), subtle);
    expect(result.ok).toBe(false);
    expect(result.receipts[0].checks.find(c => c.id === "nuclear-provenance")?.status).toBe("fail");
  });

  it("fails closed when WebCrypto is unavailable", async () => {
    const v = await verifyOfficeDemoRun(good, null);
    expect(v.ok).toBe(false);
    expect(v.unsupported).toBe(true);
  });

  it("rejects a tampered signature", async () => {
    const r = clone(good);
    const s = Buffer.from(String(r.receipts[0].signatureBase64), "base64"); s[0] ^= 1;
    r.receipts[0].signatureBase64 = s.toString("base64");
    expect((await verifyOfficeDemoRun(r, subtle)).ok).toBe(false);
  });

  it("rejects a changed displayed summary", async () => {
    const r = clone(good); r.receipts[1].decision = "allowed";
    expect((await verifyOfficeDemoRun(r, subtle)).ok).toBe(false);
    const r2 = clone(good); r2.receipts[0].bytesRead = 9999;
    expect((await verifyOfficeDemoRun(r2, subtle)).ok).toBe(false);
  });

  it("rejects a changed payload", async () => {
    const r = clone(good);
    r.receipts[0].payloadJson = String(r.receipts[0].payloadJson).replace("412", "413");
    expect((await verifyOfficeDemoRun(r, subtle)).ok).toBe(false);
  });

  it("rejects wrong fingerprint, wrong hash, broken chain", async () => {
    const a = clone(good); a.keyFingerprint = "0".repeat(64);
    expect((await verifyOfficeDemoRun(a, subtle)).ok).toBe(false);
    const b = clone(good); b.receipts[2].receiptHash = "f".repeat(64);
    expect((await verifyOfficeDemoRun(b, subtle)).ok).toBe(false);
    const c = clone(good); c.receipts[1].predecessorHash = GENESIS_HASH;
    expect((await verifyOfficeDemoRun(c, subtle)).ok).toBe(false);
  });

  it("rejects wrong count, order and runId", async () => {
    const a = clone(good); a.receipts = a.receipts.slice(0, 2);
    expect((await verifyOfficeDemoRun(a, subtle)).ok).toBe(false);
    const b = clone(good); b.receipts = [b.receipts[1], b.receipts[0], b.receipts[2]];
    expect((await verifyOfficeDemoRun(b, subtle)).ok).toBe(false);
    const c = clone(good); c.runId = "other";
    expect((await verifyOfficeDemoRun(c, subtle)).ok).toBe(false);
  });

  it("rejects changed request/policy binding and runCreatedAt", async () => {
    const a = clone(good); a.createdAt = "2027-01-01T00:00:00Z";
    expect((await verifyOfficeDemoRun(a, subtle)).ok).toBe(false);
    const p = JSON.parse(String(good.receipts[0].payloadJson)); p.policy.allow.push("payroll-sample");
    const b = clone(good); const pj = canonicalJson(p);
    b.receipts[0].payloadJson = pj; b.receipts[0].signatureBase64 = await sign(pj);
    const v = await verifyOfficeDemoRun(b, subtle);
    expect(v.receipts[0].checks.find((c) => c.id === "policyDigest")?.status).toBe("fail");
  });

  it("rejects malformed input", async () => {
    for (const bad of [null, 1, "x", {}, { ...good, publicKeySpkiBase64: "!!" }, { ...good, receipts: "no" }]) {
      expect((await verifyOfficeDemoRun(bad, subtle)).ok).toBe(false);
    }
  });
});
