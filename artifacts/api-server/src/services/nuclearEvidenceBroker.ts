/**
 * Nuclear evidence broker.  This is intentionally a reference-only broker:
 * source bytes (CUI, CM payloads, documents, calculator inputs, and AI text)
 * never enter its API or its audit receipt.
 */
import { pool, db } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import {
  cmmcEvidenceArtifactsTable, cmConfigItemsTable, cmRevisionsTable, projectsTable,
  complianceBrokerProposalsTable, complianceRequirementsTable,
  complianceSubmittedEvidenceReferencesTable, nuclearPilotSystemsTable,
  complianceApplicabilityDecisionsTable, complianceVerificationResultsTable, complianceIndependentReviewsTable,
} from "@workspace/db/schema";
import { getGovernanceActionByRowId, appendGovernanceAction, findGovernanceActionByRequestId } from "../lib/governance-action.js";
import { loadVerifiedNucleusFieldReceipt } from "../lib/nucleusFieldReceiptVerification.js";
import { canonical, domainHash, sha256 } from "./governedTrainingBridge.js";
import { appendComplianceAuditLineage, lockComplianceAuditTenant } from "./complianceAuditLineage.js";

const HEX = /^[a-f0-9]{64}$/;
const CONTROL = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const REF = /^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,159}$/;
export const DIRECT_SOURCES = ["cmmc-collector", "site-command-center-cm", "nucleus-field", "pi-telemetry-v1", "governance-approval"] as const;
export const BROKER_SOURCE_CLASSES = [...DIRECT_SOURCES, "verified-legal-audit-pack", "calculator", "fpe", "advisory-ai"] as const;
export type DirectSource = typeof DIRECT_SOURCES[number];
export type EvidenceClass = "direct" | "corroborating" | "advisory";

export type EvidenceProposalEnvelope = {
  schema: "nuclear-evidence-proposal/v1"; proposalId: string; tenant: string; project: number;
  system: string; asset: string; controlCandidate: string; sourceClass: DirectSource | "verified-legal-audit-pack" | "calculator" | "fpe" | "advisory-ai";
  evidenceClass: EvidenceClass; sourceRecord: string; sourceHash: string; signer: string | null;
  key: string | null; timestamp: string; freshness: { status: "fresh" | "stale"; checkedAt: string };
  verificationResult: "verified" | "rejected" | "unsupported"; retention: "source-governed";
  diagnostic: string | null;
  canonicalScope?: { pilotSystemId: number; requirementId: number };
};

function bindCanonicalScope(proposal: EvidenceProposalEnvelope, pilotSystemId: number | null, requirementId: number | null): EvidenceProposalEnvelope {
  if (!pilotSystemId || !requirementId) throw new Error("canonical_scope_lost");
  return { ...proposal, canonicalScope: { pilotSystemId, requirementId },
    proposalId: `nep2_${domainHash("nuclear-evidence/scoped-proposal/v2",
      canonical({ sourceProposalId: proposal.proposalId, pilotSystemId, requirementId })).slice(0, 48)}` };
}

export type ProposalRequest = {
  projectId: number; system: string; asset: string; controlCandidate: string;
  sourceClass: EvidenceProposalEnvelope["sourceClass"]; sourceRecord: string;
  pilotSystemId?: number; requirementId?: number;
};

const SOURCE_REVERIFICATION_TIMEOUT_MS = 5_000;
const SOURCE_REVERIFICATION_BATCH_SIZE = 8;
const SOURCE_REVERIFICATION_MAX_ACCEPTED = 250;

export type SourceRefreshFailure = {
  proposalId: string;
  state: "STALE" | "SOURCE_INVALID";
  outcome: "FAIL" | "INCONCLUSIVE";
  diagnostic: string;
  checkedAt: string;
};

export async function boundedVerifyProposal(input: ProposalRequest, timeoutMs = SOURCE_REVERIFICATION_TIMEOUT_MS): Promise<
  { proposal: EvidenceProposalEnvelope; diagnostic: null } |
  { proposal: null; diagnostic: string }
> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      verifyProposal(input).then(proposal => ({ proposal, diagnostic: null } as const)),
      new Promise<{ proposal: null; diagnostic: string }>(resolve => {
        timer = setTimeout(() => resolve({ proposal: null, diagnostic: "source reverification timed out" }), timeoutMs);
      }),
    ]);
  } catch (error) {
    return { proposal: null, diagnostic: error instanceof Error ? error.message : "source reverification failed" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function classifySourceRefresh(
  current: EvidenceProposalEnvelope | null,
  diagnostic: string | null,
) {
  const unavailable = !current;
  const fresh = current?.verificationResult === "verified" && current.freshness.status === "fresh";
  const staleSource = current?.freshness.status === "stale";
  const state: "ACCEPTED" | "STALE" | "SOURCE_INVALID" =
    fresh ? "ACCEPTED" : unavailable || staleSource ? "STALE" : "SOURCE_INVALID";
  const outcome: "PASS" | "FAIL" | "INCONCLUSIVE" =
    fresh ? "PASS" : state === "STALE" ? "INCONCLUSIVE" : "FAIL";
  return {
    fresh, state, outcome,
    sourceVerificationStatus: fresh ? "VERIFIED" : unavailable ? "INCONCLUSIVE" :
      staleSource ? "STALE" : "REVERIFICATION_FAILED",
    diagnostic: diagnostic ?? current?.diagnostic ??
      (outcome === "INCONCLUSIVE" ? "source stale or unavailable" : outcome === "PASS" ? "source reverified" : "source reverification failed"),
    revoked: current?.verificationResult === "rejected",
  } as const;
}

function validInput(input: ProposalRequest): string | null {
  if (!Number.isSafeInteger(input.projectId) || input.projectId < 1) return "invalid_project_id";
  if (!BROKER_SOURCE_CLASSES.includes(input.sourceClass)) return "unsupported_source_class";
  if (typeof input.system !== "string" || !input.system.trim() || input.system.length > 160 || /[\x00-\x1f]/.test(input.system) ||
    typeof input.asset !== "string" || !CONTROL.test(input.asset) ||
    typeof input.controlCandidate !== "string" || !CONTROL.test(input.controlCandidate)) return "invalid_scope_or_control";
  if (typeof input.sourceRecord !== "string" || !REF.test(input.sourceRecord)) return "invalid_source_reference";
  if ([input.pilotSystemId, input.requirementId].some(id => id !== undefined && (!Number.isSafeInteger(id) || id < 1))) return "invalid_canonical_identifier";
  return null;
}
function stale(at: string, maxAgeMs = 30 * 24 * 60 * 60 * 1000) {
  const value = Date.parse(at);
  return !Number.isFinite(value) || Date.now() - value > maxAgeMs || value > Date.now() + 300_000;
}
export async function ownsProject(projectId: number, actor: string, admin: boolean): Promise<boolean> {
  const [project] = await db.select({ ownerEmail: projectsTable.ownerEmail }).from(projectsTable)
    .where(eq(projectsTable.id, projectId)).limit(1);
  return !!project && (admin || project.ownerEmail === actor);
}
/** Asset scope is server-derived from the project's CM inventory, never trusted
 * from a client label.  The public reference format deliberately contains only
 * a numeric CM item id (cm-ci:<id>). */
async function ownsAsset(projectId: number, asset: string): Promise<boolean> {
  const match = /^cm-ci:([1-9][0-9]*)$/.exec(asset);
  if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) > 2147483647) return false;
  const [row] = await db.select({ id: cmConfigItemsTable.id }).from(cmConfigItemsTable)
    .where(and(eq(cmConfigItemsTable.id, Number(match[1])), eq(cmConfigItemsTable.projectId, projectId))).limit(1);
  return !!row;
}
function rejected(input: ProposalRequest, reason: string): EvidenceProposalEnvelope {
  return envelope(input, "0".repeat(64), null, null, new Date().toISOString(), "rejected", reason);
}
function envelope(input: ProposalRequest, hash: string, signer: string | null, key: string | null, timestamp: string,
  verificationResult: EvidenceProposalEnvelope["verificationResult"], diagnostic: string | null,
): EvidenceProposalEnvelope {
  const proposalId = `nep_${domainHash("nuclear-evidence/proposal/v1", canonical({
    project: input.projectId, system: input.system, asset: input.asset, control: input.controlCandidate,
    source: input.sourceClass, record: input.sourceRecord, hash,
  })).slice(0, 48)}`;
  return {
    schema: "nuclear-evidence-proposal/v1", proposalId, tenant: `project:${input.projectId}`, project: input.projectId,
    system: input.system, asset: input.asset, controlCandidate: input.controlCandidate, sourceClass: input.sourceClass,
    evidenceClass: "direct", sourceRecord: input.sourceRecord, sourceHash: hash, signer, key, timestamp,
    freshness: { status: stale(timestamp) ? "stale" : "fresh", checkedAt: new Date().toISOString() },
    verificationResult, retention: "source-governed", diagnostic,
  };
}

