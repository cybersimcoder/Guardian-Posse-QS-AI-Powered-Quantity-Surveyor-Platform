import { createHash, createPublicKey, verify } from "node:crypto";
import {
  canonicalJson,
  evaluateRelease,
} from "./sovereignDogfoodingGate.js";

export const INSTALLATION_RECEIPT_FORMAT = "gp.white-label-installation-receipt/v1";
export const INSTALLATION_RECEIPT_DOMAIN = "GP-WL-INSTALLATION-RECEIPT-v1\0";
export const INSTALLATION_RECEIPT_FRESH_MS = 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export type InstallationTargetBinding = {
  mappingId: string;
  workspaceSlug: string;
  nodeId: string;
  ownerId: string;
  keyId: string;
  keyFingerprint: string;
  role: string;
  platform: string;
  architecture: string;
  productId: string;
  catalogueId: string;
  cataloguePackageId: string;
  catalogueVersion: string;
  catalogueDigest: string;
  releaseId: string;
  componentId: string;
  componentVersion: string;
  artifactDigest: string;
  manifestDigest: string;
};

export type InstallationReceiptEnvelope = {
  format: typeof INSTALLATION_RECEIPT_FORMAT;
  receiptId: string;
  sequence: number;
  algorithm: "Ed25519";
  keyId: string;
  issuedAt: string;
  installedAt: string;
  target: {
    workspaceSlug: string;
    nodeId: string;
    role: string;
    platform: string;
    architecture: string;
    productId: string;
    catalogueId: string;
    cataloguePackageId: string;
    catalogueVersion: string;
    catalogueDigest: string;
    releaseId: string;
    componentId: string;
    componentVersion: string;
    artifactDigest: string;
    manifestDigest: string;
  };
  installedArtifactDigests: string[];
  sourceReferences: string[];
  signature: string;
};

export type InstallationReceiptVerification =
  | { ok: false; error: string }
  | {
      ok: true;
      receipt: InstallationReceiptEnvelope;
      canonicalPayload: string;
      receiptHash: string;
      keyFingerprint: string;
      freshness: "fresh" | "stale";
      ageSeconds: number;
    };

export type InstallationReceiptReplayDecision =
  | "accept"
  | "idempotent"
  | "receipt_id_conflict"
  | "sequence_replay";

export function installationReceiptReplayDecision(input: {
  existingReceiptHash: string | null;
  receiptHash: string;
  sequence: number;
  lastSequence: number;
}): InstallationReceiptReplayDecision {
  if (input.existingReceiptHash !== null) {
    return input.existingReceiptHash === input.receiptHash ? "idempotent" : "receipt_id_conflict";
  }
  return input.sequence <= input.lastSequence ? "sequence_replay" : "accept";
}

export function installationClaimStatus(input: {
  freshness: "fresh" | "stale";
  mappingStatus: "active" | "unsupported";
  catalogueBindingStatus: "current" | "drifted";
  catalogueTargetSupport: "supported" | "unsupported";
}): "unqualified" | "stale" | "unsupported" {
  if (input.mappingStatus !== "active" || input.catalogueBindingStatus !== "current"
      || input.catalogueTargetSupport !== "supported") return "unsupported";
  return input.freshness === "stale" ? "stale" : "unqualified";
}

const RECEIPT_KEYS = new Set([
  "format", "receiptId", "sequence", "algorithm", "keyId", "issuedAt",
  "installedAt", "target", "installedArtifactDigests", "sourceReferences", "signature",
]);
const TARGET_KEYS = new Set([
  "workspaceSlug", "nodeId", "role", "platform", "architecture", "productId", "catalogueId", "cataloguePackageId",
  "catalogueVersion", "catalogueDigest", "releaseId", "componentId", "componentVersion",
  "artifactDigest", "manifestDigest",
]);
const HEX_256 = /^[a-f0-9]{64}$/;
const RECEIPT_ID = /^[a-zA-Z0-9._:-]{8,128}$/;
const SOURCE_REFERENCE = /^(?:sha256:[a-f0-9]{64}|urn:[A-Za-z0-9][A-Za-z0-9:._/-]{0,251})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, expected: Set<string>): boolean {
  return Object.keys(value).length === expected.size
    && Object.keys(value).every((key) => expected.has(key));
}

function isoTimestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== value) return null;
  return time;
}

export function installationReceiptSigningPayload(
  receipt: Omit<InstallationReceiptEnvelope, "signature">,
): string {
  return canonicalJson(receipt);
}

export function installationReceiptFingerprint(publicKeyPem: string): string {
  return createHash("sha256")
    .update(createPublicKey(publicKeyPem).export({ type: "spki", format: "der" }))
    .digest("hex");
}

function targetMatches(receipt: InstallationReceiptEnvelope, binding: InstallationTargetBinding): boolean {
  return receipt.target.workspaceSlug === binding.workspaceSlug
    && receipt.target.nodeId === binding.nodeId
    && receipt.keyId === binding.keyId
    && receipt.target.role === binding.role
    && receipt.target.platform === binding.platform
    && receipt.target.architecture === binding.architecture
    && receipt.target.productId === binding.productId
    && receipt.target.catalogueId === binding.catalogueId
    && receipt.target.cataloguePackageId === binding.cataloguePackageId
    && receipt.target.catalogueVersion === binding.catalogueVersion
    && receipt.target.catalogueDigest === binding.catalogueDigest
    && receipt.target.releaseId === binding.releaseId
    && receipt.target.componentId === binding.componentId
    && receipt.target.componentVersion === binding.componentVersion
    && receipt.target.artifactDigest === binding.artifactDigest
    && receipt.target.manifestDigest === binding.manifestDigest;
}

