import { describe, expect, it } from "vitest";
import { createHash, generateKeyPairSync, sign } from "crypto";
import { canonicalJson } from "../lib/sovereignPackage.js";
import {
  buildPreparationCommand,
  canActivatePreparation,
  canRollbackPreparation,
  requireRegisteredModelTarget,
  issuePreparationTicket,
  preparationDigest,
  validateImportedPreparationReceipt,
  validatePreparationRequest,
  validSourceUrl,
} from "./sovereign-package.js";

const SHA = "a".repeat(64);
process.env.SESSION_SECRET ??= "model-preparation-test-secret";
const receiptKeys = generateKeyPairSync("ed25519");
const receiptPublicKey = receiptKeys.publicKey.export({ type: "spki", format: "pem" }).toString();
const receiptKeyFingerprint = `sha256:${createHash("sha256").update(receiptKeys.publicKey.export({ type: "spki", format: "der" })).digest("hex")}`;

function signReceipt<T extends Record<string, unknown>>(value: T) {
  const receipt: Record<string, unknown> = { ...value, receiptSignature: null, receiptDigest: null };
  receipt.receiptDigest = preparationDigest(receipt);
  receipt.receiptSignature = {
    algorithm: "Ed25519",
    keyFingerprint: receiptKeyFingerprint,
    signature: sign(null, Buffer.from(canonicalJson(receipt)), receiptKeys.privateKey).toString("base64"),
  };
  return receipt;
}

function contextRequest(overrides: Record<string, unknown> = {}) {
  return {
    disciplineId: "nuclear-project-controls",
    modelId: "llama3.1-8b",
    mode: "offline",
    trainingMode: "context",
    regulationPackIds: ["doe-evms", "nrc-nuclear"],
    guidanceIds: ["doe-std-7101"],
    target: { platform: "linux", architecture: "amd64" },
    modelSha256: SHA,
    receiptPublicKey,
    ...overrides,
  };
}