/** Source re-verification; this accepts only stable IDs and returns no source content. */
export async function verifyProposal(input: ProposalRequest): Promise<EvidenceProposalEnvelope> {
  const invalid = validInput(input);
  if (invalid) return rejected(input, invalid);
  if (input.sourceClass === "calculator" || input.sourceClass === "fpe" || input.sourceClass === "advisory-ai") {
    return rejected(input, "advisory_and_calculator_outputs_cannot_be_direct_evidence");
  }
  if (input.sourceClass === "verified-legal-audit-pack") {
    return envelope(input, "0".repeat(64), null, null, new Date().toISOString(), "unsupported",
      "verified_legal_audit_packs_are_legal_review_provenance_only");
  }
  if (input.sourceClass === "cmmc-collector") {
    const [row] = await db.select().from(cmmcEvidenceArtifactsTable).where(and(
      eq(cmmcEvidenceArtifactsTable.id, input.sourceRecord), eq(cmmcEvidenceArtifactsTable.projectId, input.projectId),
    )).limit(1);
    if (!row || !HEX.test(row.sha256) || !row.objectGeneration || !row.objectPath ||
      !["collector", "otcomply", "verigate"].includes(row.sourceType)) return rejected(input, "immutable_cmmc_collector_artifact_required");
    return envelope(input, row.sha256, row.receiptId, row.receiptTag, row.receiptTs ?? row.createdAt.toISOString(), "verified", null);
  }
  if (input.sourceClass === "site-command-center-cm") {
    const revisionId = Number(input.sourceRecord);
    if (!Number.isSafeInteger(revisionId)) return rejected(input, "invalid_cm_revision_reference");
    const [row] = await db.select({ hash: cmRevisionsTable.contentHash, status: cmRevisionsTable.status, author: cmRevisionsTable.authorEmail, createdAt: cmRevisionsTable.createdAt })
      .from(cmRevisionsTable).innerJoin(cmConfigItemsTable, eq(cmRevisionsTable.ciId, cmConfigItemsTable.id))
      .where(and(eq(cmRevisionsTable.id, revisionId), eq(cmConfigItemsTable.projectId, input.projectId))).limit(1);
    if (!row || row.status !== "released" || !HEX.test(row.hash)) return rejected(input, "released_hash_chained_cm_revision_required");
    return envelope(input, row.hash, row.author, null, row.createdAt.toISOString(), "verified", null);
  }
  if (input.sourceClass === "nucleus-field") {
    const receipt = await loadVerifiedNucleusFieldReceipt(input.sourceRecord);
    if (!receipt || receipt.chainValid !== true || receipt.failedBlocks?.length) return rejected(input, "signed_continuous_nucleus_field_receipt_required");
    return envelope(input, sha256(canonical({ receiptId: receipt.receiptId, tag: receipt.hubChainTag })), receipt.nodeId,
      receipt.publicKeyFingerprint, receipt.eventTs, "verified", null);
  }
  if (input.sourceClass === "pi-telemetry-v1") {
    const { rows } = await pool.query<{ receipt_hash: string; issued_at: string; key_id: string; node_id: string; crypto_status: string; status: string }>(
      `SELECT p.receipt_hash,p.issued_at,p.key_id,p.node_id,p.crypto_status,k.status
         FROM pi_telemetry_packets p JOIN pi_telemetry_node_keys k ON k.key_id=p.key_id
        WHERE p.receipt_hash=$1 AND p.accepted=true AND p.verified=true LIMIT 1`, [input.sourceRecord],
    );
    const row = rows[0];
    if (!row || row.crypto_status !== "verified" || row.status !== "active" || !HEX.test(row.receipt_hash) || stale(row.issued_at))
      return rejected(input, "verified_v1_active_key_continuous_pi_telemetry_required");
    return envelope(input, row.receipt_hash, row.node_id, row.key_id, row.issued_at, "verified", null);
  }
  const record = await getGovernanceActionByRowId(Number(input.sourceRecord));
  if (!record || !record.integrity.keyed || record.envelope.phase !== "authorization" ||
    record.envelope.decision !== "allowed" || !record.envelope.approvalBoundary.required ||
    !record.envelope.approvalBoundary.satisfied || !record.envelope.approvalBoundary.approver ||
    !record.envelope.target.startsWith(`project/${input.projectId}/`))
    return rejected(input, "authenticated_governance_approval_required");
  return envelope(input, domainHash("nuclear-evidence/governance/v1", canonical(record.envelope)),
    record.envelope.approvalBoundary.approver, record.integrity.mac, record.recordedAt, "verified", null);
}

