/**
 * LWQP integration layer — the "one call" surface for third-party consumers.
 *
 * `llmWeightQuantizationProvenance.ts` and `safetensors.ts` expose the real
 * primitives (parse, binarize, quantize, sign, verify) as separate steps so
 * each is independently testable and reusable. Most integrators don't want
 * to wire those together by hand, pick sane block/bit/codebook defaults, or
 * manage ML-DSA-65 keypairs themselves — this file is that convenience
 * layer. It adds NO new cryptography or quantization logic; it only chooses
 * defaults and composes existing exports.
 *
 * Typical integration (Node or browser, same call):
 *
 *   import { verifySafetensorsCheckpoint, generateLwqpKeypair } from "@workspace/neurpac-pcm";
 *
 *   const { secretKey, publicKey } = generateLwqpKeypair();
 *   const report = await verifySafetensorsCheckpoint(fileBytes, { secretKey, publicKey });
 *   if (report.receipt.entry.verdict === "DISTORTION_ACCEPTABLE") { ... }
 *
 * Keep the public key (`report.publicKeyHex`) alongside the receipt — a
 * downstream verifier needs ONLY that hex string plus `verifyLwqpReceipt`
 * (or the CLI's `--verify-only` mode) to re-check the receipt; it does not
 * need this repo's quantization code or the secret key.
 */

import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  parseSafetensorsHeader,
  readSafetensorsTensor,
  listSafetensorsTensors,
  type SafetensorsFile,
} from "./safetensors.js";
import {
  quantizeCheckpointTensor,
  verifyLwqpReceipt,
  LWQP_GENESIS_TAG,
  type QuantizeTensorResult,
  type LwqpReceipt,
  type LwqpVerifyResult,
} from "./llmWeightQuantizationProvenance.js";
import {
  buildLwqpComplianceEvidence,
  summarizeLwqpComplianceEvidence,
  type LwqpEvidenceItem,
  type EvidenceStatus,
} from "./lwqpComplianceEvidence.js";

export interface LwqpKeypair {
  secretKey: Uint8Array;
  publicKey: Uint8Array;
}

/** Generate a fresh ML-DSA-65 (post-quantum) keypair for signing LWQP receipts. */
export function generateLwqpKeypair(): LwqpKeypair {
  const { secretKey, publicKey } = ml_dsa65.keygen();
  return { secretKey, publicKey };
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substring(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export interface CheckpointCheckpointOptions {
  /** Tensor to quantize. Defaults to the first tensor with a supported (F32/F16/BF16) dtype. */
  tensorName?: string;
  /** Values packed per codebook entry. Default 8 — a reasonable general-purpose block size. */
  valuesPerBlock?: number;
  /** Bits used to encode each value. Default 8 (256 levels) — visually/numerically lossy but bounded. */
  bitsPerValue?: number;
  /** Codebook entries. Default: min(16, numBlocks) so small tensors don't throw. */
  codebookSize?: number;
  /**
   * Max acceptable total Hamming distortion. Default: 15% of the
   * theoretical worst case (numBlocks * patternBits), a permissive default
   * meant to be TIGHTENED by the caller once they know their tensor's real
   * distortion profile — not a certified "safe" threshold.
   */
  distortionBound?: number;
  modelId?: string;
  layerId?: string;
  prevLwqpTag?: string;
  secretKey?: Uint8Array;
  publicKey?: Uint8Array;
  quantizedAtMs?: number;
}

export interface CheckpointCheckReport {
  tensorName: string;
  publicKeyHex: string;
  secretKeyHex: string;
  result: QuantizeTensorResult;
  selfVerify: LwqpVerifyResult;
  complianceEvidence: LwqpEvidenceItem[];
  complianceSummary: Record<EvidenceStatus, number>;
}

/** List every tensor in a parsed (or raw-bytes) safetensors file — the "what can I quantize" step. */
export function inspectCheckpoint(fileOrBytes: SafetensorsFile | Uint8Array) {
  const file = fileOrBytes instanceof Uint8Array ? parseSafetensorsHeader(fileOrBytes) : fileOrBytes;
  return listSafetensorsTensors(file);
}

const SUPPORTED_DTYPES = new Set(["F32", "F16", "BF16"]);

/**
 * One-call integration entrypoint: real safetensors file bytes in, a signed
 * + self-verified LWQP receipt out. Applies sane defaults for every
 * quantization parameter so a first-time integrator can call this with just
 * a file's bytes; every default is documented above and independently
 * overridable.
 */
export async function verifySafetensorsCheckpoint(
  fileBytes: Uint8Array,
  options: CheckpointCheckpointOptions = {},
): Promise<CheckpointCheckReport> {
  const file = parseSafetensorsHeader(fileBytes);
  const tensors = listSafetensorsTensors(file);

  let tensorName = options.tensorName;
  if (!tensorName) {
    const firstSupported = tensors.find((t) => SUPPORTED_DTYPES.has(t.dtype));
    if (!firstSupported) {
      throw new Error(
        "verifySafetensorsCheckpoint: no tensor with a supported dtype (F32/F16/BF16) found — pass tensorName explicitly if you know the checkpoint uses only integer/quantized dtypes this reader doesn't decode.",
      );
    }
    tensorName = firstSupported.name;
  }

  const { values } = readSafetensorsTensor(file, tensorName);

  const valuesPerBlock = options.valuesPerBlock ?? 8;
  const bitsPerValue = options.bitsPerValue ?? 8;
  const numBlocks = Math.floor(values.length / valuesPerBlock);
  if (numBlocks < 2) {
    throw new Error(
      `verifySafetensorsCheckpoint: tensor "${tensorName}" has only ${values.length} values — too small for valuesPerBlock=${valuesPerBlock}. Pick a larger tensor or smaller valuesPerBlock.`,
    );
  }
  const codebookSize = options.codebookSize ?? Math.max(2, Math.min(16, numBlocks));
  const patternBits = valuesPerBlock * bitsPerValue;
  const distortionBound = options.distortionBound ?? Math.floor(numBlocks * patternBits * 0.15);

  const keypair = options.secretKey && options.publicKey
    ? { secretKey: options.secretKey, publicKey: options.publicKey }
    : generateLwqpKeypair();

  const result = await quantizeCheckpointTensor(
    values,
    { valuesPerBlock, bitsPerValue },
    { codebookSize },
    distortionBound,
    options.modelId ?? "unlabeled-checkpoint",
    options.layerId ?? tensorName,
    options.prevLwqpTag ?? LWQP_GENESIS_TAG,
    keypair.secretKey,
    keypair.publicKey,
    options.quantizedAtMs,
  );

  const selfVerify = await verifyLwqpReceipt(result.receipt);
  const complianceEvidence = buildLwqpComplianceEvidence(result.receipt);
  const complianceSummary = summarizeLwqpComplianceEvidence(complianceEvidence);

  return {
    tensorName,
    publicKeyHex: bytesToHex(keypair.publicKey),
    secretKeyHex: bytesToHex(keypair.secretKey),
    result,
    selfVerify,
    complianceEvidence,
    complianceSummary,
  };
}

/** Convenience re-export of the raw receipt verifier, for downstream verifiers that only have a receipt + public key hex. */
export async function verifyLwqpReceiptHex(receipt: LwqpReceipt): Promise<LwqpVerifyResult> {
  return verifyLwqpReceipt(receipt);
}
