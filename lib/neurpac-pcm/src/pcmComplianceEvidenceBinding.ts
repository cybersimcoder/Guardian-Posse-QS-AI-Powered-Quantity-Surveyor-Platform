/**
 * PCM Compliance Evidence Binding (PCEB) — Invention #55, PCM-XXXII
 *
 * Composes an EXISTING, already-implemented PCM/VeriGate evidence surface
 * (CRTA chains, audit chains, GOP Merkle roots, transcoding receipts, etc. —
 * every family A–J tag this portfolio already produces) with an EXISTING,
 * hand-authored compliance control catalog (`complianceMap.ts`: SOC 2,
 * CMMC 2.0, NIST 800-171, IEC 62443, DO-178C…) that never talks to it.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: A CONTROL-TO-EVIDENCE MAPPING WITH NO STRUCTURAL HONESTY CHECK
 *
 * `complianceMap.ts` labels each (standard, control) pair with a relevance
 * tag — "governs" (the standard sets the requirement), "evidenced" (a live
 * artifact in this codebase demonstrates the control), or "gated" (a human
 * process, not code, satisfies the control). That labeling is pure,
 * hand-typed prose: nothing in the codebase stops an "evidenced" row from
 * being asserted with NO actual artifact behind it (an overclaim — the
 * single most dangerous failure mode for a STRICT-HONESTY compliance
 * posture), and nothing stops a "governs"/"gated" row from silently growing
 * an attached evidence hash later without anyone re-classifying it as
 * "evidenced" (an honesty drift the type system cannot catch, because there
 * is no type — it is a string in an array literal).
 *
 * Meanwhile every PCM/VeriGate primitive in this portfolio already produces
 * a real, independently-verifiable artifact — a CRTA tag, an audit chain
 * head, a GOP Merkle root, a transcoding receipt — with no path from "this
 * artifact exists" to "this artifact is the evidence behind compliance
 * control X". The two surfaces (evidence-producing code, and the
 * compliance-control catalog) are unpaired.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * PCEB FIX: A STRUCTURALLY-ENFORCED CLAIM CLASSIFIER + HASH-CHAINED RECEIPT
 *
 * A `ComplianceEvidenceClaim` names a (standard, controlId), a relevance
 * tag, an optional `evidenceArtifactHash` (the sha256/HMAC output of a real
 * PCM/VeriGate artifact — e.g. a CRTA chain head, an AHAC checkpoint MAC, a
 * GBC Merkle root), and the PCM invention that produced it. `classifyClaim`
 * is a total function over the two-dimensional space
 * {governs, evidenced, gated} × {hash present, hash absent}:
 *
 *   "evidenced" with NO hash   → missing-evidence      (an overclaim: this
 *                                                        would assert live
 *                                                        proof that doesn't
 *                                                        exist)
 *   NOT "evidenced" WITH a hash → unauthorized-evidence (an honesty drift:
 *                                                        this would attach
 *                                                        real evidence to a
 *                                                        row the catalog
 *                                                        does not call
 *                                                        evidenced)
 *   everything else            → valid
 *
 * `ComplianceEvidenceChain.bind()` only ever emits a signed receipt
 * (HMAC-SHA256-chained to the previous receipt, CRTA-style) for a `"valid"`
 * claim — it returns an explicit `{ ok: false, classification, reason }`
 * result for the other two cases and NEVER produces a tag for them. This
 * makes "an evidenced claim always has a real artifact behind it, and a
 * real artifact is never silently promoted to evidenced" a property a
 * caller can check by construction, not by convention.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * TWO FORMAL PROPERTIES
 * (formal/LeapB/PcmComplianceEvidenceBinding_Properties.thy):
 *
 *   PCEB.1 (Classification soundness): `classifyClaim` returns
 *     `missing-evidence` iff relevance = evidenced and no hash is present;
 *     returns `unauthorized-evidence` iff relevance ≠ evidenced and a hash
 *     IS present; returns `valid` in every other case — the three outcomes
 *     exhaustively and exclusively partition the full input space.
 *
 *   PCEB.2 (Binding soundness): `bind()` returns `{ ok: true }` (and
 *     therefore emits a receipt) if and only if `classifyClaim` on that
 *     claim returns `valid` — no claim classified missing-evidence or
 *     unauthorized-evidence can ever produce a signed receipt.
 *
 * SCOPE (honest): PCEB does not certify compliance with SOC 2, CMMC, or any
 * other standard, and does not itself verify that an `evidenceArtifactHash`
 * genuinely corresponds to the artifact a caller claims produced it — that
 * correspondence is the caller's responsibility (typically: pass the same
 * chain-head hash the producing primitive already returned). PCEB is a
 * structural honesty gate on the CLAIM, not an auditor, and every relevance
 * tag it consumes is still the same hand-authored classification in
 * `complianceMap.ts` — PCEB only prevents that classification from silently
 * drifting out of sync with whether real evidence is attached. Unkeyed use
 * (no `hmacKey`) is tamper-evident only, not tamper-proof, exactly like
 * every other unkeyed CRTA-style tag in this codebase. Browser-safe (no
 * node:crypto — delegates to `@workspace/verigate-contract`'s isomorphic
 * hash helpers).
 */

import { hmacSha256hex, sha256hex } from "@workspace/verigate-contract";

export const PCEB_GENESIS_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export type ComplianceRelevance = "governs" | "evidenced" | "gated";

export type PcebClassification = "valid" | "missing-evidence" | "unauthorized-evidence";

