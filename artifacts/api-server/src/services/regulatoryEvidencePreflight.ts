import { createHash } from "node:crypto";
import { CMMC_L2_REV2_CANONICAL_IDENTIFIERS } from "./cmmcL2SourceCustody.js";

type Catalog = { id: number; frameworkKey: string; version: string; sourceSha256: string | null; authorityRecordEligible: boolean };
type Requirement = { id: number; frameworkVersionId: number; controlKey: string; catalogDepth: string };
type Row = {
  requirement: Requirement | undefined;
  applicability: { id: number; tenantId: string; pilotSystemId: number; requirementId: number; decision: string; rationale: string; decidedBy: string };
  verification?: { id: number; tenantId: string; applicabilityDecisionId: number; evidenceReferenceId: number | null; outcome: string; verifierActorId: string; validUntil: Date | null };
  review?: { id: number; verificationResultId: number; reviewerActorId: string; verifierActorId: string; decision: string };
  evidence?: { id: number; tenantId: string; pilotSystemId: number; sha256: string; revokedAt: Date | null; sourceVerificationStatus: string; lastReverifiedAt: Date | null } | null;
  implementations: { ownerActorId: string; statedBy: string }[];
  poam: { status: string } | null;
};
const SHA = /^[a-f0-9]{64}$/;
const actor = (value: string) => value.trim().toLowerCase();
const canonical = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(",")}}`;
};

/** Evidence prerequisites only. This function cannot issue an action permit. */
export function buildRegulatoryEvidencePreflight(input: {
  projectId: number; pilotId: number; active: boolean; selectedFrameworkIds: number[];
  catalogs: Catalog[]; requirements: Requirement[]; rows: Row[]; catalogTruncated?: boolean;
}, now = new Date()) {
  const reasons = new Set<string>();
  const selected = [...new Set(input.selectedFrameworkIds)].sort((a, b) => a - b);
  if (!selected.length) reasons.add("NO_CATALOG_SELECTED");
  if (!input.active) reasons.add("PILOT_INACTIVE");
  if (input.catalogTruncated) reasons.add("CATALOG_LIMIT_EXCEEDED");
  const tenant = `project:${input.projectId}`;
  const frameworks = selected.map(id => {
    const catalog = input.catalogs.find(c => c.id === id);
    const required = input.requirements.filter(r => r.frameworkVersionId === id).sort((a, b) => a.id - b.id);
    if (!catalog) reasons.add("CATALOG_UNAVAILABLE");
    if (!catalog?.authorityRecordEligible || !SHA.test(catalog.sourceSha256 ?? "")) reasons.add("APPROVED_SOURCE_RECORD_REQUIRED");
    if (!required.length) reasons.add("CATALOG_EMPTY");
    if (catalog?.frameworkKey === "CMMC_L2_NIST_800_171_REV2") {
      const expected = new Set(CMMC_L2_REV2_CANONICAL_IDENTIFIERS);
      const actual = new Set(required.map(r => r.controlKey));
      if (required.length !== expected.size || actual.size !== expected.size || [...expected].some(key => !actual.has(key))) {
        reasons.add("CMMC_LEVEL2_BASELINE_INCOMPLETE");
      }
    }
    const requirements = required.map(requirement => {
      const matches = input.rows.filter(r => r.requirement?.id === requirement.id);
      const row = matches.length === 1 ? matches[0] : undefined;
      const d = row?.applicability, v = row?.verification, review = row?.review, e = row?.evidence;
      let state = "MISSING_APPLICABILITY";
      const scope = d?.tenantId === tenant && d.pilotSystemId === input.pilotId &&
        d.requirementId === requirement.id && !!d.decidedBy.trim() && !!d.rationale.trim();
      if (requirement.catalogDepth !== "AVAILABLE") state = "CATALOG_PARTIAL";
      else if (!scope) state = "MISSING_APPLICABILITY";
      else if (d.decision === "NOT_APPLICABLE") state = "NOT_APPLICABLE";
      else if (d.decision !== "APPLICABLE") state = "APPLICABILITY_PENDING";
      else if (row?.poam && ["OPEN", "IN_PROGRESS"].includes(row.poam.status)) state = "UNRESOLVED_POAM";
      else if (!v || v.tenantId !== tenant || v.applicabilityDecisionId !== d.id || v.outcome !== "PASS" || !actor(v.verifierActorId)) state = "VERIFICATION_REQUIRED";
      else if (!v.validUntil || !Number.isFinite(+v.validUntil) || +v.validUntil <= +now) state = "FINITE_CURRENT_VERIFICATION_REQUIRED";
      else if (!e || e.tenantId !== tenant || e.pilotSystemId !== input.pilotId || v.evidenceReferenceId !== e.id ||
        e.revokedAt || e.sourceVerificationStatus !== "VERIFIED" || !SHA.test(e.sha256)) state = "SOURCE_EVIDENCE_UNVERIFIED";
      else if (!e.lastReverifiedAt || !Number.isFinite(+e.lastReverifiedAt) || +e.lastReverifiedAt > +now ||
        +now - +e.lastReverifiedAt > 5 * 60_000) state = "SOURCE_REVERIFICATION_REQUIRED";
      else if (!review || review.verificationResultId !== v.id || review.decision !== "ACCEPTED" ||
        actor(review.verifierActorId) !== actor(v.verifierActorId) || !actor(review.reviewerActorId) ||
        actor(review.reviewerActorId) === actor(v.verifierActorId) ||
        row!.implementations.some(i => actor(i.ownerActorId) === actor(review.reviewerActorId) || actor(i.statedBy) === actor(review.reviewerActorId))) state = "INDEPENDENT_REVIEW_REQUIRED";
      else state = "EVIDENCE_ACCEPTED";
      if (!["EVIDENCE_ACCEPTED", "NOT_APPLICABLE"].includes(state)) reasons.add(state);
      return {
        requirementId: requirement.id, controlKey: requirement.controlKey, state,
        applicabilityId: d?.id ?? null, verificationId: v?.id ?? null, reviewId: review?.id ?? null,
        evidenceSha256: e?.sha256 ?? null,
        sourceLastReverifiedAt: e?.lastReverifiedAt && Number.isFinite(+e.lastReverifiedAt) ? e.lastReverifiedAt.toISOString() : null,
      };
    });
    return { frameworkVersionId: id, frameworkKey: catalog?.frameworkKey ?? null, version: catalog?.version ?? null,
      sourceSha256: catalog?.sourceSha256 ?? null, requirements };
  });
  const requirements = frameworks.flatMap(f => f.requirements);
  const accepted = requirements.filter(r => r.state === "EVIDENCE_ACCEPTED").length;
  const excluded = requirements.filter(r => r.state === "NOT_APPLICABLE").length;
  if (!accepted) reasons.add("NO_ACCEPTED_APPLICABLE_EVIDENCE");
  const report = {
    schema: "regulatory-evidence-preflight/v1", projectId: input.projectId, pilotId: input.pilotId,
    checkedAt: now.toISOString(), selectedFrameworkIds: selected, frameworks,
    counts: { catalogRequirements: requirements.length, evidenceAccepted: accepted, notApplicable: excluded,
      blocked: requirements.length - accepted - excluded },
    evidenceReadiness: reasons.size ? "BLOCKED" : "READY_FOR_INDEPENDENT_DECISION_REVIEW",
    reasons: [...reasons].sort(), mathematicalQualification: "NOT_EVALUATED",
    decisionAdmission: "NOT_AUTHORIZED", offlineQualification: "NOT_TESTED",
    sourceAuthorityScope: "STORED_CUSTODY_RECORDS_NOT_BYTE_VERIFICATION",
    zoSourceAdmission: "NOT_ESTABLISHED_BY_THIS_REPORT",
    producerCannotSelfApprove: true, certification: false,
  } as const;
  return { ...report, snapshotSha256: createHash("sha256").update(canonical(report)).digest("hex") };
}
