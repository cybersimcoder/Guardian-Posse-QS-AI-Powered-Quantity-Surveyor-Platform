/**
 * Quantization Provenance Binding (QPB) — Invention #46, PCM-XXV
 * Creates VeriGate evidence family J.
 *
 * Problem — codebook identity is bound, codebook VERSION is not:
 * Every Nucleus codeword's CRTA tag already commits to `codebookId` (see
 * `TobenSdkAdapter._surrogateEncode` / `_liveEncode`), so a verifier can tell
 * WHICH codebook produced a codeword. But the per-block tag never commits to
 * `codebookVersion` or to how many times that codebook has been retrained.
 * A rollback attack — silently re-pointing the encoder at an older, already-
 * superseded version of the SAME codebookId (e.g. one WearOracle had already
 * flagged for retraining, or one predating a security-relevant retrain) —
 * changes no field the existing per-block tag inspects. The codec keeps
 * encoding successfully; the evidence chain has no family that would ever
 * flag it.
 *
 * QPB closes that gap with its own small hash chain, orthogonal to the
 * per-block CRTA chain: each time a codebook is (re)bound for use, the caller
 * records a `QpbBinding` — {codebookId, codebookVersion, epoch} — and QPB
 * chains it to the previous binding's tag. On each new binding for a given
 * codebookId, QPB classifies it:
 *
 *   CURRENT          version > every previously bound version for this id
 *   REPEAT           version == the last bound version for this id (re-bind,
 *                    e.g. process restart — not a downgrade, but not "new")
 *   VERSION_ROLLBACK version < the last bound version for this id — the
 *                    monotonicity invariant is broken; a superseded codebook
 *                    version is back in use
 *   UNKNOWN_CODEBOOK first time this codebookId has ever been bound in this
 *                    chain — recorded, not itself a fault
 *
 * This is a NEW evidence family (family J): it says nothing about whether an
 * individual codeword decodes correctly (families A/F/G do that); it says
 * whether the QUANTIZER itself is the version it claims to be, over time.
 *
 * Formal proofs: formal/LeapB/QuantizationProvenanceBinding_Properties.thy
 *   QPB.1 Chain integrity  — recomputing the tag chain from a binding log
 *                            reproduces the stored head tag iff no entry was
 *                            altered (standard CRTA hash-chain argument).
 *   QPB.2 Rollback soundness — verdict is VERSION_ROLLBACK iff the newly
 *                            bound version is strictly less than the maximum
 *                            version ever previously bound for that codebookId
 *                            (never a false CURRENT on a real rollback).
 *
 * HONESTY: QPB detects a version DOWNGRADE relative to bindings it has itself
 * observed in this chain. It cannot detect a rollback to a version that was
 * never bound while QPB was running (no history to compare against), and —
 * like every other unkeyed CRTA-style tag in this codebase — is tamper-
 * evident, not tamper-proof, unless HMAC-keyed (see `qpbConfig.hmacKey`).
 */

import { hmacSha256hex, sha256hex } from "@workspace/verigate-contract";

export const QPB_GENESIS_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export type QpbVerdict =
  | "CURRENT"
  | "REPEAT"
  | "VERSION_ROLLBACK"
  | "UNKNOWN_CODEBOOK";

export interface QpbBinding {
  codebookId: string;
  codebookVersion: number;
  /** Monotonic retrain/generation counter for this codebookId (WearOracle epoch, APWR epoch, or a caller-supplied counter). */
  epoch: number;
  boundAtMs: number;
}

export interface QpbReceipt {
  binding: QpbBinding;
  verdict: QpbVerdict;
  /** Highest version ever previously observed for this codebookId, or null if first sighting. */
  priorMaxVersion: number | null;
  prevQpbTag: string;
  qpbTag: string;
}

export interface QpbConfig {
  /** Optional HMAC key; when absent the tag is a plain sha256 (unkeyed — tamper-evident only). */
  hmacKey?: string;
}

function qpbMaterial(prevTag: string, b: QpbBinding): string {
  return JSON.stringify({
    prevQpbTag: prevTag,
    codebookId: b.codebookId,
    codebookVersion: b.codebookVersion,
    epoch: b.epoch,
    boundAtMs: b.boundAtMs,
  });
}

