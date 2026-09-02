/**
 * LWQP Compliance Evidence — maps an LWQP receipt to real, named AI/ML
 * supply-chain standards, mirroring the `legalVerifyMap.ts` regulatory-
 * evidence pattern (ABA/NIST/EU AI Act) already shipped for legal-verify.
 *
 * STRICT-HONESTY MODEL (same 4-state vocabulary as legal-verify):
 *   "evidenced"      — the receipt's own fields directly satisfy the clause;
 *                       cite the exact field.
 *   "partial"        — the receipt provides SOME of what the clause asks
 *                       for, but a piece is caller-asserted or missing.
 *   "requires-human" — the clause requires a judgment call this pipeline
 *                       cannot make (e.g. risk acceptance, model registry
 *                       cross-check) — flagged, not silently skipped.
 *   "not-applicable" — the clause doesn't apply to a quantization-provenance
 *                       receipt at all.
 *
 * This is a SELF-ASSERTED mapping, not a certification. No standards body
 * has reviewed or audited this mapping. It cites real, public standards
 * (SLSA v1.0, NIST AI RMF 1.0, NIST SP 800-218A SSDF, ISO/IEC 42001:2023)
 * but nothing here claims formal compliance with any of them — only that a
 * specific receipt field is evidence toward a specific named clause.
 */
import type { LwqpReceipt } from "./llmWeightQuantizationProvenance.js";

export type EvidenceStatus = "evidenced" | "partial" | "requires-human" | "not-applicable";

export interface LwqpEvidenceItem {
  framework: string;
  clauseId: string;
  requirement: string;
  status: EvidenceStatus;
  evidence: string;
  receiptField: string;
}

/**
 * Build the compliance evidence array for one LWQP receipt. Pure function of
 * the receipt's own fields — never fetches, never asserts anything about
 * the caller's broader pipeline beyond what the receipt itself proves.
 */
