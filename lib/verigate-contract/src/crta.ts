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
 * stand-ins (not real Nucleus codewords) and the demo key is co-located with the
 * encoder/verifier; real deployments provision per-link keys out of band. CRTA
 * does not claim any Nucleus SDK integration.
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
  /**
   * CRTA Chain Binding (optional).
   *
   * When present, the tag is an HMAC over the four base fields PLUS the
   * previous block's tag, creating an iterative cryptographic chain:
   *
   *   tag_N = HMAC(key, {codebookId, version, bits_N, seq_N, prevTag: tag_{N-1}})
   *
   * This closes the replay gap without requiring stateful verifier storage:
   * the encoder writes the chain; the HMAC key authenticates it.  An attacker
   * without the key cannot forge a valid prevTag for an injected replay.
   *
   * Verified via the `codeword.chain` checkId in the edge checks (distinct from
   * `codeword.roundtrip`) so the intelligence layer can distinguish a simple
   * tag check from a full chain-bound verification.
   *
   * SCOPE: prevTag here is the previous block's tag hex string (the output of a
   * prior codewordTag call with the same key).  The verifier trusts the encoder
   * to supply the correct prevTag and verifies the HMAC — it does NOT independently
   * re-derive the previous tag (that would require buffering prior payloads).
   * Security guarantees therefore hold as long as the encoder is not compromised.
   *
   * Patent candidate: strengthens CRTA Invention #01 claim set.
   * See formal/compliance-manifest.json § novelConstruction.CRTAChain.
   */
  prevTag?: string;
}

/**
 * Compute the keyed round-trip tag for a codeword block. Deterministic: the
 * encoder and the verifier compute the identical tag from identical inputs.
 *
 * When `input.prevTag` is supplied the canonical input includes it, creating
 * a chain-bound tag (see `prevTag` field documentation above). Existing callers
 * that omit `prevTag` receive the same output as before this extension.
 */
export function codewordTag(keyHex: string, input: CodewordTagInput): string {
  const fields: Record<string, unknown> = {
    codebookId: input.codebookId,
    codebookVersion: input.codebookVersion,
    bits: input.bits,
    sequence: input.sequence,
  };
  if (input.prevTag !== undefined) {
    fields["prevTag"] = input.prevTag;
  }
  return hmacSha256hex(keyHex, canonicalize(fields));
}
