import crypto from "crypto";

export const TELEMETRY_RECEIPT_VERSION = 1;
export const TELEMETRY_RECEIPT_ALGORITHM = "Ed25519";
export const TELEMETRY_RECEIPT_DOMAIN = "GP-PI-RECEIPT-v1\0";

export interface SignedTelemetryReceipt {
  formatVersion: number;
  nodeId: string;
  keyId: string;
  algorithm: string;
  epochSeq: number;
  issuedAt: string;
  payload: Record<string, unknown>;
  prevReceiptHash: string;
  signature: string;
}

export interface ReceiptVerification {
  ok: boolean;
  reason?: string;
  receiptHash?: string;
  canonicalPayload?: string;
}

function canonicalize(value: unknown): string {
  if (value === null) return "null";

  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "string":
      return JSON.stringify(value);
    case "number":
      if (!Number.isFinite(value)) throw new Error("non_finite_number");
      return JSON.stringify(value);
    case "object":
      if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
      if (Object.getPrototypeOf(value) !== Object.prototype) {
        throw new Error("unsupported_payload_object");
      }
      return `{${Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${canonicalize((value as Record<string, unknown>)[key])}`)
        .join(",")}}`;
    default:
      throw new Error("unsupported_payload_value");
  }
}

export function receiptSigningPayload(receipt: Omit<SignedTelemetryReceipt, "signature">): string {
  return canonicalize({
    algorithm: receipt.algorithm,
    epochSeq: receipt.epochSeq,
    formatVersion: receipt.formatVersion,
    issuedAt: receipt.issuedAt,
    keyId: receipt.keyId,
    nodeId: receipt.nodeId,
    payload: receipt.payload,
    prevReceiptHash: receipt.prevReceiptHash,
  });
}

export function receiptHash(canonicalPayload: string): string {
  return crypto
    .createHash("sha256")
    .update(TELEMETRY_RECEIPT_DOMAIN, "utf8")
    .update(canonicalPayload, "utf8")
    .digest("hex");
}

export function verifySignedTelemetryReceipt(
  receipt: SignedTelemetryReceipt,
  publicKeyPem: string,
): ReceiptVerification {
  if (receipt.formatVersion !== TELEMETRY_RECEIPT_VERSION) {
    return { ok: false, reason: "unsupported_receipt_version" };
  }
  if (receipt.algorithm !== TELEMETRY_RECEIPT_ALGORITHM) {
    return { ok: false, reason: "unsupported_receipt_algorithm" };
  }
  if (!Number.isSafeInteger(receipt.epochSeq) || receipt.epochSeq < 1) {
    return { ok: false, reason: "invalid_epoch_sequence" };
  }
  if (!/^[A-Za-z0-9._:-]{4,136}$/.test(receipt.keyId)) {
    return { ok: false, reason: "invalid_key_id" };
  }
  if (receipt.prevReceiptHash !== "GENESIS" && !/^[a-f0-9]{64}$/i.test(receipt.prevReceiptHash)) {
    return { ok: false, reason: "invalid_previous_receipt_hash" };
  }

  const issuedAt = new Date(receipt.issuedAt);
  if (Number.isNaN(issuedAt.getTime())) {
    return { ok: false, reason: "invalid_issued_at" };
  }

  try {
    const canonicalPayload = receiptSigningPayload(receipt);
    const signature = Buffer.from(receipt.signature, "base64");
    if (!signature.length) return { ok: false, reason: "missing_signature" };

    const verified = crypto.verify(
      null,
      Buffer.from(canonicalPayload, "utf8"),
      crypto.createPublicKey(publicKeyPem),
      signature,
    );
    if (!verified) return { ok: false, reason: "invalid_signature" };

    return {
      ok: true,
      canonicalPayload,
      receiptHash: receiptHash(canonicalPayload),
    };
  } catch {
    return { ok: false, reason: "invalid_public_key_or_signature_encoding" };
  }
}