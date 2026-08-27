import { createHash } from "node:crypto";
import { canonicalJson } from "../lib/sovereignPackage.js";
import { nc2Decode, nc2Encode } from "../lib/embeddedCodec.js";

export const governedCompressionPayloadClasses = [
  "gp-owned-posture-pack",
  "gp-owned-regulatory-metadata",
  "gp-owned-evidence-metadata",
] as const;

export type GovernedCompressionPayloadClass = typeof governedCompressionPayloadClasses[number];

type Codec = {
  encode(input: string): {
    compressed: string;
    originalBytes: number;
    compressedBytes: number;
    receiptId: string;
    strategy: string;
  };
  decode(compressed: string): { data: string; receiptId: string };
};

const nucleusCodecFingerprint = `sha256:${createHash("sha256")
  .update(canonicalJson({
    owner: "Guardian Posse",
    algorithm: "nc2-lz77-v2",
    implementation: "embedded-nucleus-codec",
    contract: "gp.governed-compression-trial.v1",
  }))
  .digest("hex")}`;

export function runGovernedCompressionTrial(input: {
  payloadClass: GovernedCompressionPayloadClass;
  canonicalPayload: string;
}, codec: Codec = { encode: nc2Encode, decode: nc2Decode }) {
  if (!governedCompressionPayloadClasses.includes(input.payloadClass)) {
    throw new Error("Compression trials are restricted to approved Guardian Posse-owned payload classes");
  }
  const original = Buffer.from(input.canonicalPayload, "utf8");
  const originalSha256 = createHash("sha256").update(original).digest("hex");
  const encoded = codec.encode(input.canonicalPayload);
  const compressed = Buffer.from(encoded.compressed, "base64");
  let decoded: ReturnType<Codec["decode"]> | null = null;
  let roundTripPassed = false;
  try {
    decoded = codec.decode(encoded.compressed);
    roundTripPassed = Buffer.from(decoded.data, "utf8").equals(original);
  } catch {
    roundTripPassed = false;
  }
  const reportCore = {
    schema: "gp.governed-compression-trial.v1",
    payloadClass: input.payloadClass,
    ownership: "guardian-posse",
    algorithm: "nc2-lz77-v2",
    codecFingerprint: nucleusCodecFingerprint,
    originalBytes: original.length,
    compressedBytes: compressed.length,
    bytesSaved: original.length - compressed.length,
    strategy: encoded.strategy,
    originalSha256,
    compressedSha256: createHash("sha256").update(compressed).digest("hex"),
    roundTrip: roundTripPassed ? "passed" : "failed",
  };
  const trialDigest = createHash("sha256").update(canonicalJson(reportCore)).digest("hex");
  return {
    ...reportCore,
    trialId: `gct_${trialDigest.slice(0, 32)}`,
    trialDigest,
    trialReceipt: roundTripPassed ? {
      schema: "gp.governed-compression-trial.receipt.v1",
      sourceSha256: originalSha256,
      trialCompressedSha256: reportCore.compressedSha256,
      codecFingerprint: nucleusCodecFingerprint,
      encoderReceiptId: encoded.receiptId,
      decoderReceiptId: decoded?.receiptId ?? null,
      byteForByteRoundTrip: true,
      deliveryStatus: "NOT_DELIVERED",
      claimScope: "ephemeral in-process compression and exact-byte recovery only; no durable delivery, model quality, or correctness claim",
    } : null,
  };
}