/** Read-only qualification. Producer labels and a successful check never accept evidence. */
export async function qualifyEvidenceCollection(input: ProposalRequest, actor: string, admin: boolean) {
  const invalid = validInput(input);
  if (invalid) throw new Error(invalid);
  if (!(await ownsProject(input.projectId, actor, admin))) throw new Error("project_access_denied");
  if (!(await ownsAsset(input.projectId, input.asset))) throw new Error("asset_not_in_authoritative_project_scope");
  const pilots = await db.select({ id: nuclearPilotSystemsTable.id }).from(nuclearPilotSystemsTable)
    .where(and(eq(nuclearPilotSystemsTable.projectId, input.projectId), eq(nuclearPilotSystemsTable.tenantId, `project:${input.projectId}`),
      eq(nuclearPilotSystemsTable.systemName, input.system), eq(nuclearPilotSystemsTable.active, true),
      input.pilotSystemId ? eq(nuclearPilotSystemsTable.id, input.pilotSystemId) : undefined)).limit(2);
  const requirements = await db.select({ id: complianceRequirementsTable.id }).from(complianceRequirementsTable)
    .where(and(eq(complianceRequirementsTable.controlKey, input.controlCandidate),
      input.requirementId ? eq(complianceRequirementsTable.id, input.requirementId) : undefined)).limit(2);
  if (!pilots.length || !requirements.length) throw new Error("canonical_pilot_system_and_requirement_required");
  if (pilots.length !== 1 || requirements.length !== 1) throw new Error("ambiguous_scope_supply_exact_pilot_and_requirement_ids");
  const current = await boundedVerifyProposal(input);
  if (current.proposal) current.proposal = bindCanonicalScope(current.proposal, pilots[0].id, requirements[0].id);
  const ready = !!current.proposal && current.proposal.verificationResult === "verified" && current.proposal.freshness.status === "fresh";
  const qualification = {
    schema: "nuclear-evidence-collection-qualification/v1",
    projectId: input.projectId, pilotSystemId: pilots[0].id, requirementId: requirements[0].id,
    checkedAt: new Date().toISOString(), state: ready ? "READY_TO_SUBMIT" : "BLOCKED",
    sourceClass: input.sourceClass, sourceRecord: input.sourceRecord,
    sourceSha256: ready ? current.proposal!.sourceHash : null,
    diagnostic: current.proposal?.diagnostic ?? (ready ? null : "source_unavailable_or_timed_out"),
    qualificationScope: "BROKER_SOURCE_REFERENCE_CHECKS",
    byteLevelVerification: "NOT_ESTABLISHED_BY_THIS_CHECK",
    nativeExecutionAttestation: "NOT_ESTABLISHED_BY_THIS_CHECK",
    independentAcceptance: "NOT_ACCEPTED", mathematicalQualification: "NOT_EVALUATED",
    decisionAdmission: "NOT_AUTHORIZED", certification: false,
  };
  return { qualification, proposal: current.proposal, pilot: pilots[0], requirement: requirements[0] };
}

