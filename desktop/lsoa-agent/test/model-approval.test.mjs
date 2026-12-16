import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { canonicalJson, verifyModelApproval, verifyPostTrainingEvaluation, verifyPreparationEvidence } = require("../dist/model-approval.js");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const sign = (value, key) => crypto.sign(null, Buffer.from(canonicalJson(value)), key).toString("base64");

function fixture() {
  const operator = crypto.generateKeyPairSync("ed25519");
  const target = crypto.generateKeyPairSync("ed25519");
  const targetPublicKey = target.publicKey.export({ type: "spki", format: "pem" });
  const evaluationBytes = Buffer.from(JSON.stringify({ passed: true, casesReviewed: 20 }));
  const date = new Date();
  const approvedAt = new Date(date.getTime() - 60_000).toISOString();
  const expiresAt = new Date(date.getTime() + 3_600_000).toISOString();
  const approval = {
    schema: "lsoa-approved-model-v2",
    approvalId: "app_approved_1234",
    preparationId: "smp_preparation_1234",
    modelId: "llama3.1-8b",
    modelName: "gp-governance:approved",
    ollamaDigest: `sha256:${"a".repeat(64)}`,
    adapterOutputSha256: "b".repeat(64),
    trainingCorpusSha256: "c".repeat(64),
    corpusMetadataSha256: "d".repeat(64),
    evaluationMetadataSha256: sha(evaluationBytes),
    postTrainingEvaluationSha256: "",
    preparationReceiptSha256: "",
    evaluation: { passed: true, reviewedBy: "test reviewer", reviewedAt: approvedAt },
    rollbackTested: true,
    approvedAt, expiresAt,
  };
  const postTrainingBytes = Buffer.from(JSON.stringify({
    schema: "lsoa-post-training-evaluation-v1",
    preparationId: approval.preparationId,
    adapterOutputSha256: approval.adapterOutputSha256,
    modelName: approval.modelName,
    ollamaDigest: approval.ollamaDigest,
    passed: true,
    reviewedBy: approval.evaluation.reviewedBy,
    reviewedAt: approvedAt,
    cases: [
      { id: "governance-grounded", category: "supported", passed: true },
      { id: "unsupported-claim", category: "unsupported", passed: true },
    ],
  }));
  approval.postTrainingEvaluationSha256 = sha(postTrainingBytes);
  const receipt = {
    schema: "gp.sovereign-model-preparation.receipt.v1",
    preparationId: approval.preparationId,
    modelId: approval.modelId,
    trainingMode: "lora",
    state: "TRAINED",
    integrity: { status: "verified", scope: "file-sha256" },
    trainingCorpusSha256: approval.trainingCorpusSha256,
    corpusMetadataSha256: approval.corpusMetadataSha256,
    evaluationMetadataSha256: approval.evaluationMetadataSha256,
    adapterOutputSha256: approval.adapterOutputSha256,
    gates: { evaluation: "passed", corpusApproval: "passed" },
    receiptSignature: null,
    receiptDigest: null,
  };
  receipt.receiptDigest = `sha256:${sha(canonicalJson(receipt))}`;
  receipt.receiptSignature = {
    algorithm: "Ed25519",
    keyFingerprint: `sha256:${sha(target.publicKey.export({ type: "spki", format: "der" }))}`,
    signature: sign(receipt, target.privateKey),
  };
  const receiptBytes = Buffer.from(JSON.stringify(receipt));
  approval.preparationReceiptSha256 = sha(receiptBytes);
  const signed = { ...approval, signature: sign(approval, operator.privateKey) };
  const operatorPublicKey = operator.publicKey.export({ type: "spki", format: "pem" });
  return { signed, operatorPublicKey, targetPublicKey, receiptBytes, evaluationBytes, postTrainingBytes, operator };
}

test("approved trained model requires two independently signed and exact evidence bindings", () => {
  const f = fixture();
  const approved = verifyModelApproval(f.signed, f.operatorPublicKey);
  assert.equal(approved.modelName, "gp-governance:approved");
  assert.doesNotThrow(() => verifyPreparationEvidence(approved, f.receiptBytes, f.evaluationBytes, f.targetPublicKey));
  assert.doesNotThrow(() => verifyPostTrainingEvaluation(approved, f.postTrainingBytes));
  assert.throws(() => verifyPreparationEvidence(approved, f.receiptBytes, Buffer.from("{}"), f.targetPublicKey), /changed/);
  assert.throws(() => verifyPreparationEvidence(approved, f.receiptBytes, f.evaluationBytes,
    crypto.generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "pem" })), /key mismatch/);
});

