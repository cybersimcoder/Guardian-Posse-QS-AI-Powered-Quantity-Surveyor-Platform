/**
 * Legal Citation Round-Trip Attestation (LCRA)
 *
 * Cryptographically binds each AI-generated legal citation to the specific
 * corpus document it was grounded against at retrieval time.
 *
 * STRUCTURE: analogous to CRTA (Invention #01) but for the legal citation
 * layer rather than the codeword↔codebook binding layer.
 *
 *   tag = HMAC(key, canonical({
 *     queryHash,    ← binds tag to the specific legal question run
 *     docId,        ← corpus document identifier
 *     contentHash,  ← SHA-256(corpus passage body at retrieval time)
 *     citationText, ← normalized authority identifier
 *     position,     ← 0-indexed position of citation in the verified answer
 *     prevTag?,     ← chain binding (optional, for ordering guarantee)
 *   }))
 *
 * CATCHES three failure modes no existing legal AI addresses:
 *   1. Corpus drift — cited document updated since the run was recorded;
 *      the contentHash changes, the tag no longer verifies.
 *   2. Citation reordering — citations shuffled post-generation;
 *      the prevTag chain breaks at the first out-of-order link.
 *   3. Citation forgery — authority claimed but not in the corpus at
 *      verification time; no matching contentHash, tag fails.
 *
 * SCOPE (honest):
 *   - The HMAC key is a per-deployment shared secret (demo key co-located
 *     for the prototype; real deployments provision out-of-band).
 *   - contentHash = SHA-256(passage body text) — a structural, not semantic,
 *     binding.  Semantic equivalence (paraphrase) is NOT detected.
 *   - The chain binds ordering; it does NOT independently verify that each
 *     citation's prevTag corresponds to the actual preceding grounded citation
 *     without buffering state (same limitation as CRTA Chain Binding, §01).
 *
 * Patent application in preparation: Invention #07.
 * Formal proofs: formal/LegalVerify/LCRA_Properties.thy
 */
import { canonicalize } from "./canonical.js";
import { hmacSha256hex } from "./hmac.js";

/** Fields bound by an LCRA tag. */
export interface LcraTagInput {
  /** SHA-256 of the canonical question + jurisdiction + effective config. */
  queryHash: string;
  /** Corpus document identifier (numeric string from the legal corpus DB). */
  docId: string;
  /**
   * SHA-256 of the corpus passage body at retrieval time.
   * If the corpus document is updated, contentHash changes and the tag fails.
   */
  contentHash: string;
  /** Normalized authority identifier (e.g. "42 U.S.C. § 1983"). */
  citationText: string;
  /** 0-indexed position of this citation in the verified answer. */
  position: number;
  /**
   * LCRA Chain Binding (optional).
   *
   * When present, the tag is an HMAC over all six base fields PLUS the
   * previous grounded citation's tag, creating an iterative chain:
   *
   *   tag_N = HMAC(key, {queryHash, docId, contentHash, text, pos, prevTag: tag_{N-1}})
   *
   * This makes citation REORDERING detectable: the chain must be re-computed
   * from scratch to produce a valid sequence, and the adversary without the
   * key cannot forge valid tags for a different order.
   *
   * Formal proof: lcra_chain_prev_link in LCRA_Properties.thy.
   */
  prevTag?: string;
}

/**
 * A single link in the LCRA evidence chain.
 * Returned by the verification engine for each grounded citation.
 */
export interface LcraAttestation {
  /** HMAC-SHA256 of the LcraTagInput fields. */
  tag: string;
  /** Normalized authority identifier. */
  citationText: string;
  /** Corpus document identifier. */
  docId: string;
  /** SHA-256(corpus passage body at retrieval time). */
  contentHash: string;
  /** 0-indexed position in the verified answer. */
  position: number;
  /** Tag of the preceding grounded citation, or undefined for the first. */
  prevTag?: string;
  /** Whether this tag was computed with chain binding (prevTag present). */
  chained: boolean;
}

/**
 * Compute the keyed LCRA tag for a grounded citation.
 *
 * Deterministic: encoder and auditor compute the identical tag from identical
 * inputs.  A contentHash mismatch means the corpus changed since the run.
 *
 * When input.prevTag is supplied, the canonical input includes it, creating
 * a chain-bound tag (see prevTag field documentation).
 */
export function lcraTag(keyHex: string, input: LcraTagInput): string {
  const fields: Record<string, unknown> = {
    queryHash:    input.queryHash,
    docId:        input.docId,
    contentHash:  input.contentHash,
    citationText: input.citationText,
    position:     input.position,
  };
  if (input.prevTag !== undefined) {
    fields["prevTag"] = input.prevTag;
  }
  return hmacSha256hex(keyHex, canonicalize(fields));
}

/**
 * Demo LCRA key — 32 bytes hex.
 * SCOPE: shared between encoder and verifier in the prototype. Real deployments
 * provision per-deployment keys out of band. This key is co-located and NOT
 * a production secret.
 */
export const DEMO_LCRA_KEY =
  "fedcba98765432100123456789abcdeffedcba98765432100123456789abcdef";

export const DEMO_LCRA_KEY_ID = "lcra-demo-v1";
