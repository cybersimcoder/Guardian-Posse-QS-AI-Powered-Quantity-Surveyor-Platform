/**
 * PQC LLM Provenance Chain (PLPC) — Invention #56, PCM-XXXVI
 *
 * Composes two EXISTING, independently implemented primitives that have
 * never been combined:
 *   - The CRTA-style hash-chained receipt pattern used across this portfolio
 *     (QPB #46, PCEB #55, etc.): each new event's tag commits to the PREVIOUS
 *     tag, so recomputing the chain from a log reproduces the stored head iff
 *     no entry was altered — but every one of those chains is HMAC-SHA256 or
 *     plain SHA-256 keyed. A symmetric MAC is Grover-resistant (halves search
 *     work, not broken), but it is still a SHARED secret: whoever can read
 *     the key can forge a link, and the chain says nothing about WHO wrote
 *     an entry, only THAT it wasn't altered by someone without the key.
 *   - ML-DSA-65 (FIPS 204, `@noble/post-quantum`), landed in this repo as an
 *     asymmetric signature primitive (api-server's `pqcCrypto.ts`), but so
 *     far only used to add an optional, independent signature ALONGSIDE an
 *     existing HMAC tag (the audit-integrity hybrid overlay) — never as the
 *     chain-binding primitive itself.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: NOTHING IN THIS PORTFOLIO CHAINS ON A NON-REPUDIABLE SIGNATURE,
 * AND NOTHING ATTESTS TO LLM / AI-GENERATED OUTPUT PROVENANCE AT ALL
 *
 * Every existing evidence chain (QPB, PCEB, GBC, CSTB, …) targets the
 * Nucleus codec/PUF/tile domain and is keyed by a SHARED secret: the ability
 * to verify a link and the ability to forge one are the same capability
 * (anyone holding the HMAC key can do both). There is also no receipt
 * structure anywhere in this codebase for an LLM/AI-generated output's
 * provenance — which model produced it, from which prompt, and in what
 * order relative to other generations from the same signing identity.
 *
 * PLPC closes both gaps at once: it is a hash-chained receipt log, in the
 * same shape as QPB/PCEB, but (a) scoped to LLM-output provenance
 * (`modelId` + `promptHash` + `outputHash`) rather than codec state, and
 * (b) each link's authenticity rests on an ML-DSA-65 SIGNATURE, not a
 * shared HMAC key — so verifying a link only requires the signer's PUBLIC
 * key, and forging one requires forging an ML-DSA-65 signature (a lattice
 * problem with no known efficient quantum algorithm), not recovering a
 * shared secret. That is a strictly stronger, and asymmetric, trust model
 * than every other chain in this repository.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * PLPC DESIGN:
 *
 * 1. `buildPlpcMaterial(entry, prevTag)` serializes {modelId, promptHash,
 *    outputHash, generatedAtMs, prevTag} as canonical JSON. No prompt/output
 *    TEXT is ever included — only caller-supplied hashes — so the chain
 *    never carries the underlying content, mirroring the "commitment, not
 *    payload" convention used by every other PCM evidence family (PLPC.3).
 * 2. `signPlpcReceipt(entry, prevTag, secretKey)` signs that material with
 *    ML-DSA-65 (`ml_dsa65.sign`) and derives `plpcTag = sha256(material ||
 *    signature)` — the chain link is a hash of BOTH the claimed content and
 *    its signature, so altering either the entry or the signature changes
 *    the tag (PLPC.1, chain integrity).
 * 3. `verifyPlpcReceipt(receipt, publicKey)` independently re-derives the
 *    material, re-verifies the ML-DSA-65 signature against the caller-
 *    supplied public key, and recomputes the tag — returning a verdict that
 *    distinguishes "signature invalid" from "chain tag mismatch" from valid,
 *    rather than collapsing to a single boolean (PLPC.2, asymmetric
 *    verification: no secret key is needed to check a link, only to write
 *    one — the defining property this closes relative to every HMAC chain
 *    in the portfolio).
 *
 * SCOPE (honest): PLPC is a NEW composition of two EXISTING, real
 * primitives (ML-DSA-65 from `pqcCrypto.ts`'s own dependency, and this
 * portfolio's hash-chain-receipt shape) — it does not itself introduce a
 * new cryptographic algorithm. It attests only to what the caller supplies:
 * `modelId`/`promptHash`/`outputHash` are caller-asserted, not independently
 * re-derived by PLPC from any actual model call — there is no LLM
 * integration point in this module, and no claim that a given prompt/output
 * pair is authentic beyond "the holder of this ML-DSA-65 secret key
 * attested to these three values, in this order, at this time." Like every
 * unkeyed-vs-keyed distinction elsewhere in this codebase, an attacker who
 * also holds the ML-DSA-65 secret key can forge any link — PLPC changes WHO
 * can forge a link (secret-key holder only, same as any signature scheme),
 * not whether forgery is possible given the key. No formal (Isabelle/Z3)
 * proof of PLPC.1/PLPC.2 has been written yet — these are stated, tested-in-
 * TypeScript properties, not machine-checked ones.
 */

import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

