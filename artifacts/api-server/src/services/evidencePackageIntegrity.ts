import { createHash, randomUUID } from "node:crypto";

export type EvidenceSourceStatus = "Built" | "Proposed" | "Synthetic";

export interface EvidenceSourceCapture {
  id: string;
  status: EvidenceSourceStatus;
  transportStatus: "available" | "failed" | "not-integrated";
  recordCount: number;
  records: Array<Record<string, unknown>>;
  capturedAt: string;
  observedAt: string | null;
  limitations: string[];
  failure?: string;
}

export interface EvidencePackageInput {
  domain: string;
  label: string;
  description: string;
  ownerEmail: string;
  sources: EvidenceSourceCapture[];
  generatedAt?: string;
  snapshotId?: string;
}

export interface IntegrityEvidencePackage {
  packageId: string;
  snapshotId: string;
  generatedAt: string;
  generatedBy: string;
  domain: string;
  label: string;
  description: string;
  scope: { type: "authenticated-owner"; ownerScopeId: string };
  content: {
    sourceCounts: { total: number; built: number; proposed: number; synthetic: number };
    evidenceCount: number;
    reviewedCount: number;
    unreviewedCount: number;
    observations: Array<Record<string, unknown>>;
    reviews: Array<Record<string, unknown>>;
    failures: Array<{ sourceId: string; detail: string }>;
    freshness: {
      capturedAt: string;
      newestObservedAt: string | null;
      status: "not_assessed";
      receipt: null;
      limitation: string;
    };
    sources: EvidenceSourceCapture[];
    limitations: string[];
    assessmentStatus: "not_assessed";
  };
  disclaimer: string;
  integrity: {
    algorithm: "SHA-256";
    digestBasisVersion: "gp-evidence-package-canonical-json/v2";
    digestScope: "complete package JSON, excluding only integrity.fullDigest";
    fullDigest: string;
    signature: { status: "not-signed"; algorithm: null; keyId: null };
  };
}

