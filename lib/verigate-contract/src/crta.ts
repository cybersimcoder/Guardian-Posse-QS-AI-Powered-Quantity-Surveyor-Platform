/**
 * Codeword Round-Trip Attestation (CRTA) — the keyed binding between a decoded
 * payload's codebook reference and the codeword the decoder actually consumed.
 *
 * The encoder stamps each codeword block with a compact KEYED tag over
 * (codebook id, codebook version, codeword bits, sequence). At the decode
 * window the verifier recomputes that tag from the codeword the decoder
 * actually consumed and the codebook it believes it used, and accepts only when
 * the two tags agree. Because the tag is an HMAC (keyed), an attacker without
 * the shared key cannot forge a matching tag — so a substituted/drifted codebook
 * or a tampered codeword is caught even when it decodes to a structurally valid
 * payload.
 *
 * SCOPE (honest): this authenticates the codeword↔codebook binding under a
 * SHARED SECRET. It requires encoder-side cooperation to emit the tag and a key
 * shared with the verifier. In this prototype the codeword `bits` are SYNTHETIC
 * stand-ins (not real NeurPac codewords) and the demo key is co-located with the
 * encoder/verifier; real deployments provision per-link keys out of band. CRTA
 * does not claim any NeurPac SDK integration.
 */
import { canonicalize } from "./canonical.js";
import { hmacSha256hex } from "./hmac.js";

/** The fields bound by a codeword round-trip tag. */
export interface CodewordTagInput {
  codebookId: string;
  codebookVersion: string;
  /** The codeword block (hex stand-in in this prototype). */
  bits: string;
  /** Monotonic block sequence number, to bind ordering / prevent replay. */
  sequence: number;
}

/**
 * Compute the keyed round-trip tag for a codeword block. Deterministic: the
 * encoder and the verifier compute the identical tag from identical inputs.
 */
export function codewordTag(keyHex: string, input: CodewordTagInput): string {
  return hmacSha256hex(
    keyHex,
    canonicalize({
      codebookId: input.codebookId,
      codebookVersion: input.codebookVersion,
      bits: input.bits,
      sequence: input.sequence,
    }),
  );
}