export function verifyInstallationReceipt(input: {
  value: unknown;
  binding: InstallationTargetBinding;
  enrolledPublicKeyPem: string;
  allowedArtifactDigests: string[];
  now?: Date;
}): InstallationReceiptVerification {
  const { value, binding, enrolledPublicKeyPem } = input;
  if (!isRecord(value)) return { ok: false, error: "invalid_receipt_envelope" };
  if ("simulated" in value || value.source === "simulated" || value.mode === "simulated") {
    return { ok: false, error: "simulated_receipts_not_supported" };
  }
  if (!("signature" in value) || value.signature === null || value.signature === "") {
    return { ok: false, error: "installation_receipt_signature_required" };
  }
  if (!exactKeys(value, RECEIPT_KEYS) || !isRecord(value.target) || !exactKeys(value.target, TARGET_KEYS)) {
    return { ok: false, error: "unsupported_or_missing_receipt_fields" };
  }
  const target = value.target;
  if (value.format !== INSTALLATION_RECEIPT_FORMAT) return { ok: false, error: "unsupported_receipt_format" };
  if (typeof value.receiptId !== "string" || !RECEIPT_ID.test(value.receiptId)) {
    return { ok: false, error: "invalid_receipt_id" };
  }
  if (!Number.isSafeInteger(value.sequence) || (value.sequence as number) < 1) {
    return { ok: false, error: "invalid_receipt_sequence" };
  }
  if (value.algorithm !== "Ed25519") return { ok: false, error: "unsupported_receipt_algorithm" };
  if (typeof value.keyId !== "string" || !/^[A-Za-z0-9._:-]{4,136}$/.test(value.keyId)) {
    return { ok: false, error: "invalid_receipt_key_id" };
  }
  for (const field of TARGET_KEYS) {
    if (typeof target[field] !== "string" || !(target[field] as string).trim() || (target[field] as string).length > 256) {
      return { ok: false, error: "invalid_receipt_target_binding" };
    }
  }
  if (!targetMatches(value as unknown as InstallationReceiptEnvelope, binding)) {
    return { ok: false, error: "receipt_target_binding_mismatch" };
  }
  if (!Array.isArray(value.installedArtifactDigests) || value.installedArtifactDigests.length < 1
      || value.installedArtifactDigests.length > 20
      || !value.installedArtifactDigests.every((digest) => typeof digest === "string" && HEX_256.test(digest))
      || new Set(value.installedArtifactDigests).size !== value.installedArtifactDigests.length
      || value.installedArtifactDigests.some((digest) => !input.allowedArtifactDigests.includes(digest as string))) {
    return { ok: false, error: "installed_artifact_digest_not_in_qualified_release" };
  }
  if (!Array.isArray(value.sourceReferences) || value.sourceReferences.length < 1
      || value.sourceReferences.length > 20
      || !value.sourceReferences.every((ref) => typeof ref === "string" && SOURCE_REFERENCE.test(ref))) {
    return { ok: false, error: "invalid_source_references" };
  }
  const issuedAtMs = isoTimestamp(value.issuedAt);
  const installedAtMs = isoTimestamp(value.installedAt);
  const nowMs = (input.now ?? new Date()).getTime();
  if (issuedAtMs === null || installedAtMs === null) return { ok: false, error: "invalid_receipt_timestamp" };
  if (issuedAtMs > nowMs + MAX_CLOCK_SKEW_MS
      || installedAtMs > issuedAtMs + MAX_CLOCK_SKEW_MS
      || issuedAtMs < installedAtMs - MAX_CLOCK_SKEW_MS) {
    return { ok: false, error: "receipt_timestamp_out_of_policy" };
  }
  if (typeof value.signature !== "string" || !value.signature) {
    return { ok: false, error: "installation_receipt_signature_required" };
  }
  const signatureBytes = Buffer.from(value.signature, "base64");
  if (signatureBytes.length !== 64 || signatureBytes.toString("base64") !== value.signature) {
    return { ok: false, error: "invalid_receipt_signature_encoding" };
  }
  try {
    const keyFingerprint = installationReceiptFingerprint(enrolledPublicKeyPem);
    if (keyFingerprint !== binding.keyFingerprint) return { ok: false, error: "enrolled_issuer_key_changed" };
    const { signature: _signature, ...unsigned } = value as unknown as InstallationReceiptEnvelope;
    const canonicalPayload = installationReceiptSigningPayload(unsigned);
    const signatureValid = verify(
      null,
      Buffer.from(`${INSTALLATION_RECEIPT_DOMAIN}${canonicalPayload}`, "utf8"),
      createPublicKey(enrolledPublicKeyPem),
      signatureBytes,
    );
    if (!signatureValid) return { ok: false, error: "invalid_receipt_signature" };
    const receiptHash = createHash("sha256")
      .update(INSTALLATION_RECEIPT_DOMAIN, "utf8")
      .update(canonicalPayload, "utf8")
      .digest("hex");
    const ageMs = Math.max(0, nowMs - issuedAtMs, nowMs - installedAtMs);
    return {
      ok: true,
      receipt: value as unknown as InstallationReceiptEnvelope,
      canonicalPayload,
      receiptHash,
      keyFingerprint,
      freshness: ageMs <= INSTALLATION_RECEIPT_FRESH_MS ? "fresh" : "stale",
      ageSeconds: Math.floor(ageMs / 1000),
    };
  } catch {
    return { ok: false, error: "invalid_enrolled_issuer_key" };
  }
}

export async function evaluateInstallationRelease(releaseId: string): Promise<{
  status: string;
  reasons: string[];
}> {
  try {
    const evaluation = await evaluateRelease(releaseId);
    return { status: evaluation.status, reasons: evaluation.reasons };
  } catch (error) {
    return {
      status: "UNAVAILABLE",
      reasons: [error instanceof Error ? error.message : "release_qualification_unavailable"],
    };
  }
}