export function canonicalEvidenceJson(value: unknown): string {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalEvidenceJson).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .filter(key => object[key] !== undefined)
    .sort()
    .map(key => `${JSON.stringify(key)}:${canonicalEvidenceJson(object[key])}`)
    .join(",")}}`;
}

export function evidenceSha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function cmmcReviewStatus(input: {
  state: unknown;
  reviewer: unknown;
  originatorEmail: unknown;
  proposerEmail: unknown;
  projectOwnerEmail: unknown;
}): "review_required" | "reviewer_identity_missing" | "invalid_self_review" |
  "reviewer_identity_recorded" | "review_rejected" | "review_state_unknown" {
  if (input.state === "suggested") return "review_required";
  if (input.state === "rejected") return "review_rejected";
  if (input.state !== "accepted") return "review_state_unknown";
  const reviewer = typeof input.reviewer === "string" ? input.reviewer.trim().toLowerCase() : "";
  if (!reviewer) return "reviewer_identity_missing";
  const originators = [input.originatorEmail, input.proposerEmail, input.projectOwnerEmail]
    .filter((email): email is string => typeof email === "string" && email.trim().length > 0)
    .map(email => email.trim().toLowerCase());
  return originators.includes(reviewer) ? "invalid_self_review" : "reviewer_identity_recorded";
}

function withoutDigest(packageData: IntegrityEvidencePackage): Omit<IntegrityEvidencePackage["integrity"], "fullDigest"> {
  const { fullDigest: _rootReference, ...integrity } = packageData.integrity;
  return integrity;
}

export function evidencePackageDigest(packageData: IntegrityEvidencePackage): string {
  const { integrity, ...rest } = packageData;
  return evidenceSha256(canonicalEvidenceJson({
    ...rest,
    integrity: withoutDigest(packageData),
  }));
}

export function verifyEvidencePackage(packageData: IntegrityEvidencePackage): {
  valid: boolean;
  expectedDigest: string;
  actualDigest: string;
  signatureStatus: "not-signed";
} {
  const expectedDigest = evidencePackageDigest(packageData);
  return {
    valid: expectedDigest === packageData.integrity.fullDigest,
    expectedDigest,
    actualDigest: packageData.integrity.fullDigest,
    signatureStatus: "not-signed",
  };
}

export function buildIntegrityEvidencePackage(input: EvidencePackageInput): IntegrityEvidencePackage {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const snapshotId = input.snapshotId ?? randomUUID();
  const ownerScopeId = evidenceSha256(input.ownerEmail.trim().toLowerCase());
  const observations: Array<Record<string, unknown>> = input.sources.flatMap(source =>
    source.records.flatMap(record => {
      const { controlLinks, receipts, ...recordFields } = record;
      const mappings = Array.isArray(controlLinks)
        ? controlLinks.filter((link): link is Record<string, unknown> => !!link && typeof link === "object")
        : [];
      const steps = Array.isArray(receipts)
        ? receipts.filter((receipt): receipt is Record<string, unknown> => !!receipt && typeof receipt === "object")
        : [];
      return [
        { sourceId: source.id, sourceStatus: source.status, ...recordFields },
        ...mappings.map(link => ({
          sourceId: source.id,
          sourceStatus: source.status,
          recordType: "control-link",
          artifactId: record.artifactId,
          ...link,
        })),
        ...steps.map(receipt => ({
          sourceId: source.id,
          sourceStatus: source.status,
          recordType: "governance-step-receipt",
          runId: record.runId,
          ...receipt,
        })),
      ];
    }),
  );
  const reviews = observations
    .filter(record => record.recordType === "control-link" || typeof record.reviewState === "string" ||
      typeof record.reviewedAt === "string" || typeof record.reviewedBy === "string")
    .map(record => ({
      sourceId: record.sourceId,
      artifactId: record.artifactId,
      controlId: record.controlId,
      reviewState: record.reviewState ?? null,
      reviewStatus: record.reviewStatus ?? null,
      reviewedAt: record.reviewedAt ?? null,
      reviewedBy: record.reviewedBy ?? null,
    }));
  const failures = input.sources
    .filter(source => source.failure)
    .map(source => ({ sourceId: source.id, detail: source.failure! }));
  const limitations = [...new Set(input.sources.flatMap(source => source.limitations))];
  const observedTimes = input.sources.flatMap(source =>
    source.records.map(record => record.observedAt).filter((value): value is string => typeof value === "string"),
  );
  const sourceCounts = {
    total: input.sources.length,
    built: input.sources.filter(source => source.status === "Built").length,
    proposed: input.sources.filter(source => source.status === "Proposed").length,
    synthetic: input.sources.filter(source => source.status === "Synthetic").length,
  };
  const packageData: IntegrityEvidencePackage = {
    packageId: `GP-EP-${input.domain.toUpperCase()}-${snapshotId}`,
    snapshotId,
    generatedAt,
    generatedBy: "Guardian Posse Evidence Package Service",
    domain: input.domain,
    label: input.label,
    description: input.description,
    scope: { type: "authenticated-owner", ownerScopeId },
    content: {
      sourceCounts,
      evidenceCount: observations.length,
      reviewedCount: reviews.filter(record => record.reviewStatus === "reviewer_identity_recorded").length,
      unreviewedCount: reviews.filter(record => record.reviewStatus !== "reviewer_identity_recorded").length,
      observations,
      reviews,
      failures,
      freshness: {
        capturedAt: generatedAt,
        newestObservedAt: observedTimes.sort().at(-1) ?? null,
        status: "not_assessed",
        receipt: null,
        limitation: "No signed freshness receipt is included. Snapshot time is not evidence that underlying records remain current.",
      },
      sources: input.sources,
      limitations,
      assessmentStatus: "not_assessed",
    },
    disclaimer:
      "This owner-scoped snapshot contains only records returned by the listed source adapters. It is not an assessment or certification. " +
      "A SHA-256 digest detects changes to this snapshot; it is not a digital signature and does not authenticate the source systems.",
    integrity: {
      algorithm: "SHA-256",
      digestBasisVersion: "gp-evidence-package-canonical-json/v2",
      digestScope: "complete package JSON, excluding only integrity.fullDigest",
      fullDigest: "",
      signature: { status: "not-signed", algorithm: null, keyId: null },
    },
  };
  packageData.integrity.fullDigest = evidencePackageDigest(packageData);
  return packageData;
}

export async function readOwnedEvidenceSnapshot(
  store: { query: (sql: string, values: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> },
  snapshotId: string,
  ownerEmail: string,
): Promise<{ packageData: IntegrityEvidencePackage; snapshotDigest: string } | null> {
  const result = await store.query(
    "SELECT package_json, snapshot_digest FROM gp_evidence_package_snapshots WHERE snapshot_id = $1 AND owner_email = $2 LIMIT 1",
    [snapshotId, ownerEmail.trim().toLowerCase()],
  );
  const row = result.rows[0];
  const packageData = row?.package_json;
  return packageData && typeof packageData === "object" && typeof row?.snapshot_digest === "string"
    ? { packageData: packageData as IntegrityEvidencePackage, snapshotDigest: row.snapshot_digest }
    : null;
}

export function verifyOwnedEvidenceSnapshot(
  snapshot: { packageData: IntegrityEvidencePackage; snapshotDigest: string },
  ownerEmail: string,
) {
  const packageVerification = verifyEvidencePackage(snapshot.packageData);
  const scopeVerified = snapshot.packageData.scope.ownerScopeId === evidenceSha256(ownerEmail.trim().toLowerCase());
  const persistedDigestMatches = packageVerification.expectedDigest === snapshot.snapshotDigest &&
    snapshot.packageData.integrity.fullDigest === snapshot.snapshotDigest;
  return {
    valid: packageVerification.valid && persistedDigestMatches && scopeVerified,
    hashVerified: packageVerification.valid && persistedDigestMatches && scopeVerified,
    expectedDigest: packageVerification.expectedDigest,
    actualDigest: snapshot.snapshotDigest,
    signatureStatus: packageVerification.signatureStatus,
    signatureVerified: false as const,
    scopeVerified,
    persistedDigestMatches,
  };
}