export function buildLwqpComplianceEvidence(receipt: LwqpReceipt): LwqpEvidenceItem[] {
  const { entry } = receipt;
  const items: LwqpEvidenceItem[] = [];

  // --- SLSA v1.0 (Supply-chain Levels for Software Artifacts) ---
  // SLSA's provenance predicate is designed for exactly this: a signed
  // statement that a specific artifact (here, a quantized codebook) was
  // produced by a specific process, verifiable without trusting the
  // producer's infrastructure.
  items.push({
    framework: "SLSA v1.0",
    clauseId: "Provenance — Build definition",
    requirement: "Provenance must identify the artifact and the process that produced it",
    status: "evidenced",
    evidence: `codebookHash (${entry.codebookHash.slice(0, 16)}…) commits to the exact codebook; modelId/layerId identify the target artifact and layer.`,
    receiptField: "entry.codebookHash, entry.modelId, entry.layerId",
  });
  items.push({
    framework: "SLSA v1.0",
    clauseId: "Provenance — Non-falsifiable",
    requirement: "Provenance must be signed by a key controlled by the producer, not forgeable by the consumer",
    status: "evidenced",
    evidence: "signatureHex is an ML-DSA-65 (post-quantum) signature over the entry — verifiable with publicKeyHex alone; forging it requires forging the signature, not a shared secret.",
    receiptField: "signatureHex, publicKeyHex",
  });
  items.push({
    framework: "SLSA v1.0",
    clauseId: "Provenance — Dependencies complete",
    requirement: "Provenance should trace the artifact to its predecessor in a build chain",
    status: "partial",
    evidence: `prevLwqpTag (${entry.quantizedAtMs === undefined ? "genesis" : receipt.prevLwqpTag.slice(0, 16) + "…"}) links this receipt to the prior one in sequence, but LWQP chains ONE tensor's history — it does not trace the checkpoint's upstream training data or base-model provenance.`,
    receiptField: "prevLwqpTag",
  });

  // --- NIST AI RMF 1.0 (AI 100-1) ---
  items.push({
    framework: "NIST AI RMF 1.0",
    clauseId: "MEASURE 2.x — Model performance is measured and documented",
    requirement: "AI system risks from performance degradation should be measured against a documented threshold",
    status: "evidenced",
    evidence: `finalDistortion (${entry.finalDistortion}) is measured against a caller-declared distortionBound (${entry.distortionBound}); verdict (${entry.verdict}) is the deterministic, auditable result of that comparison — not a self-reported claim.`,
    receiptField: "entry.finalDistortion, entry.distortionBound, entry.verdict",
  });
  items.push({
    framework: "NIST AI RMF 1.0",
    clauseId: "MANAGE 2.x — Risks from third-party components are documented",
    requirement: "Risks introduced by third-party or supply-chain AI components should be identified and tracked",
    status: "requires-human",
    evidence: "The receipt proves a SPECIFIC codebook's distortion stayed in-bound; it does not evaluate whether that bound itself is appropriate for the model's deployment context — that risk-acceptance decision requires a human reviewer.",
    receiptField: "entry.distortionBound",
  });
  items.push({
    framework: "NIST AI RMF 1.0",
    clauseId: "GOVERN 1.x — AI risks are documented via traceable identifiers",
    requirement: "AI system components should carry traceable identifiers for later audit",
    status: "partial",
    evidence: `modelId ("${entry.modelId}") and layerId ("${entry.layerId}") give a traceable label, but these are caller-asserted strings, not independently verified against a model registry.`,
    receiptField: "entry.modelId, entry.layerId",
  });

  // --- NIST SP 800-218A (SSDF for AI/ML) ---
  items.push({
    framework: "NIST SP 800-218A",
    clauseId: "PW.9.1 — Configuration of AI model artifacts is tracked",
    requirement: "The configuration/version of a deployed AI model artifact should be tracked and verifiable",
    status: "evidenced",
    evidence: "lwqpTag (sha256 of the signed entry + signature) is a unique, tamper-evident fingerprint for this exact quantization configuration and result.",
    receiptField: "lwqpTag",
  });
  items.push({
    framework: "NIST SP 800-218A",
    clauseId: "PO.3.2 — Toolchain outputs are verifiable by consumers",
    requirement: "Consumers of a build/quantization toolchain's output should be able to verify it without re-running the toolchain",
    status: "evidenced",
    evidence: "verifyLwqpReceipt/verifyLwqpReceiptHex check the signature and tag using only the public key and the receipt JSON — no access to this repo's quantization code or the original checkpoint is required.",
    receiptField: "signatureHex, publicKeyHex, lwqpTag",
  });

  // --- ISO/IEC 42001:2023 (AI management systems) ---
  items.push({
    framework: "ISO/IEC 42001:2023",
    clauseId: "Annex A.6 — AI system technical documentation and record-keeping",
    requirement: "Technical records of AI system data processing operations should be retained and verifiable",
    status: "evidenced",
    evidence: "quantizedAtMs timestamp plus the signed, chained receipt IS the retained technical record for this quantization operation.",
    receiptField: "entry.quantizedAtMs, lwqpTag",
  });
  items.push({
    framework: "ISO/IEC 42001:2023",
    clauseId: "Annex A.9 — Impact assessment for AI system changes",
    requirement: "Organizations should assess the impact of changes (e.g. re-quantization) to a deployed AI system",
    status: "not-applicable",
    evidence: "LWQP proves a single quantization event's provenance and distortion bound; it does not perform or replace an organizational impact assessment for deploying the change.",
    receiptField: "n/a",
  });

  return items;
}

/** Convenience summary used by CLI/UI: counts per status, for a one-line rollup. */
export function summarizeLwqpComplianceEvidence(items: LwqpEvidenceItem[]): Record<EvidenceStatus, number> {
  const counts: Record<EvidenceStatus, number> = {
    evidenced: 0,
    partial: 0,
    "requires-human": 0,
    "not-applicable": 0,
  };
  for (const item of items) counts[item.status]++;
  return counts;
}