describe("discipline-grounded model preparation contract", () => {
  it("accepts catalog models and produces a target-side exact-hash command", () => {
    const validated = validatePreparationRequest(contextRequest());
    const command = buildPreparationCommand("smp_test", validated);
    expect(command).toContain("prepare-discipline-model.sh");
    expect(command).toContain("--mode offline");
    expect(command).toContain(`--model-sha256 '${SHA}'`);
    expect(command).toContain("--training-mode context");
  });

  it("rejects arbitrary model URLs and source packs outside the discipline", () => {
    expect(validSourceUrl("https://evil.invalid/model.gguf")).toBe(false);
    expect(() => validatePreparationRequest(contextRequest({ sourceUrl: "https://evil.invalid/model.gguf" }))).toThrow(/allowlist/i);
    expect(() => validatePreparationRequest(contextRequest({ regulationPackIds: ["hipaa"] }))).toThrow(/source pack/i);
  });

  it("cannot replace an enrolled target with a caller-generated receipt key", () => {
    const ownerId = "owner-1";
    const enrolled = {
      target_id: "smt_registered_target",
      owner_scope: ownerId,
      public_key_pem: receiptPublicKey,
      key_fingerprint: receiptKeyFingerprint,
      status: "ACTIVE",
    };
    expect(() => requireRegisteredModelTarget("smt_unregistered_target", ownerId, null)).toThrow(/administrator-enrolled/);
    expect(() => requireRegisteredModelTarget(enrolled.target_id, "different-owner", enrolled)).toThrow(/administrator-enrolled/);
    expect(requireRegisteredModelTarget(enrolled.target_id, ownerId, enrolled).public_key_pem).toBe(receiptPublicKey);
  });

  it("requires Apple Silicon, approved corpus metadata, and passing evaluation metadata for actual LoRA", () => {
    expect(() => validatePreparationRequest(contextRequest({ trainingMode: "lora" }))).toThrow(/Apple Silicon/i);
    expect(() => validatePreparationRequest(contextRequest({
      trainingMode: "lora",
      target: { platform: "macos", architecture: "aarch64" },
    }))).toThrow(/approved corpus/i);
    const validated = validatePreparationRequest(contextRequest({
      trainingMode: "lora",
      target: { platform: "macos", architecture: "aarch64" },
      corpusApproval: { approved: true, approvalId: "approval-1", corpusSha256: SHA, metadataSha256: SHA },
      evaluation: { passed: true, reportId: "eval-1", score: 92, metadataSha256: SHA },
    }));
    expect(validated.trainingMode).toBe("lora");
  });

  it("rejects checksum drift, source-scope drift, and silent LoRA fallback receipts", () => {
    const planned = validatePreparationRequest(contextRequest());
    const ticketPayload = {
      preparationId: "smp_1",
      disciplineId: "nuclear-project-controls",
      modelId: "llama3.1-8b",
      mode: "offline",
      trainingMode: "context",
      sourceScopeDigest: planned.sourceScopeDigest,
      expectedModelSha256: SHA,
      receiptKeyFingerprint,
    };
    const planTicket = issuePreparationTicket(ticketPayload);
    const row = {
      preparation_id: "smp_1",
      discipline_id: "nuclear-project-controls",
      model_id: "llama3.1-8b",
      mode: "offline" as const,
      training_mode: "context" as const,
      status: "READY_TO_EXECUTE",
      request_json: {
        regulationPackIds: ["doe-evms", "nrc-nuclear"],
        modelSha256: SHA,
        sourceScopeDigest: planned.sourceScopeDigest,
        sourcePacks: planned.sourcePacks,
        planTicket,
        ticketPayload,
        receiptPublicKey,
        receiptKeyFingerprint,
      },
      preflight_json: { passed: true },
    };
    const receipt = signReceipt({
      preparationId: "smp_1",
      disciplineId: row.discipline_id,
      modelId: row.model_id,
      state: "CUSTOMIZED",
      integrity: { status: "verified", scope: "file-sha256" },
      modelSha256: SHA,
      sourcePackIds: ["nrc-nuclear", "doe-evms"],
      sourceScopeDigest: planned.sourceScopeDigest,
      sourcePackContentHashes: Object.fromEntries(planned.sourcePacks.map(pack => [pack.id, pack.contentSha256])),
      planTicket,
    });
    expect(validateImportedPreparationReceipt(row, receipt).receiptDigest).toMatch(/^sha256:/);
    expect(() => validateImportedPreparationReceipt(row, { ...receipt, modelSha256: "c".repeat(64) })).toThrow(/checksum/i);
    expect(() => validateImportedPreparationReceipt(row, { ...receipt, sourcePackIds: ["doe-evms"] })).toThrow(/source scope/i);
    expect(() => validateImportedPreparationReceipt(row, { ...receipt, sourceScopeDigest: `sha256:${"b".repeat(64)}` })).toThrow(/source scope/i);
    expect(() => validateImportedPreparationReceipt(row, { ...receipt, receiptDigest: `sha256:${"f".repeat(64)}` })).toThrow(/digest/i);
    const forged = { ...receipt, receiptSignature: null, receiptDigest: null };
    forged.receiptDigest = preparationDigest(forged);
    expect(() => validateImportedPreparationReceipt(row, forged)).toThrow(/target Ed25519 signature/i);
    expect(() => validateImportedPreparationReceipt({ ...row, training_mode: "lora" }, receipt)).toThrow(/TRAINED/);
  });

  it("requires passing preflight and the correct online runtime-digest scope", () => {
    const planned = validatePreparationRequest({
      disciplineId: "industrial-ot-security",
      modelId: "llama3.1-8b",
      mode: "online",
      trainingMode: "context",
      regulationPackIds: ["ot-cmmc"],
      guidanceIds: ["cmmc-level-2"],
      target: { platform: "linux", architecture: "amd64" },
      receiptPublicKey,
    });
    const ticketPayload = {
      preparationId: "smp_online",
      disciplineId: "industrial-ot-security",
      modelId: "llama3.1-8b",
      mode: "online",
      trainingMode: "context",
      sourceScopeDigest: planned.sourceScopeDigest,
      expectedModelSha256: null,
      receiptKeyFingerprint,
    };
    const planTicket = issuePreparationTicket(ticketPayload);
    const row = {
      preparation_id: "smp_online",
      discipline_id: "industrial-ot-security",
      model_id: "llama3.1-8b",
      mode: "online" as const,
      training_mode: "context" as const,
      status: "READY_TO_EXECUTE",
      request_json: {
        regulationPackIds: ["ot-cmmc"],
        sourceScopeDigest: planned.sourceScopeDigest,
        sourcePacks: planned.sourcePacks,
        planTicket,
        ticketPayload,
        receiptPublicKey,
        receiptKeyFingerprint,
      },
      preflight_json: { passed: false },
    };
    const receipt = signReceipt({
      preparationId: row.preparation_id,
      disciplineId: row.discipline_id,
      modelId: row.model_id,
      state: "CUSTOMIZED",
      integrity: { status: "verified", scope: "ollama-runtime-manifest-digest" },
      runtimeDigest: `sha256:${"d".repeat(64)}`,
      sourcePackIds: ["ot-cmmc"],
      sourceScopeDigest: planned.sourceScopeDigest,
      sourcePackContentHashes: Object.fromEntries(planned.sourcePacks.map(pack => [pack.id, pack.contentSha256])),
      planTicket,
    });
    expect(() => validateImportedPreparationReceipt(row, receipt)).toThrow(/preflight/i);
    expect(() => validateImportedPreparationReceipt({ ...row, preflight_json: { passed: true } }, { ...receipt, integrity: { status: "verified", scope: "file-sha256" } })).toThrow(/runtime-manifest/i);
  });

  it("keeps activation and rollback state transitions explicit and idempotent", () => {
    const verified = { integrity: { status: "verified" } };
    expect(canActivatePreparation("CUSTOMIZED", verified)).toBe(true);
    expect(canActivatePreparation("TRAINED", verified)).toBe(false);
    expect(canActivatePreparation("TRAINED", { ...verified, adapterOutputSha256: SHA })).toBe(true);
    expect(canActivatePreparation("RUNNING", verified)).toBe(false);
    expect(canActivatePreparation("ACTIVE", verified)).toBe(false);
    expect(canRollbackPreparation("ACTIVE")).toBe(true);
    expect(canRollbackPreparation("ROLLED_BACK")).toBe(false);
    expect(preparationDigest({ b: 2, a: 1 })).toBe(preparationDigest({ a: 1, b: 2 }));
  });
});