function tag(material: string, config: QpbConfig): string {
  return config.hmacKey ? hmacSha256hex(config.hmacKey, material) : sha256hex(material);
}

/**
 * A stateful chain that classifies each newly observed QpbBinding against the
 * highest version ever previously seen for that codebookId, and extends a
 * hash chain over the binding history (family J receipts).
 */
export class QuantizationProvenanceChain {
  private readonly config: QpbConfig;
  private readonly maxVersionByCodebook = new Map<string, number>();
  private head: string = QPB_GENESIS_TAG;
  readonly receipts: QpbReceipt[] = [];

  constructor(config: QpbConfig = {}) {
    this.config = config;
  }

  /** Record a new codebook binding and return its family-J receipt. */
  bind(binding: QpbBinding): QpbReceipt {
    const priorMax = this.maxVersionByCodebook.get(binding.codebookId) ?? null;

    let verdict: QpbVerdict;
    if (priorMax === null) {
      verdict = "UNKNOWN_CODEBOOK";
    } else if (binding.codebookVersion > priorMax) {
      verdict = "CURRENT";
    } else if (binding.codebookVersion === priorMax) {
      verdict = "REPEAT";
    } else {
      verdict = "VERSION_ROLLBACK";
    }

    const prevQpbTag = this.head;
    const material = qpbMaterial(prevQpbTag, binding);
    const qpbTag = tag(material, this.config);
    this.head = qpbTag;

    this.maxVersionByCodebook.set(
      binding.codebookId,
      Math.max(priorMax ?? -Infinity, binding.codebookVersion),
    );

    const receipt: QpbReceipt = {
      binding,
      verdict,
      priorMaxVersion: priorMax,
      prevQpbTag,
      qpbTag,
    };
    this.receipts.push(receipt);
    return receipt;
  }

  /** Current chain head tag. */
  headTag(): string {
    return this.head;
  }
}

/**
 * Pure re-verification of a previously recorded receipt log: recomputes the
 * chain from genesis and confirms every stored tag matches, and every
 * verdict matches what re-deriving priorMaxVersion from the log itself would
 * produce (QPB.1 + QPB.2 as an executable check, no class state required).
 */
export function verifyQpbChain(
  receipts: readonly QpbReceipt[],
  config: QpbConfig = {},
): { valid: boolean; brokenAtIndex: number | null; reason: string } {
  let head = QPB_GENESIS_TAG;
  const maxVersionByCodebook = new Map<string, number>();

  for (let i = 0; i < receipts.length; i++) {
    const r = receipts[i]!;
    if (r.prevQpbTag !== head) {
      return { valid: false, brokenAtIndex: i, reason: `prevQpbTag mismatch at index ${i}` };
    }
    const material = qpbMaterial(head, r.binding);
    const expectedTag = tag(material, config);
    if (expectedTag !== r.qpbTag) {
      return { valid: false, brokenAtIndex: i, reason: `qpbTag mismatch at index ${i}` };
    }

    const priorMax = maxVersionByCodebook.get(r.binding.codebookId) ?? null;
    let expectedVerdict: QpbVerdict;
    if (priorMax === null) expectedVerdict = "UNKNOWN_CODEBOOK";
    else if (r.binding.codebookVersion > priorMax) expectedVerdict = "CURRENT";
    else if (r.binding.codebookVersion === priorMax) expectedVerdict = "REPEAT";
    else expectedVerdict = "VERSION_ROLLBACK";

    if (expectedVerdict !== r.verdict) {
      return {
        valid: false,
        brokenAtIndex: i,
        reason: `verdict mismatch at index ${i}: recomputed ${expectedVerdict}, stored ${r.verdict}`,
      };
    }
    if (r.priorMaxVersion !== priorMax) {
      return {
        valid: false,
        brokenAtIndex: i,
        reason: `priorMaxVersion mismatch at index ${i}`,
      };
    }

    maxVersionByCodebook.set(
      r.binding.codebookId,
      Math.max(priorMax ?? -Infinity, r.binding.codebookVersion),
    );
    head = r.qpbTag;
  }

  return { valid: true, brokenAtIndex: null, reason: "chain and every verdict reproduce from the log" };
}
