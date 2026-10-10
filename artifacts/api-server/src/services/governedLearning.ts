import { createHash } from "node:crypto";
import { canonicalJson, sovereignPackageManifest } from "../lib/sovereignPackage.js";

export const candidateDispositions = [
  "awaiting-review",
  "approved-for-preparation",
  "rejected",
  "not-evidence-of-correctness",
] as const;
export type CandidateDisposition = typeof candidateDispositions[number];
export type EvidenceStatus =
  | "hash-recorded"
  | "receipt-recorded"
  | "cryptographically-verified"
  | "curated-reference"
  | "unavailable";

export type LearningCandidate = {
  candidateId: string;
  ownerScope: string;
  sourceClass: "verified-run" | "feedback-receipt" | "governance-run" | "package-run" | "model-preparation" | "curated-reference" | "hub-diagnostic";
  sourceType: string;
  sourceId: string;
  evidenceStatus: EvidenceStatus;
  evidenceRefs: string[];
  dataHash: string | null;
  configHash: string | null;
  modelHash: string | null;
  sourceDigest: string;
  disposition: CandidateDisposition;
  reviewRecord: Record<string, unknown> | null;
};

export type LinkedPreparationEvidence = {
  receiptDigest: string;
  modelOrRuntimeDigest: string;
  receiptKeyFingerprint: string;
  receiptSignatureSha256: string;
};

export function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Deliberately metadata-only: callers must never put source bodies in this contract. */
export function makeCandidate(input: Omit<LearningCandidate, "candidateId" | "sourceDigest" | "disposition" | "reviewRecord"> & {
  disposition?: CandidateDisposition; reviewRecord?: Record<string, unknown> | null;
}): LearningCandidate {
  const sourceDigest = sha256(canonicalJson({
    ownerScope: input.ownerScope, sourceClass: input.sourceClass, sourceType: input.sourceType,
    evidenceStatus: input.evidenceStatus,
    sourceId: input.sourceId, evidenceRefs: [...input.evidenceRefs].sort(), dataHash: input.dataHash,
    configHash: input.configHash, modelHash: input.modelHash,
  }));
  return {
    ...input, evidenceRefs: [...new Set(input.evidenceRefs)].sort(),
    candidateId: `glc_${sourceDigest.slice(0, 32)}`, sourceDigest,
    disposition: input.disposition ?? "awaiting-review", reviewRecord: input.reviewRecord ?? null,
  };
}

export function reviewCandidate(candidate: LearningCandidate, disposition: CandidateDisposition, reviewer: string): LearningCandidate {
  if (disposition !== "approved-for-preparation" && disposition !== "rejected") {
    throw new Error("Administrators may only approve-for-preparation or reject a candidate");
  }
  return {
    ...candidate, disposition,
    reviewRecord: {
      reviewedBy: reviewer,
      decision: disposition,
      correctnessCertification: "not-evidence-of-correctness",
      statement: "Approval authorizes preparation consideration only; it is not a correctness certification.",
    },
  };
}

export function buildStagedPosturePack(candidate: LearningCandidate, target: {
  target_id: string; owner_scope: string; key_fingerprint: string; status: string;
}, preparation?: {
  preparation_id: string;
  status: string;
  request_json: any;
  receipt_json: any;
  linkedEvidence?: LinkedPreparationEvidence;
} | null) {
  if (candidate.disposition !== "approved-for-preparation") throw new Error("Only approved-for-preparation candidates may be staged");
  if (target.owner_scope !== candidate.ownerScope || target.status !== "ACTIVE") {
    throw new Error("Select an active administrator-enrolled target owned by this tenant");
  }
  const regulationMappings = sovereignPackageManifest.regulationPacks
    .map(pack => ({ id: pack.id, version: pack.version, metadataSha256: pack.metadataSha256, contentSha256: "contentSha256" in pack ? pack.contentSha256 : null }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const readiness = explicitReadiness(preparation?.receipt_json) ? "OBSERVED_READY" : "NOT_OBSERVED";
  const staged = {
    schema: "gp.governed-learning.posture-pack.v1",
    targetId: target.target_id, targetFingerprint: target.key_fingerprint,
    candidateId: candidate.candidateId, candidateDigest: candidate.sourceDigest,
    sourceDigest: candidate.sourceDigest, regulationMappings,
    receiptState: "STAGED", readiness,
    linkedPreparationId: preparation?.preparation_id ?? null,
    linkedPreparationEvidence: preparation?.linkedEvidence ?? null,
  };
  const canonicalStagedBytesHash = sha256(canonicalJson(staged));
  return { ...staged, canonicalStagedBytesHash };
}

function explicitReadiness(receipt: any): boolean {
  const probes = receipt?.readiness?.probes ?? receipt?.readinessProbes;
  return Array.isArray(probes) && probes.length > 0 && probes.every((probe: any) => probe?.ready === true || probe?.status === "ready");
}