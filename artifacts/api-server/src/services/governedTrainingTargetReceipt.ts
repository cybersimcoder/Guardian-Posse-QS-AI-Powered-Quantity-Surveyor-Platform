import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";
import { canonical } from "./governedTrainingBridge.js";
import { SANDBOX_PROFILE_TEMPLATE, SANDBOX_PROFILE_TEMPLATE_HASH } from "./governedTrainingRuntimeGuards.js";

export const TARGET_PLATFORM = "macos", TARGET_ARCH = "aarch64";
export const MLX_WRAPPER_PATH = "/usr/local/bin/mlx-lora-train";
export const SANDBOX_PATH = "/usr/bin/sandbox-exec";
export const SANDBOX_POLICY = SANDBOX_PROFILE_TEMPLATE;
export const SANDBOX_POLICY_HASH = SANDBOX_PROFILE_TEMPLATE_HASH;
const HEX = /^[a-f0-9]{64}$/;

export type SignedTargetReceipt = {
  schema: "governed-training.target-capability.v1"; targetId: string; challengeHash: string;
  platform: "macos"; architecture: "aarch64"; mlxPath: string; mlxVersion: string; mlxSha256: string;
  sandboxPath: string; sandboxSha256: string; sandboxPolicySha256: string; noEgress: true;
  issuedAt: string; expiresAt: string; receiptVersion: number;
};
export function canonicalTargetReceiptBytes(value: SignedTargetReceipt): Buffer {
  return Buffer.from(canonical(value), "utf8");
}
export function assertTargetReceiptShape(v: any): asserts v is SignedTargetReceipt {
  if (!v || v.schema !== "governed-training.target-capability.v1" || !/^[A-Za-z0-9._-]{1,128}$/.test(v.targetId) ||
    v.platform !== TARGET_PLATFORM || v.architecture !== TARGET_ARCH || v.mlxPath !== MLX_WRAPPER_PATH ||
    v.sandboxPath !== SANDBOX_PATH || v.sandboxPolicySha256 !== SANDBOX_POLICY_HASH || v.noEgress !== true ||
    !HEX.test(v.challengeHash) || !HEX.test(v.mlxSha256) || !HEX.test(v.sandboxSha256) ||
    typeof v.mlxVersion !== "string" || !v.mlxVersion || !Number.isSafeInteger(v.receiptVersion) || v.receiptVersion < 1 ||
    !Number.isFinite(Date.parse(v.issuedAt)) || !Number.isFinite(Date.parse(v.expiresAt)) ||
    Date.parse(v.expiresAt) <= Date.now() || Date.parse(v.expiresAt) <= Date.parse(v.issuedAt)) throw new Error("invalid_target_receipt");
}
export function verifyTargetReceiptSignature(payload: unknown, canonicalBytesBase64: string, signatureBase64: string, publicKeyPem: string): SignedTargetReceipt {
  assertTargetReceiptShape(payload);
  const supplied = Buffer.from(canonicalBytesBase64, "base64");
  const expected = canonicalTargetReceiptBytes(payload);
  if (!supplied.equals(expected)) throw new Error("noncanonical_target_receipt");
  const key = createPublicKey(publicKeyPem);
  if (key.asymmetricKeyType !== "ed25519" || !verify(null, supplied, key, Buffer.from(signatureBase64, "base64"))) throw new Error("invalid_target_signature");
  return payload;
}
export function issueChallenge() {
  const nonce = randomBytes(32);
  return { nonce: nonce.toString("base64url"), challengeHash: createHash("sha256").update(nonce).digest("hex") };
}