export const PLPC_ALG = "ML-DSA-65" as const;

/** Generates a fresh ML-DSA-65 keypair. Thin re-export so callers (e.g. the guardianposse-grid
 * testbed) don't need their own direct dependency on @noble/post-quantum. */
export function generatePlpcKeypair(): { secretKey: Uint8Array; publicKey: Uint8Array } {
  return ml_dsa65.keygen();
}

export const PLPC_GENESIS_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export interface PlpcEntry {
  /** Caller-asserted identifier for the model/provider that produced the output (e.g. "gpt-4o", "claude-3.7-sonnet"). */
  modelId: string;
  /** sha256 hex digest of the prompt/input the model was given. Never the prompt text itself. */
  promptHash: string;
  /** sha256 hex digest of the model's output. Never the output text itself. */
  outputHash: string;
  generatedAtMs: number;
}

export interface PlpcReceipt {
  entry: PlpcEntry;
  /** Hex-encoded ML-DSA-65 signature over the canonical material. */
  signatureHex: string;
  /** Hex-encoded ML-DSA-65 public key the signature verifies against. */
  publicKeyHex: string;
  prevPlpcTag: string;
  plpcTag: string;
}

export type PlpcVerifyVerdict =
  | "VALID"
  | "SIGNATURE_INVALID"
  | "TAG_MISMATCH";

export interface PlpcVerifyResult {
  verdict: PlpcVerifyVerdict;
  valid: boolean;
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substring(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** PLPC.3 — canonical, content-free material: only caller-supplied hashes, never raw prompt/output text. */
export function buildPlpcMaterial(entry: PlpcEntry, prevPlpcTag: string): string {
  return JSON.stringify({
    modelId: entry.modelId,
    promptHash: entry.promptHash,
    outputHash: entry.outputHash,
    generatedAtMs: entry.generatedAtMs,
    prevPlpcTag,
  });
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return toHex(new Uint8Array(digest));
}

/**
 * PLPC.1 — sign an LLM provenance entry with ML-DSA-65 and chain it to the
 * previous receipt's tag. The chain link's tag is a hash of BOTH the
 * material and the signature: altering either changes the tag.
 */
export async function signPlpcReceipt(
  entry: PlpcEntry,
  prevPlpcTag: string,
  secretKey: Uint8Array,
  publicKey: Uint8Array,
): Promise<PlpcReceipt> {
  const material = buildPlpcMaterial(entry, prevPlpcTag);
  const materialBytes = new TextEncoder().encode(material);
  const signature = ml_dsa65.sign(materialBytes, secretKey);
  const tagInput = new Uint8Array(materialBytes.length + signature.length);
  tagInput.set(materialBytes, 0);
  tagInput.set(signature, materialBytes.length);
  const plpcTag = await sha256Hex(tagInput);
  return {
    entry,
    signatureHex: toHex(signature),
    publicKeyHex: toHex(publicKey),
    prevPlpcTag,
    plpcTag,
  };
}

/**
 * PLPC.2 — asymmetric verification: only the PUBLIC key is needed. Returns
 * a verdict distinguishing an invalid signature from a tag that doesn't
 * match the recomputed value (e.g. a stale/forked chain), rather than a
 * single boolean.
 */
export async function verifyPlpcReceipt(receipt: PlpcReceipt): Promise<PlpcVerifyResult> {
  const material = buildPlpcMaterial(receipt.entry, receipt.prevPlpcTag);
  const materialBytes = new TextEncoder().encode(material);
  const signature = fromHex(receipt.signatureHex);
  const publicKey = fromHex(receipt.publicKeyHex);

  let signatureValid = false;
  try {
    signatureValid = ml_dsa65.verify(signature, materialBytes, publicKey);
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    return { verdict: "SIGNATURE_INVALID", valid: false };
  }

  const tagInput = new Uint8Array(materialBytes.length + signature.length);
  tagInput.set(materialBytes, 0);
  tagInput.set(signature, materialBytes.length);
  const recomputedTag = await sha256Hex(tagInput);
  if (recomputedTag !== receipt.plpcTag) {
    return { verdict: "TAG_MISMATCH", valid: false };
  }
  return { verdict: "VALID", valid: true };
}

/**
 * Verify an entire PLPC chain in order: each receipt's `prevPlpcTag` must
 * match the previous receipt's `plpcTag` (or the genesis tag for the first
 * entry), and every receipt must independently verify.
 */
export async function verifyPlpcChain(
  receipts: PlpcReceipt[],
): Promise<{ valid: boolean; brokenAtIndex: number | null }> {
  let expectedPrevTag = PLPC_GENESIS_TAG;
  for (let i = 0; i < receipts.length; i++) {
    const receipt = receipts[i];
    if (receipt.prevPlpcTag !== expectedPrevTag) {
      return { valid: false, brokenAtIndex: i };
    }
    const result = await verifyPlpcReceipt(receipt);
    if (!result.valid) {
      return { valid: false, brokenAtIndex: i };
    }
    expectedPrevTag = receipt.plpcTag;
  }
  return { valid: true, brokenAtIndex: null };
}