export async function propose(input: ProposalRequest, actor: string, admin: boolean) {
  const { qualification, proposal, pilot, requirement } = await qualifyEvidenceCollection(input, actor, admin);
  if (!proposal || qualification.state !== "READY_TO_SUBMIT") throw new Error(qualification.diagnostic ?? "collection_not_qualified");
  const receipt = await appendGovernanceAction({
    actionId: proposal.proposalId, requestId: `nuclear-evidence-proposal:${proposal.proposalId}`, agent: "nuclear-evidence-broker",
    actor: domainHash("nuclear-evidence/actor/v1", actor), actionType: "evidence.propose", target: `project/${input.projectId}/asset/${input.asset}`,
    phase: "evidence", decision: "pending", outcome: "requested", approvalRequired: true,
    evidenceHashes: proposal.sourceHash === "0".repeat(64) ? [] : [proposal.sourceHash],
    payloadHashes: { proposal: domainHash("nuclear-evidence/envelope/v1", canonical(proposal)) },
    context: { proposal },
  });
  // A proposal is authoritative only after its stable identifiers and
  // re-verifiable source reference have been stored server-side.  The signed
  // governance action remains lineage; no client envelope is persisted as truth.
  await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(complianceBrokerProposalsTable).values({
      proposalId: proposal.proposalId, tenantId: `project:${input.projectId}`, pilotSystemId: pilot?.id ?? null,
      projectId: input.projectId, requirementId: requirement?.id ?? null, controlCandidate: input.controlCandidate, systemKey: input.system,
      assetReference: input.asset, sourceClass: input.sourceClass, sourceRecord: input.sourceRecord,
      proposedBy: actor, evidenceReferenceId: null,
      state: proposal.verificationResult === "verified" ? "PENDING" : "UNSUPPORTED",
    }).onConflictDoNothing().returning({ id: complianceBrokerProposalsTable.id });
    if (inserted) await appendComplianceAuditLineage(tx, { tenantId: `project:${input.projectId}`, actorId: actor,
      eventType: "broker.proposed", entityType: "broker-proposal", entityId: proposal.proposalId, payload: {
      sourceClass: input.sourceClass, sourceRecord: input.sourceRecord, sourceHash: proposal.sourceHash,
      verificationResult: proposal.verificationResult,
    } });
  });
  return { proposal, receiptId: receipt.rowId, replayed: receipt.replayed, persisted: true };
}