test("post-training evaluation must match the deployed model and include unsupported cases", () => {
  const f = fixture();
  const approved = verifyModelApproval(f.signed, f.operatorPublicKey);
  assert.throws(() => verifyPostTrainingEvaluation(approved, Buffer.from("{}")), /changed/);
  for (const change of [
    { ollamaDigest: `sha256:${"f".repeat(64)}` },
    { adapterOutputSha256: "f".repeat(64) },
    { passed: false },
    { cases: [{ id: "supported-only", category: "supported", passed: true }] },
    { cases: [
      { id: "duplicate", category: "supported", passed: true },
      { id: "duplicate", category: "unsupported", passed: true },
    ] },
  ]) {
    const altered = Buffer.from(JSON.stringify({ ...JSON.parse(f.postTrainingBytes.toString("utf8")), ...change }));
    const { signature, ...payload } = f.signed;
    payload.postTrainingEvaluationSha256 = sha(altered);
    const resigned = { ...payload, signature: sign(payload, f.operator.privateKey) };
    assert.throws(() => verifyPostTrainingEvaluation(
      verifyModelApproval(resigned, f.operatorPublicKey), altered,
    ), /not a passing reviewed result/);
  }
});

test("forged, expired, failed-evaluation and unapproved-model records fail closed", () => {
  const f = fixture();
  assert.throws(() => verifyModelApproval({ ...f.signed, modelName: "other:latest" }, f.operatorPublicKey), /signature/);
  const withChanges = (changes) => {
    const { signature, ...payload } = { ...f.signed, ...changes };
    return { ...payload, signature: sign(payload, f.operator.privateKey) };
  };
  assert.throws(() => verifyModelApproval(withChanges({ expiresAt: "2020-01-01T00:00:00Z" }), f.operatorPublicKey), /expired/);
  assert.throws(() => verifyModelApproval(withChanges({ evaluation: { ...f.signed.evaluation, passed: false } }), f.operatorPublicKey), /passing/);
  assert.throws(() => verifyModelApproval(withChanges({ modelId: "qwen3.6-35b" }), f.operatorPublicKey), /invalid model/);
  assert.throws(() => verifyModelApproval(withChanges({ rollbackTested: false }), f.operatorPublicKey), /passing/);
});

test("a tampered trained receipt cannot be attested by changing its outer digest", () => {
  const f = fixture();
  const tampered = JSON.parse(f.receiptBytes.toString("utf8"));
  tampered.trainingCorpusSha256 = "e".repeat(64);
  const tamperedBytes = Buffer.from(JSON.stringify(tampered));
  const { signature, ...payload } = f.signed;
  payload.preparationReceiptSha256 = sha(tamperedBytes);
  const resigned = { ...payload, signature: sign(payload, f.operator.privateKey) };
  assert.throws(() => verifyPreparationEvidence(
    verifyModelApproval(resigned, f.operatorPublicKey), tamperedBytes, f.evaluationBytes, f.targetPublicKey,
  ), /prove/);
});

test("operator handoff signs only verified evidence and does not overwrite an approval", () => {
  const f = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lsoa-model-"));
  try {
    const put = (file, bytes) => { const out = path.join(dir, file); fs.writeFileSync(out, bytes); return out; };
    const receipt = put("receipt.json", f.receiptBytes);
    const evaluation = put("evaluation.json", f.evaluationBytes);
    const postTraining = put("posttraining.json", f.postTrainingBytes);
    const target = put("target.pem", f.targetPublicKey);
    const operator = put("operator.pem", f.operator.privateKey.export({ type: "pkcs8", format: "pem" }));
    const rollback = put("rollback.json", JSON.stringify({ tested: true, passed: true, preparationId: f.signed.preparationId }));
    const output = path.join(dir, "approved.json");
    const args = [
      "scripts/approve-trained-model.mjs", "--receipt", receipt, "--evaluation", evaluation,
      "--posttraining-evaluation", postTraining,
      "--target-public-key", target, "--operator-private-key", operator,
      "--model-name", "gp-governance:approved", "--ollama-digest", f.signed.ollamaDigest,
      "--reviewed-by", "test reviewer", "--rollback-report", rollback,
      "--expires-at", new Date(Date.now() + 3_600_000).toISOString(), "--output", output,
    ];
    const run = () => spawnSync(process.execPath, args, { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" });
    assert.equal(run().status, 0);
    const approved = verifyModelApproval(JSON.parse(fs.readFileSync(output, "utf8")), f.operatorPublicKey);
    verifyPreparationEvidence(approved, f.receiptBytes, f.evaluationBytes, f.targetPublicKey);
    verifyPostTrainingEvaluation(approved, f.postTrainingBytes);
    assert.equal(run().status, 1, "a signed decision must not be overwritten");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});