export interface ComplianceEvidenceClaim {
  /** e.g. "SOC 2 Type II", "CMMC 2.0 Level 2", "NIST SP 800-171 Rev. 2" */
  standard: string;
  /** e.g. "CC6.1", "AC.L2-3.1.1", "3.13.11" */
  controlId: string;
  relevance: ComplianceRelevance;
  /** Which PCM/VeriGate invention produced the evidence artifact, e.g. "CRTA (#01)", "AHAC (#45)". Informational only — not classified on. */
  sourceInvention?: string;
  /** sha256/HMAC output of a REAL PCM/VeriGate artifact (chain head, Merkle root, receipt tag). Required iff relevance === "evidenced". */
  evidenceArtifactHash?: string;
  claimedAtMs: number;
}

export interface PcebReceipt {
  claim: ComplianceEvidenceClaim;
  prevPcebTag: string;
  pcebTag: string;
}

export type PcebBindResult =
  | { ok: true; receipt: PcebReceipt }
  | { ok: false; classification: Exclude<PcebClassification, "valid">; reason: string };

export interface PcebConfig {
  /** Optional HMAC key; when absent the tag is a plain sha256 (unkeyed — tamper-evident only). */
  hmacKey?: string;
}

/** PCEB.1 — total, exhaustive classifier over {relevance} × {hash present/absent}. */
export function classifyClaim(claim: Pick<ComplianceEvidenceClaim, "relevance" | "evidenceArtifactHash">): PcebClassification {
  const hasHash = claim.evidenceArtifactHash !== undefined && claim.evidenceArtifactHash.length > 0;

  if (claim.relevance === "evidenced" && !hasHash) {
    return "missing-evidence";
  }
  if (claim.relevance !== "evidenced" && hasHash) {
    return "unauthorized-evidence";
  }
  return "valid";
}

function pcebMaterial(prevTag: string, claim: ComplianceEvidenceClaim): string {
  return JSON.stringify({
    prevPcebTag: prevTag,
    standard: claim.standard,
    controlId: claim.controlId,
    relevance: claim.relevance,
    sourceInvention: claim.sourceInvention ?? null,
    evidenceArtifactHash: claim.evidenceArtifactHash ?? null,
    claimedAtMs: claim.claimedAtMs,
  });
}

function tag(material: string, config: PcebConfig): string {
  return config.hmacKey ? hmacSha256hex(config.hmacKey, material) : sha256hex(material);
}

/**
 * A stateful hash chain of compliance evidence claims. Only `"valid"`
 * classifications (PCEB.1) ever advance the chain and emit a receipt
 * (PCEB.2) — `missing-evidence` and `unauthorized-evidence` claims are
 * rejected before any tag is computed, leaving the chain head untouched.
 */
export class ComplianceEvidenceChain {
  private readonly config: PcebConfig;
  private head: string = PCEB_GENESIS_TAG;
  readonly receipts: PcebReceipt[] = [];

  constructor(config: PcebConfig = {}) {
    this.config = config;
  }

  /** Attempt to bind a claim into the chain. Rejects (no tag emitted) unless classifyClaim() returns "valid". */
  bind(claim: ComplianceEvidenceClaim): PcebBindResult {
    const classification = classifyClaim(claim);

    if (classification === "missing-evidence") {
      return {
        ok: false,
        classification,
        reason: `control ${claim.standard} ${claim.controlId} is marked "evidenced" but carries no evidenceArtifactHash — ` +
          `this would assert live proof that does not exist`,
      };
    }
    if (classification === "unauthorized-evidence") {
      return {
        ok: false,
        classification,
        reason: `control ${claim.standard} ${claim.controlId} is marked "${claim.relevance}" but carries an evidenceArtifactHash — ` +
          `only "evidenced" rows may attach real evidence`,
      };
    }

    const prevPcebTag = this.head;
    const material = pcebMaterial(prevPcebTag, claim);
    const pcebTag = tag(material, this.config);
    this.head = pcebTag;

    const receipt: PcebReceipt = { claim, prevPcebTag, pcebTag };
    this.receipts.push(receipt);
    return { ok: true, receipt };
  }

  /** Current chain head tag. */
  headTag(): string {
    return this.head;
  }
}

/**
 * Pure re-verification of a previously recorded receipt log: recomputes the
 * chain from genesis and confirms every stored tag matches, and that every
 * bound claim independently classifies as "valid" (PCEB.1 + PCEB.2 as an
 * executable check, no class state required).
 */
export function verifyPcebChain(
  receipts: readonly PcebReceipt[],
  config: PcebConfig = {},
): { valid: boolean; brokenAtIndex: number | null; reason: string } {
  let head = PCEB_GENESIS_TAG;

  for (let i = 0; i < receipts.length; i++) {
    const r = receipts[i]!;
    if (classifyClaim(r.claim) !== "valid") {
      return { valid: false, brokenAtIndex: i, reason: `claim at index ${i} does not classify as valid` };
    }
    if (r.prevPcebTag !== head) {
      return { valid: false, brokenAtIndex: i, reason: `prevPcebTag mismatch at index ${i}` };
    }
    const material = pcebMaterial(head, r.claim);
    const expectedTag = tag(material, config);
    if (expectedTag !== r.pcebTag) {
      return { valid: false, brokenAtIndex: i, reason: `pcebTag mismatch at index ${i}` };
    }
    head = r.pcebTag;
  }

  return { valid: true, brokenAtIndex: null, reason: "chain verified" };
}