export async function reviewByProposalId(proposalId: string, actor: string, admin: boolean, decision: "accepted" | "rejected") {
  if (!admin) throw new Error("reviewer_role_required");
  const [stored] = await db.select().from(complianceBrokerProposalsTable)
    .where(eq(complianceBrokerProposalsTable.proposalId, proposalId)).limit(1);
  if (!stored) throw new Error("proposal_not_found");
  if (stored.state === "ACCEPTED" || stored.state === "REJECTED") {
    const prior = await findGovernanceActionByRequestId(`nuclear-evidence-review:${proposalId}:${decision}`);
    if (prior) return { rowId: prior.rowId, envelope: prior.envelope, replayed: true };
    throw new Error("proposal_already_reviewed");
  }
  let proposal = await verifyProposal({
    projectId: stored.projectId, system: stored.systemKey, asset: stored.assetReference,
    controlCandidate: stored.controlCandidate,
    sourceClass: stored.sourceClass as ProposalRequest["sourceClass"], sourceRecord: stored.sourceRecord,
  });
  if (stored.proposalId.startsWith("nep2_")) proposal = bindCanonicalScope(proposal, stored.pilotSystemId, stored.requirementId);
  if (!(await ownsProject(proposal.project, actor, admin))) throw new Error("project_access_denied");
  if (!(await ownsAsset(proposal.project, proposal.asset))) throw new Error("asset_not_in_authoritative_project_scope");
  const original = await findGovernanceActionByRequestId(`nuclear-evidence-proposal:${proposalId}`);
  if (!original) throw new Error("proposal_receipt_not_found");
  const reviewerHash = domainHash("nuclear-evidence/reviewer/v1", actor);
  // Both values use the same actor domain in their respective records. A
  // submitter cannot self-accept, including after a process restart.
  if (original.envelope.actor === domainHash("nuclear-evidence/actor/v1", actor)) throw new Error("independent_human_review_required");
  const proposer = proposalId;
  if (proposal.verificationResult !== "verified" && decision === "accepted") throw new Error("unverified_proposal_cannot_be_accepted");
  let reverified = await verifyProposal({ projectId: proposal.project, system: proposal.system, asset: proposal.asset, controlCandidate: proposal.controlCandidate, sourceClass: proposal.sourceClass, sourceRecord: proposal.sourceRecord });
  if (stored.proposalId.startsWith("nep2_")) reverified = bindCanonicalScope(reverified, stored.pilotSystemId, stored.requirementId);
  if (decision === "accepted" && (
    proposal.proposalId !== stored.proposalId ||
    reverified.proposalId !== proposal.proposalId ||
    reverified.verificationResult !== "verified" ||
    reverified.freshness.status !== "fresh"
  )) {
    // Revocation, chain failure, and staleness are not historical notes: the
    // durable proposal state is immediately downgraded before rejection.
    await db.update(complianceBrokerProposalsTable).set({
      state: reverified.freshness.status === "stale" ? "STALE" : "SOURCE_INVALID",
    }).where(eq(complianceBrokerProposalsTable.id, stored.id));
    if (stored.evidenceReferenceId) {
      await db.update(complianceSubmittedEvidenceReferencesTable).set({
        sourceVerificationStatus: reverified.freshness.status === "stale" ? "STALE" : "REVERIFICATION_FAILED",
        lastReverifiedAt: new Date(),
        ...(reverified.verificationResult === "rejected" ? { revokedAt: new Date() } : {}),
      }).where(eq(complianceSubmittedEvidenceReferencesTable.id, stored.evidenceReferenceId));
    }
    throw new Error("source_reverification_failed");
  }
  const [applicability] = stored.pilotSystemId && stored.requirementId
    ? await db.select().from(complianceApplicabilityDecisionsTable).where(and(
      eq(complianceApplicabilityDecisionsTable.pilotSystemId, stored.pilotSystemId),
      eq(complianceApplicabilityDecisionsTable.requirementId, stored.requirementId),
    )).limit(1)
    : [];
  if (decision === "accepted" && !applicability) throw new Error("canonical_applicability_required_before_acceptance");
  let acceptedEvidenceReferenceId: number | null = null;
  await db.transaction(async (tx) => {
    // When the proposal is scoped to a canonical requirement, persist the
    // re-verification and independent decision as one atomic projection.
    if (applicability) {
      let evidenceReferenceId: number | null = null;
      if (decision === "accepted") {
        const [evidence] = await tx.insert(complianceSubmittedEvidenceReferencesTable).values({
        tenantId: stored.tenantId, pilotSystemId: stored.pilotSystemId!, requiredEvidenceTypeId: null,
        sourceSystem: stored.sourceClass, externalReference: stored.sourceRecord,
        assetUri: `broker://${stored.sourceClass}/${stored.sourceRecord}`, sha256: reverified.sourceHash,
        signature: reverified.signer, signatureAlgorithm: reverified.key ? "source-governed" : null,
        observedAt: new Date(reverified.timestamp), lastReverifiedAt: new Date(),
        sourceVerificationStatus: "VERIFIED", submittedBy: stored.proposedBy,
        }).onConflictDoNothing().returning({ id: complianceSubmittedEvidenceReferencesTable.id });
        evidenceReferenceId = evidence?.id ?? (await tx.select({ id: complianceSubmittedEvidenceReferencesTable.id })
          .from(complianceSubmittedEvidenceReferencesTable).where(and(
            eq(complianceSubmittedEvidenceReferencesTable.tenantId, stored.tenantId),
            eq(complianceSubmittedEvidenceReferencesTable.sourceSystem, stored.sourceClass),
            eq(complianceSubmittedEvidenceReferencesTable.externalReference, stored.sourceRecord),
            eq(complianceSubmittedEvidenceReferencesTable.sha256, reverified.sourceHash),
          )).limit(1))[0]?.id ?? null;
        acceptedEvidenceReferenceId = evidenceReferenceId;
      }
      const [verification] = await tx.insert(complianceVerificationResultsTable).values({
        tenantId: stored.tenantId, applicabilityDecisionId: applicability.id, evidenceReferenceId,
        outcome: reverified.verificationResult === "verified" ? "PASS" : "FAIL", verifierActorId: stored.proposedBy,
        verificationMethod: "nuclear-evidence-broker-source-reverification", findings: reverified.diagnostic ?? "source reverified",
        validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      }).returning({ id: complianceVerificationResultsTable.id });
      await tx.insert(complianceIndependentReviewsTable).values({
        tenantId: stored.tenantId, verificationResultId: verification.id, reviewerActorId: actor,
        verifierActorId: stored.proposedBy, decision: decision === "accepted" ? "ACCEPTED" : "REJECTED",
        rationale: "Independent broker review after server-side source re-verification",
      });
    }
    await tx.update(complianceBrokerProposalsTable).set({ state: decision === "accepted" ? "ACCEPTED" : "REJECTED", evidenceReferenceId: acceptedEvidenceReferenceId, reviewedAt: new Date() })
      .where(eq(complianceBrokerProposalsTable.id, stored.id));
    await appendComplianceAuditLineage(tx, { tenantId: stored.tenantId, actorId: actor,
      eventType: `broker.${decision}`, entityType: "broker-proposal", entityId: proposalId, payload: {
      sourceHash: reverified.sourceHash, evidenceReferenceId: acceptedEvidenceReferenceId,
      verificationResult: reverified.verificationResult,
    } });
  });
  return appendGovernanceAction({
    actionId: stored.proposalId, requestId: `nuclear-evidence-review:${stored.proposalId}:${decision}`, agent: "nuclear-evidence-broker",
    actor: domainHash("nuclear-evidence/reviewer/v1", actor), actionType: "evidence.review", target: `project/${proposal.project}/control/${proposal.controlCandidate}`,
    phase: "authorization", decision: decision === "accepted" ? "allowed" : "denied", outcome: decision === "accepted" ? "allowed" : "denied",
    approvalRequired: true, approvalSatisfied: true, approver: reviewerHash,
    evidenceHashes: reverified.sourceHash === "0".repeat(64) ? [] : [reverified.sourceHash],
    payloadHashes: { proposal: domainHash("nuclear-evidence/envelope/v1", canonical(proposal)), reverified: domainHash("nuclear-evidence/envelope/v1", canonical(reverified)) },
    context: { proposalId: proposer, requirement: proposal.controlCandidate, decision, sourceClass: proposal.sourceClass },
  });
}

