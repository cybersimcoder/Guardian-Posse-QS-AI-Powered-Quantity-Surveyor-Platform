import { createHash } from "node:crypto";
import type { CodebookEntry } from "./codec.js";
import { decodeFull, encodeFull } from "./fastCodec.js";

const digest = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

/**
 * Executes the real codec twice without network/model calls or session mutation.
 * This is bounded-fixture execution evidence, not a formal proof, signature,
 * Codebook promotion, RTOS measurement or calibrated AI-intelligence verdict.
 */
export function verifyFullCodecPrecision(codebook: CodebookEntry[], input: Buffer) {
  const inputDigest = digest(input);
  const codebookPreimage = JSON.stringify(codebook);
  const first = encodeFull(codebook, input);
  const firstDecoded = decodeFull(codebook, first.packed, { maxOutputBytes: input.length });
  // Independently rebuild the LUT instead of reusing possibly stale cached state.
  const repeated = encodeFull(codebook, input);
  const repeatedDecoded = decodeFull(codebook, repeated.packed, { maxOutputBytes: input.length });
  const byteExact = input.equals(firstDecoded) && input.equals(repeatedDecoded);
  const encodingRepeatable = Buffer.from(first.packed).equals(Buffer.from(repeated.packed));
  const decodingRepeatable = firstDecoded.equals(repeatedDecoded);
  const inputUnchanged = inputDigest === digest(input);
  const codebookUnchanged = codebookPreimage === JSON.stringify(codebook);
  return {
    schema: "nucleus-full-precision-v1" as const,
    codecContract: first.streamFormat,
    codebookEntriesSha256: digest(codebookPreimage),
    inputSha256: inputDigest,
    encodedSha256: digest(first.packed),
    repeatedEncodedSha256: digest(repeated.packed),
    decodedSha256: digest(firstDecoded),
    repeatedDecodedSha256: digest(repeatedDecoded),
    inputBytes: input.length,
    packedBytes: first.packed.length,
    byteExact, encodingRepeatable, decodingRepeatable, inputUnchanged, codebookUnchanged,
    verified: byteExact && encodingRepeatable && decodingRepeatable && inputUnchanged && codebookUnchanged,
    evidenceScope: "local-codec-execution-not-model-or-rtos-attestation" as const,
  };
}

export type FullCodecPrecisionEvidence = ReturnType<typeof verifyFullCodecPrecision>;