/** Compatibility shim: deliberately ignores all caller supplied envelope fields
 * other than its opaque proposal id. */
export async function review(proposal: EvidenceProposalEnvelope, actor: string, admin: boolean, decision: "accepted" | "rejected") {
  return reviewByProposalId(proposal.proposalId, actor, admin, decision);
}

export type RefreshAcceptedProposalStatusesInput = {
  projectId: number;
  pilotSystemId: number;
  actor: string;
};

/** Route-independent freshness service. Callers authorize the project before
 * invoking it. Source reads are bounded and every checkedAt/result projection
 * is serialized, idempotent under concurrent refreshes, and transactional. */
export async function refreshAcceptedProposalStatuses(input: RefreshAcceptedProposalStatusesInput) {
  const { projectId, pilotSystemId, actor } = input;
  const proposals = await db.select().from(complianceBrokerProposalsTable).where(and(
    eq(complianceBrokerProposalsTable.projectId, projectId),
    eq(complianceBrokerProposalsTable.pilotSystemId, pilotSystemId),
    eq(complianceBrokerProposalsTable.state, "ACCEPTED"),
  )).limit(SOURCE_REVERIFICATION_MAX_ACCEPTED + 1);
  if (proposals.length > SOURCE_REVERIFICATION_MAX_ACCEPTED) throw new Error("accepted_source_reverification_bound_exceeded");
  const refreshStartedAt = new Date();
  const refreshDeadline = refreshStartedAt.getTime() + SOURCE_REVERIFICATION_TIMEOUT_MS;
  let invalidated = 0;
  const failures: SourceRefreshFailure[] = [];
  for (let offset = 0; offset < proposals.length; offset += SOURCE_REVERIFICATION_BATCH_SIZE) {
    const batch = proposals.slice(offset, offset + SOURCE_REVERIFICATION_BATCH_SIZE);
    await Promise.all(batch.map(async stored => {
      const checkedAt = new Date();
      const result = await boundedVerifyProposal({
        projectId: stored.projectId, system: stored.systemKey, asset: stored.assetReference,
        controlCandidate: stored.controlCandidate, sourceClass: stored.sourceClass as ProposalRequest["sourceClass"],
        sourceRecord: stored.sourceRecord,
      }, Math.max(1, refreshDeadline - Date.now()));
      const current = result.proposal;
      const classification = classifySourceRefresh(current, result.diagnostic);
      const { fresh, outcome, sourceVerificationStatus, diagnostic } = classification;
      const state = classification.state === "ACCEPTED" ? "STALE" : classification.state;
      const applied = await db.transaction(async tx => {
        await lockComplianceAuditTenant(tx, stored.tenantId);
        const [authoritative] = await tx.select().from(complianceBrokerProposalsTable)
          .where(eq(complianceBrokerProposalsTable.id, stored.id)).limit(1);
        if (!authoritative || authoritative.state !== "ACCEPTED" || !authoritative.evidenceReferenceId) return false;
        const [evidence] = await tx.select().from(complianceSubmittedEvidenceReferencesTable)
          .where(eq(complianceSubmittedEvidenceReferencesTable.id, authoritative.evidenceReferenceId)).limit(1);
        // Another refresh that began after this one already committed a result.
        if (!evidence || (evidence.lastReverifiedAt && evidence.lastReverifiedAt.getTime() >= checkedAt.getTime())) return false;
        const [applicability] = authoritative.requirementId
          ? await tx.select().from(complianceApplicabilityDecisionsTable).where(and(
            eq(complianceApplicabilityDecisionsTable.tenantId, authoritative.tenantId),
            eq(complianceApplicabilityDecisionsTable.pilotSystemId, pilotSystemId),
            eq(complianceApplicabilityDecisionsTable.requirementId, authoritative.requirementId),
          )).limit(1) : [];
        await tx.update(complianceSubmittedEvidenceReferencesTable).set({
          sourceVerificationStatus, lastReverifiedAt: checkedAt,
          ...(classification.revoked ? { revokedAt: checkedAt } : {}),
        }).where(eq(complianceSubmittedEvidenceReferencesTable.id, authoritative.evidenceReferenceId));
        if (!fresh) {
          if (applicability) await tx.insert(complianceVerificationResultsTable).values({
            tenantId: authoritative.tenantId, applicabilityDecisionId: applicability.id,
            evidenceReferenceId: authoritative.evidenceReferenceId, outcome,
            verifierActorId: "nuclear-evidence-broker", verificationMethod: "source-status-refresh",
            findings: diagnostic, verifiedAt: checkedAt, validUntil: checkedAt,
          });
          await tx.update(complianceBrokerProposalsTable).set({ state })
            .where(eq(complianceBrokerProposalsTable.id, authoritative.id));
        }
        await appendComplianceAuditLineage(tx, {
          tenantId: stored.tenantId, actorId: actor,
          eventType: fresh ? "broker.source-reverified" : "broker.source-invalidated",
          entityType: "broker-proposal", entityId: stored.proposalId,
          payload: { checkedAt: checkedAt.toISOString(), state: fresh ? "ACCEPTED" : state, outcome,
            sourceVerificationStatus, sourceClass: stored.sourceClass, sourceHash: current?.sourceHash ?? null, diagnostic },
        });
        return true;
      });
      if (applied && !fresh && outcome !== "PASS") {
        failures.push({ proposalId: stored.proposalId, state, outcome, diagnostic, checkedAt: checkedAt.toISOString() });
        invalidated++;
      }
    }));
  }
  return { checkedAt: refreshStartedAt.toISOString(), checked: proposals.length, invalidated, failures };
}