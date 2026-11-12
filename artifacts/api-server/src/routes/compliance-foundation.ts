/**
 * Canonical compliance foundation API.  It brokers references from source
 * systems; it never stores evidence bytes or emits certification claims.
 */
import crypto from "node:crypto";
import { Router } from "express";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import {
  db, projectsTable, REGULATIONS,
  complianceFrameworkVersionsTable, complianceFrameworkSourceObjectsTable, complianceRequirementsTable, complianceAssessmentObjectivesTable,
  nuclearPilotSystemsTable, complianceApplicabilityDecisionsTable, complianceImplementationStatementsTable,
  complianceRequiredEvidenceTypesTable, complianceSubmittedEvidenceReferencesTable,
  complianceVerificationResultsTable, complianceIndependentReviewsTable, compliancePoamItemsTable,
  complianceCrossFrameworkMappingsTable, complianceAuditLineageTable, complianceExportLineageTable,
} from "@workspace/db";
import { requireAdmin, requireAuth } from "../middleware/security.js";
import { CreateAssessmentPilotBody } from "@workspace/api-zod";
import { appendComplianceAuditLineage } from "../services/complianceAuditLineage.js";
import { buildRegulatoryEvidencePreflight } from "../services/regulatoryEvidencePreflight.js";
import { refreshAcceptedProposalStatuses } from "../services/nuclearEvidenceBroker.js";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { CMMC_L2_ASSESSMENT_GUIDE_LOCATOR, CMMC_L2_REV2_CANONICAL_IDENTIFIERS, CMMC_L2_REV2_SOURCES, fetchCmmcL2Source, hasRecentCmmcReverification, parseOfficialCmmcRev2Csv } from "../services/cmmcL2SourceCustody.js";

const router = Router();
const tenant = (projectId: number) => `project:${projectId}`;
const body = (req: any): Record<string, any> => req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
export const canonicalComplianceJson = (value: any): string => value === null || typeof value !== "object" ? JSON.stringify(value) : Array.isArray(value) ? `[${value.map(canonicalComplianceJson).join(",")}]` : `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonicalComplianceJson(value[k])}`).join(",")}}`;
const hash = (value: unknown) => crypto.createHash("sha256").update(canonicalComplianceJson(value)).digest("hex");
export function deriveComplianceStatus(input: {
  decision: string;
  verification?: { outcome: string; validUntil: Date | null };
  review?: { decision: string };
  evidence?: { revokedAt?: Date | null; sourceVerificationStatus?: string } | null;
  activePoam?: boolean;
}): "N-A" | "stale" | "accepted" | "unsupported" | "missing" {
  if (input.decision === "NOT_APPLICABLE") return "N-A";
  if (input.verification?.validUntil && input.verification.validUntil.getTime() < Date.now()) return "stale";
  if (input.verification && !input.evidence) return "missing";
  if (input.evidence?.sourceVerificationStatus === "STALE" || input.evidence?.sourceVerificationStatus === "INCONCLUSIVE") return "stale";
  if (input.evidence?.revokedAt || (input.evidence && input.evidence.sourceVerificationStatus !== "VERIFIED")) return "unsupported";
  if (input.activePoam) return "unsupported";
  if (input.verification?.outcome === "PASS" && input.review?.decision === "ACCEPTED") return "accepted";
  return input.verification?.outcome === "FAIL" ? "unsupported" : "missing";
}
export function isPoamClosureEligible(input: {
  evidence: { id: number; tenantId: string; pilotSystemId: number; revokedAt: Date | null; sourceVerificationStatus: string };
  expectedTenantId: string; expectedPilotSystemId: number;
  verification: { evidenceReferenceId: number | null; outcome: string; validUntil: Date | null } | undefined;
  review: { decision: string } | undefined;
}, now = Date.now()): boolean {
  return input.evidence.tenantId === input.expectedTenantId &&
    input.evidence.pilotSystemId === input.expectedPilotSystemId &&
    !input.evidence.revokedAt && input.evidence.sourceVerificationStatus === "VERIFIED" &&
    input.verification?.evidenceReferenceId === input.evidence.id &&
    input.verification.outcome === "PASS" &&
    (!input.verification.validUntil || input.verification.validUntil.getTime() >= now) &&
    input.review?.decision === "ACCEPTED";
}
export function isIndependentReviewer(actorId: string, verifierActorId: string, implementations: Array<{ ownerActorId: string; statedBy: string }>): boolean {
  return actorId !== verifierActorId &&
    !implementations.some(statement => statement.ownerActorId === actorId || statement.statedBy === actorId);
}
export function assertEvidenceInApplicabilityScope(
  evidence: { tenantId: string; pilotSystemId: number } | null | undefined,
  expectedTenantId: string,
  expectedPilotSystemId: number,
) {
  if (!evidence || evidence.tenantId !== expectedTenantId || evidence.pilotSystemId !== expectedPilotSystemId) {
    throw new Error("evidence_reference_outside_applicability_scope");
  }
}
export async function refreshBeforeComplianceRead<T>(
  refresh: () => Promise<{ checkedAt: string; checked: number; invalidated: number; failures: Array<unknown> }>,
  load: () => Promise<T>,
) {
  const sourceReverification = await refresh();
  const value = await load();
  return { sourceReverification, value };
}
const actor = (req: any) => String(req.verifiedEmail);
const isAdmin = (req: any) => req.verifiedIsAdmin === true;
export const CMMC_L2_REV2_FRAMEWORK_KEY = "CMMC_L2_NIST_800_171_REV2";
export const CMMC_L2_REV2_VERSION = "NIST-SP-800-171-REV2-CMMC-L2";
export const CMMC_L2_REV2_PUBLISHER = "National Institute of Standards and Technology (NIST)";
export const CMMC_L2_REV2_ROOT_URI = CMMC_L2_REV2_SOURCES[0].uri;

/** Catalog authority is a custody predicate, not a UI boolean. */
export function isCmmcL2PostureAuthoritative(version: {
  frameworkKey: string; publisher: string; sourceUri: string; availability: string;
  authoritativeLocalSource: boolean; approvedAt: Date | null; lastReverifiedAt: Date | null;
  version: string; sourceSha256: string | null;
}, sources: Array<{ sourceKey: string; sourceUri: string; sha256: string; objectGeneration: string }>,
requirements: Array<{ controlKey: string; catalogDepth: string }>, now = Date.now()): boolean {
  return cmmcL2PostureAuthorityFailure(version, sources, requirements, now) === null;
}

export function cmmcL2PostureAuthorityFailure(
  version: Parameters<typeof isCmmcL2PostureAuthoritative>[0],
  sources: Parameters<typeof isCmmcL2PostureAuthoritative>[1],
  requirements: Parameters<typeof isCmmcL2PostureAuthoritative>[2],
  now = Date.now(),
): string | null {
  const catalogAndCustodyValid = version.frameworkKey === CMMC_L2_REV2_FRAMEWORK_KEY && version.version === CMMC_L2_REV2_VERSION &&
    version.publisher === CMMC_L2_REV2_PUBLISHER && version.sourceUri === CMMC_L2_REV2_ROOT_URI && version.availability === "AVAILABLE" &&
    version.authoritativeLocalSource && !!version.approvedAt &&
    sources.length === CMMC_L2_REV2_SOURCES.length &&
    requirements.length === CMMC_L2_REV2_CANONICAL_IDENTIFIERS.size && new Set(requirements.map(requirement => requirement.controlKey)).size === CMMC_L2_REV2_CANONICAL_IDENTIFIERS.size &&
    requirements.every(requirement => requirement.catalogDepth === "AVAILABLE" && CMMC_L2_REV2_CANONICAL_IDENTIFIERS.has(requirement.controlKey)) &&
    version.sourceSha256 === sources.find(source => source.sourceKey === "nist-sp-800-171r2")?.sha256 &&
    CMMC_L2_REV2_SOURCES.every(source => sources.some(stored =>
      stored.sourceKey === source.key && stored.sourceUri === source.uri &&
      /^[a-f0-9]{64}$/.test(stored.sha256) && /^[0-9]+$/.test(stored.objectGeneration)));
  if (!catalogAndCustodyValid) return "The exact approved 110 AVAILABLE requirements baseline and both immutable official NIST source records must match the canonical source-custody identity.";
  if (!hasRecentCmmcReverification(version.lastReverifiedAt, now))
    return `Official source verification is expired or unavailable (last verified: ${version.lastReverifiedAt && Number.isFinite(version.lastReverifiedAt.getTime()) ? version.lastReverifiedAt.toISOString() : "never or invalid"}). The 110-control catalog and source records are present, but the retained source bytes must be re-verified within the 30-day freshness window before scoring.`;
  return null;
}

async function assertProject(req: any, projectId: number) {
  if (!Number.isSafeInteger(projectId) || projectId < 1) throw Object.assign(new Error("invalid_project_id"), { status: 400 });
  const [project] = await db.select({ ownerEmail: projectsTable.ownerEmail }).from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  if (!project || (!isAdmin(req) && project.ownerEmail !== actor(req))) throw Object.assign(new Error("project_access_denied"), { status: 403 });
}
async function audit(projectId: number, req: any, eventType: string, entityType: string, entityId: string, payload: unknown) {
  await db.transaction(tx => appendComplianceAuditLineage(tx, {
    tenantId: tenant(projectId), eventType, actorId: actor(req), entityType, entityId, payload,
  }));
}
function fail(res: any, error: unknown) { const e = error as { status?: number; message?: string }; res.status(e.status ?? 400).json({ error: e.message ?? "compliance_operation_failed" }); }

export async function loadPilotComplianceRows(pilotId: number) {
  const decisions = await db.select().from(complianceApplicabilityDecisionsTable)
    .where(eq(complianceApplicabilityDecisionsTable.pilotSystemId, pilotId));
  return Promise.all(decisions.map(async d => {
    const requirement = (await db.select().from(complianceRequirementsTable)
      .where(eq(complianceRequirementsTable.id, d.requirementId)).limit(1))[0];
    const verification = (await db.select().from(complianceVerificationResultsTable)
      .where(eq(complianceVerificationResultsTable.applicabilityDecisionId, d.id))
      .orderBy(desc(complianceVerificationResultsTable.id)).limit(1))[0];
    const review = verification ? (await db.select().from(complianceIndependentReviewsTable)
      .where(eq(complianceIndependentReviewsTable.verificationResultId, verification.id))
      .orderBy(desc(complianceIndependentReviewsTable.id)).limit(1))[0] : undefined;
    const evidence = verification?.evidenceReferenceId ? (await db.select().from(complianceSubmittedEvidenceReferencesTable).where(and(
      eq(complianceSubmittedEvidenceReferencesTable.id, verification.evidenceReferenceId),
      eq(complianceSubmittedEvidenceReferencesTable.tenantId, d.tenantId),
      eq(complianceSubmittedEvidenceReferencesTable.pilotSystemId, pilotId),
    )).limit(1))[0] : null;
    const poam = (await db.select().from(compliancePoamItemsTable)
      .where(eq(compliancePoamItemsTable.applicabilityDecisionId, d.id))
      .orderBy(sql`CASE WHEN ${compliancePoamItemsTable.status} IN ('OPEN', 'IN_PROGRESS') THEN 0 ELSE 1 END`,
        desc(compliancePoamItemsTable.id)).limit(1))[0] ?? null;
    const implementations = await db.select().from(complianceImplementationStatementsTable).where(and(
      eq(complianceImplementationStatementsTable.applicabilityDecisionId, d.id),
      isNull(complianceImplementationStatementsTable.supersededAt),
    )).orderBy(asc(complianceImplementationStatementsTable.id));
    const status = deriveComplianceStatus({
      decision: d.decision, verification, review, evidence,
      activePoam: !!poam && (poam.status === "OPEN" || poam.status === "IN_PROGRESS"),
    });
    return { requirement, applicability: d, status, rationale: d.rationale, poam, verification, review, evidence, implementations };
  }));
}

router.use(requireAuth);

router.get("/compliance-foundation/frameworks", async (_req, res) => {
  const frameworks = await db.select().from(complianceFrameworkVersionsTable).orderBy(asc(complianceFrameworkVersionsTable.frameworkKey));
  res.json({ frameworks, claims: { certification: false, catalogDepthIsCompliance: false } });
});

/** Returns metadata only; publisher bytes never have a public/download route. */
router.get("/compliance-foundation/cmmc-l2/source-custody", async (_req, res) => {
  try {
    const versions = await db.select().from(complianceFrameworkVersionsTable)
      .where(and(eq(complianceFrameworkVersionsTable.frameworkKey, CMMC_L2_REV2_FRAMEWORK_KEY), eq(complianceFrameworkVersionsTable.version, CMMC_L2_REV2_VERSION)))
      .orderBy(desc(complianceFrameworkVersionsTable.id));
    const current = versions.find(v => !v.retiredAt) ?? null;
    const sources = current ? await db.select({
      sourceKey: complianceFrameworkSourceObjectsTable.sourceKey, sourceUri: complianceFrameworkSourceObjectsTable.sourceUri,
      sha256: complianceFrameworkSourceObjectsTable.sha256, byteSize: complianceFrameworkSourceObjectsTable.byteSize,
      contentType: complianceFrameworkSourceObjectsTable.contentType, objectGeneration: complianceFrameworkSourceObjectsTable.objectGeneration,
      importedAt: complianceFrameworkSourceObjectsTable.importedAt, lastReverifiedAt: complianceFrameworkSourceObjectsTable.lastReverifiedAt,
    }).from(complianceFrameworkSourceObjectsTable).where(eq(complianceFrameworkSourceObjectsTable.frameworkVersionId, current.id)) : [];
    const requirements = current ? await db.select({ controlKey: complianceRequirementsTable.controlKey, catalogDepth: complianceRequirementsTable.catalogDepth })
      .from(complianceRequirementsTable).where(eq(complianceRequirementsTable.frameworkVersionId, current.id)) : [];
    res.json({ framework: current, sources, postureAuthoritative: !!current && isCmmcL2PostureAuthoritative(current, sources, requirements), assessmentGuide: CMMC_L2_ASSESSMENT_GUIDE_LOCATOR, assessmentGuideRetained: false, evidence: false, sourceCustody: true });
  } catch (error) { fail(res, error); }
});

/* Fixed-source import: deliberately accepts no URL, no supplied bytes, and no
 * client hash.  The admin who invokes this endpoint is the approval actor. */
router.post("/compliance-foundation/cmmc-l2/import", requireAdmin, async (req, res) => {
  try {
    const fetched = await Promise.all(CMMC_L2_REV2_SOURCES.map(source => fetchCmmcL2Source(source)));
    const csv = fetched.find(source => source.key === "nist-sp-800-171r2-security-reqs");
    if (!csv) throw new Error("cmmc_csv_source_missing");
    const requirements = parseOfficialCmmcRev2Csv(csv.bytes);
    const storage = new ObjectStorageService();
    const stored = await Promise.all(fetched.map(async source => ({
      source,
      retained: await storage.storeComplianceSourceObject(source.key, source.sha256, source.bytes, source.contentType),
    })));
    const result = await db.transaction(async tx => {
      const existing = await tx.select().from(complianceFrameworkVersionsTable).where(and(
        eq(complianceFrameworkVersionsTable.frameworkKey, CMMC_L2_REV2_FRAMEWORK_KEY),
        eq(complianceFrameworkVersionsTable.version, CMMC_L2_REV2_VERSION),
      )).limit(1);
      if (existing[0]) return { version: existing[0], idempotent: true };

      // If an earlier CMMC Rev2 catalog exists, its keys must reconcile exactly;
      // registry material from other frameworks is not silently repurposed.
      const prior = await tx.select({ id: complianceFrameworkVersionsTable.id }).from(complianceFrameworkVersionsTable)
        .where(and(eq(complianceFrameworkVersionsTable.frameworkKey, CMMC_L2_REV2_FRAMEWORK_KEY), isNull(complianceFrameworkVersionsTable.retiredAt)));
      if (prior.length) {
        const keys = await tx.select({ controlKey: complianceRequirementsTable.controlKey }).from(complianceRequirementsTable)
          .where(inArray(complianceRequirementsTable.frameworkVersionId, prior.map(p => p.id)));
        if (keys.length && (keys.length !== 110 || keys.some(k => !requirements.some(r => r.controlKey === k.controlKey)))) {
          throw new Error("cmmc_existing_catalog_keys_do_not_reconcile");
        }
      }
      const now = new Date();
      const [version] = await tx.insert(complianceFrameworkVersionsTable).values({
        frameworkKey: CMMC_L2_REV2_FRAMEWORK_KEY, frameworkName: "CMMC Level 2 (NIST SP 800-171 Rev. 2)",
        version: CMMC_L2_REV2_VERSION, publisher: CMMC_L2_REV2_PUBLISHER, sourceUri: CMMC_L2_REV2_ROOT_URI,
        sourceReference: `NIST SP 800-171 Rev. 2; assessment-method locator only: ${CMMC_L2_ASSESSMENT_GUIDE_LOCATOR.uri}`,
        sourceSha256: fetched.find(x => x.key === "nist-sp-800-171r2")!.sha256,
        importedBy: actor(req), reverifiedBy: actor(req), approvedBy: actor(req),
        lastReverifiedAt: now, approvedAt: now, availability: "AVAILABLE", authoritativeLocalSource: true,
      }).returning();
      await tx.insert(complianceFrameworkSourceObjectsTable).values(stored.map(({ source, retained }) => ({
        frameworkVersionId: version.id, sourceKey: source.key, sourceUri: source.uri,
        objectPath: retained.objectPath, objectGeneration: retained.objectGeneration, byteSize: source.bytes.length,
        contentType: source.contentType, sha256: source.sha256, importedBy: actor(req),
        reverifiedBy: actor(req), lastReverifiedAt: now,
      })));
      await tx.insert(complianceRequirementsTable).values(requirements.map(requirement => ({
        frameworkVersionId: version.id, ...requirement, catalogDepth: "AVAILABLE" as const,
      })));
      await tx.update(complianceFrameworkVersionsTable).set({ retiredAt: now })
        .where(and(eq(complianceFrameworkVersionsTable.frameworkKey, CMMC_L2_REV2_FRAMEWORK_KEY), ne(complianceFrameworkVersionsTable.id, version.id), isNull(complianceFrameworkVersionsTable.retiredAt)));
      return { version, idempotent: false };
    });
    res.status(result.idempotent ? 200 : 201).json({ framework: result.version, idempotent: result.idempotent, approved: true,
      assessmentGuide: CMMC_L2_ASSESSMENT_GUIDE_LOCATOR, assessmentGuideRetained: false,
      assessmentGuideReason: "publisher_unavailable: assessment-method locator only; it is not a catalog source or evidence", evidence: false });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/cmmc-l2/reverify", requireAdmin, async (req, res) => {
  try {
    const [version] = await db.select().from(complianceFrameworkVersionsTable).where(and(
      eq(complianceFrameworkVersionsTable.frameworkKey, CMMC_L2_REV2_FRAMEWORK_KEY), eq(complianceFrameworkVersionsTable.version, CMMC_L2_REV2_VERSION), isNull(complianceFrameworkVersionsTable.retiredAt),
    )).limit(1);
    if (!version) throw new Error("cmmc_l2_catalog_not_imported");
    const sources = await db.select().from(complianceFrameworkSourceObjectsTable)
      .where(eq(complianceFrameworkSourceObjectsTable.frameworkVersionId, version.id));
    if (sources.length !== CMMC_L2_REV2_SOURCES.length) throw new Error("cmmc_source_custody_incomplete");
    const storage = new ObjectStorageService();
    const retained = await Promise.all(sources.map(async source => {
      const expected = CMMC_L2_REV2_SOURCES.find(s => s.key === source.sourceKey);
      if (!expected || source.sourceUri !== expected.uri) throw new Error("cmmc_source_allowlist_mismatch");
      const bytes = await storage.readComplianceSourceObject(source.objectPath, source.objectGeneration);
      if (bytes.length !== source.byteSize || crypto.createHash("sha256").update(bytes).digest("hex") !== source.sha256) throw new Error("cmmc_source_reverification_hash_mismatch");
      return { source, bytes };
    }));
    parseOfficialCmmcRev2Csv(retained.find(x => x.source.sourceKey === "nist-sp-800-171r2-security-reqs")!.bytes);
    const now = new Date();
    await db.transaction(async tx => {
      await tx.update(complianceFrameworkSourceObjectsTable).set({ reverifiedBy: actor(req), lastReverifiedAt: now })
        .where(eq(complianceFrameworkSourceObjectsTable.frameworkVersionId, version.id));
      await tx.update(complianceFrameworkVersionsTable).set({ reverifiedBy: actor(req), lastReverifiedAt: now })
        .where(eq(complianceFrameworkVersionsTable.id, version.id));
    });
    res.json({ frameworkVersionId: version.id, reverifiedAt: now.toISOString(), requirementsReconciled: 110, evidence: false });
  } catch (error) { fail(res, error); }
});

/** Seed only project-owned registry material.  Unavailable Wave 3 entries are
 * explicit catalog boundaries and cannot be used for implementation claims. */
router.post("/compliance-foundation/catalog/import-existing", async (req, res) => {
  try {
    if (!isAdmin(req)) throw Object.assign(new Error("admin_required"), { status: 403 });
    const source = Object.values(REGULATIONS);
    for (const regulation of source) {
      const key = regulation.framework;
      // The project registry contains curated summaries and source locators,
      // not a locally retained authoritative publication/version artifact.
      // Therefore it is always PARTIAL regardless of whether its URL points to
      // a publisher. AVAILABLE requires a separately imported versioned source
      // artifact and its verified content hash.
      const versionLabel = "source-version-not-declared";
      const sourceSha256 = hash({
        registryId: regulation.id, frameworkLabel: regulation.frameworkLabel,
        section: regulation.section, title: regulation.title, summary: regulation.summary, url: regulation.url,
      });
      const [version] = await db.insert(complianceFrameworkVersionsTable).values({
        frameworkKey: key, frameworkName: regulation.frameworkLabel, version: versionLabel,
        publisher: key === "10_CFR" ? "U.S. Nuclear Regulatory Commission"
          : key === "29_CFR" ? "U.S. Occupational Safety and Health Administration"
            : key === "49_CFR" ? "U.S. Department of Transportation"
              : key.startsWith("DOE_") ? "U.S. Department of Energy"
                : key === "ASME_NQA_1" ? "ASME" : key === "ANSI_EIA" ? "SAE International" : "publisher identified by source URI",
        sourceUri: regulation.url, sourceReference: `${regulation.id}:${regulation.section}`,
        sourceSha256, availability: "PARTIAL", authoritativeLocalSource: false,
      }).onConflictDoNothing().returning({ id: complianceFrameworkVersionsTable.id });
      const framework = version ?? (await db.select({ id: complianceFrameworkVersionsTable.id }).from(complianceFrameworkVersionsTable)
        .where(and(eq(complianceFrameworkVersionsTable.frameworkKey, key), eq(complianceFrameworkVersionsTable.version, versionLabel))).limit(1))[0];
      if (framework) await db.insert(complianceRequirementsTable).values({
        frameworkVersionId: framework.id, controlKey: regulation.id, title: regulation.title,
        requirementText: regulation.summary, sourceLocator: regulation.section, sourceExcerpt: regulation.summary,
        catalogDepth: "PARTIAL",
      }).onConflictDoNothing();
    }
    // Registry-only Wave 3 entries: no source text, no requirements, no claim.
    for (const key of ["NRC_RG", "NEI", "EXPANDED_NUREG", "NERC_CIP", "EPA", "UK_ONR", "IEC_62443", "ISO_27001_27002"]) {
      await db.insert(complianceFrameworkVersionsTable).values({
        frameworkKey: key, frameworkName: key.replaceAll("_", " "), version: "registry-only",
        publisher: "unimported", sourceUri: "urn:catalog:absent", sourceReference: "no-authoritative-local-source",
        availability: "ABSENT", authoritativeLocalSource: false,
      }).onConflictDoNothing();
    }
    res.status(201).json({ importedFrom: "lib/db/src/regulations.ts", certification: false });
  } catch (error) { fail(res, error); }
});

router.get("/compliance-foundation/frameworks/:frameworkKey/requirements", async (req, res) => {
  const versions = await db.select().from(complianceFrameworkVersionsTable).where(eq(complianceFrameworkVersionsTable.frameworkKey, req.params.frameworkKey));
  const ids = versions.map(v => v.id);
  const requirements = ids.length ? await db.select().from(complianceRequirementsTable).where(inArray(complianceRequirementsTable.frameworkVersionId, ids)) : [];
  const objectives = requirements.length ? await db.select().from(complianceAssessmentObjectivesTable).where(inArray(complianceAssessmentObjectivesTable.requirementId, requirements.map(r => r.id))) : [];
  res.json({ versions, requirements, objectives, certification: false });
});

router.post("/compliance-foundation/pilots", async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const parsed = CreateAssessmentPilotBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.systemName.trim() || !parsed.data.systemBoundary.trim()) {
      res.status(400).json({ error: "Enter an authorized project, a system name (up to 200 characters), and an explicit boundary (up to 4000 characters)." }); return;
    }
    const b = parsed.data;
    await assertProject(req, b.projectId);
    const result = await db.transaction(async tx => {
      const [project] = await tx.select().from(projectsTable).where(eq(projectsTable.id, b.projectId)).for("update");
      if (!project || (!isAdmin(req) && project.ownerEmail !== actor(req))) {
        throw Object.assign(new Error("project_access_denied"), { status: 403 });
      }
      const [existing] = await tx.select().from(nuclearPilotSystemsTable).where(and(
        eq(nuclearPilotSystemsTable.projectId, b.projectId),
        eq(nuclearPilotSystemsTable.tenantId, tenant(b.projectId)),
      ));
      if (existing) {
        if (existing.active && existing.systemName === b.systemName.trim() && existing.systemBoundary === b.systemBoundary.trim()) {
          return { pilot: existing, created: false };
        }
        throw Object.assign(new Error("This project already has an assessment pilot. Refresh and select the existing system; its boundary has not been overwritten."), {
          status: 409, pilot: existing,
        });
      }
      const [pilot] = await tx.insert(nuclearPilotSystemsTable).values({
        tenantId: tenant(b.projectId), projectId: b.projectId, systemName: b.systemName.trim(),
        systemBoundary: b.systemBoundary.trim(), createdBy: actor(req),
      }).returning();
      await appendComplianceAuditLineage(tx, {
        tenantId: pilot.tenantId, eventType: "pilot.created", actorId: actor(req),
        entityType: "pilot", entityId: String(pilot.id), payload: pilot,
      });
      return { pilot, created: true };
    });
    res.status(result.created ? 201 : 200).json({ pilot: result.pilot, certification: false });
  } catch (error) {
    if ((error as { status?: number }).status === 409) {
      res.status(409).json({ error: (error as Error).message, pilot: (error as { pilot?: unknown }).pilot }); return;
    }
    const status = (error as { status?: number }).status;
    if (status === 403 || status === 400) fail(res, error);
    else res.status(503).json({ error: "Pilot creation could not be confirmed. Refresh before retrying; existing scope will not be overwritten." });
  }
});
router.get("/compliance-foundation/pilots/:projectId", async (req, res) => {
  try { const projectId = Number(req.params.projectId); await assertProject(req, projectId); res.json({ pilots: await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.projectId, projectId)) }); } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/pilots/:pilotId/applicability", async (req, res) => {
  try {
    const b = body(req); const [pilot] = await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, Number(req.params.pilotId))).limit(1);
    if (!pilot) throw new Error("pilot_not_found"); await assertProject(req, pilot.projectId);
    if (!["APPLICABLE", "NOT_APPLICABLE", "PENDING"].includes(b.decision) || typeof b.rationale !== "string" || !b.rationale.trim()) throw new Error("decision_and_rationale_required");
    const [requirement] = await db.select({ id: complianceRequirementsTable.id, frameworkVersionId: complianceRequirementsTable.frameworkVersionId }).from(complianceRequirementsTable).where(eq(complianceRequirementsTable.id, Number(b.requirementId))).limit(1);
    if (!requirement) throw new Error("requirement_not_found");
    const [version] = await db.select({ availability: complianceFrameworkVersionsTable.availability }).from(complianceFrameworkVersionsTable).where(eq(complianceFrameworkVersionsTable.id, requirement.frameworkVersionId)).limit(1);
    if (version?.availability === "ABSENT" && b.decision === "APPLICABLE") throw new Error("absent_catalog_cannot_support_claim");
    const [decision] = await db.insert(complianceApplicabilityDecisionsTable).values({ tenantId: pilot.tenantId, pilotSystemId: pilot.id, requirementId: requirement.id, decision: b.decision, rationale: b.rationale.trim(), decidedBy: actor(req) }).returning();
    await audit(pilot.projectId, req, "applicability.decided", "applicability", String(decision.id), decision); res.status(201).json({ decision });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/applicability/:id/implementation", async (req, res) => {
  try {
    const b = body(req); const [d] = await db.select().from(complianceApplicabilityDecisionsTable).where(eq(complianceApplicabilityDecisionsTable.id, Number(req.params.id))).limit(1);
    if (!d) throw new Error("applicability_not_found"); const [pilot] = await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, d.pilotSystemId)).limit(1); if (!pilot) throw new Error("pilot_not_found"); await assertProject(req, pilot.projectId);
    if (typeof b.statement !== "string" || !b.statement.trim() || typeof b.ownerActorId !== "string" || !b.ownerActorId.trim()) throw new Error("statement_and_owner_required");
    const [statement] = await db.insert(complianceImplementationStatementsTable).values({ tenantId: d.tenantId, applicabilityDecisionId: d.id, statement: b.statement.trim(), ownerActorId: b.ownerActorId.trim(), statedBy: actor(req) }).returning();
    res.status(201).json({ statement });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/requirements/:id/evidence-types", async (req, res) => {
  try {
    const b = body(req); if (!isAdmin(req)) throw Object.assign(new Error("admin_required"), { status: 403 });
    if (typeof b.evidenceType !== "string" || !b.evidenceType.trim() || typeof b.description !== "string" || !b.description.trim()) throw new Error("evidence_type_and_description_required");
    const [row] = await db.insert(complianceRequiredEvidenceTypesTable).values({ requirementId: Number(req.params.id), evidenceType: b.evidenceType.trim(), description: b.description.trim(), cadenceDays: Number.isInteger(b.cadenceDays) ? b.cadenceDays : null, requiredForAcceptance: b.requiredForAcceptance !== false }).returning();
    res.status(201).json({ evidenceType: row });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/applicability/:id/verify", async (req, res) => {
  try {
    const b = body(req); const [d] = await db.select().from(complianceApplicabilityDecisionsTable).where(eq(complianceApplicabilityDecisionsTable.id, Number(req.params.id))).limit(1);
    if (!d) throw new Error("applicability_not_found"); const [pilot] = await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, d.pilotSystemId)).limit(1); if (!pilot) throw new Error("pilot_not_found"); await assertProject(req, pilot.projectId);
    if (!["PASS", "FAIL", "INCONCLUSIVE"].includes(b.outcome) || typeof b.findings !== "string" || !b.findings.trim()) throw new Error("outcome_and_findings_required");
    const evidenceId = b.evidenceReferenceId == null ? null : Number(b.evidenceReferenceId);
    if (evidenceId) {
      const [evidence] = await db.select().from(complianceSubmittedEvidenceReferencesTable).where(and(
        eq(complianceSubmittedEvidenceReferencesTable.id, evidenceId),
        eq(complianceSubmittedEvidenceReferencesTable.tenantId, d.tenantId),
        eq(complianceSubmittedEvidenceReferencesTable.pilotSystemId, pilot.id),
      )).limit(1);
      assertEvidenceInApplicabilityScope(evidence, d.tenantId, pilot.id);
    }
    const [row] = await db.insert(complianceVerificationResultsTable).values({ tenantId: d.tenantId, applicabilityDecisionId: d.id, evidenceReferenceId: evidenceId, outcome: b.outcome, verifierActorId: actor(req), verificationMethod: String(b.verificationMethod ?? "manual"), findings: b.findings.trim(), validUntil: b.validUntil ? new Date(b.validUntil) : null }).returning();
    res.status(201).json({ verification: row, accepted: false });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/verifications/:id/review", async (req, res) => {
  try {
    const b = body(req); const [v] = await db.select().from(complianceVerificationResultsTable).where(eq(complianceVerificationResultsTable.id, Number(req.params.id))).limit(1);
    if (!v) throw new Error("verification_not_found"); const [d] = await db.select().from(complianceApplicabilityDecisionsTable).where(eq(complianceApplicabilityDecisionsTable.id, v.applicabilityDecisionId)).limit(1); const [pilot] = d ? await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, d.pilotSystemId)).limit(1) : []; if (!d || !pilot) throw new Error("scope_not_found"); await assertProject(req, pilot.projectId);
    if (actor(req) === v.verifierActorId) throw new Error("independent_reviewer_required");
    const implementations = await db.select().from(complianceImplementationStatementsTable).where(and(
      eq(complianceImplementationStatementsTable.applicabilityDecisionId, d.id),
      isNull(complianceImplementationStatementsTable.supersededAt),
    ));
    if (!isIndependentReviewer(actor(req), v.verifierActorId, implementations)) throw new Error("implementer_cannot_independently_review");
    if (!["ACCEPTED", "REJECTED"].includes(b.decision) || typeof b.rationale !== "string" || !b.rationale.trim()) throw new Error("review_decision_and_rationale_required");
    if (b.decision === "ACCEPTED" && (v.outcome !== "PASS" || (v.validUntil && v.validUntil.getTime() < Date.now()))) throw new Error("only_fresh_passing_verification_may_be_accepted");
    if (b.decision === "ACCEPTED" && !v.evidenceReferenceId) throw new Error("evidence_reference_required_for_acceptance");
    let scopedEvidence: typeof complianceSubmittedEvidenceReferencesTable.$inferSelect | undefined;
    if (v.evidenceReferenceId) {
      const [evidence] = await db.select().from(complianceSubmittedEvidenceReferencesTable).where(and(
        eq(complianceSubmittedEvidenceReferencesTable.id, v.evidenceReferenceId),
        eq(complianceSubmittedEvidenceReferencesTable.tenantId, d.tenantId),
        eq(complianceSubmittedEvidenceReferencesTable.pilotSystemId, pilot.id),
      )).limit(1);
      assertEvidenceInApplicabilityScope(evidence, d.tenantId, pilot.id);
      scopedEvidence = evidence;
    }
    if (b.decision === "ACCEPTED" && (!scopedEvidence || scopedEvidence.revokedAt || scopedEvidence.sourceVerificationStatus !== "VERIFIED")) throw new Error("revoked_or_unverified_evidence_cannot_be_accepted");
    const [row] = await db.insert(complianceIndependentReviewsTable).values({ tenantId: d.tenantId, verificationResultId: v.id, reviewerActorId: actor(req), verifierActorId: v.verifierActorId, decision: b.decision, rationale: b.rationale.trim() }).returning();
    await audit(pilot.projectId, req, "verification.reviewed", "verification", String(v.id), row); res.status(201).json({ review: row });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/applicability/:id/poam", async (req, res) => {
  try {
    const b = body(req); const [d] = await db.select().from(complianceApplicabilityDecisionsTable).where(eq(complianceApplicabilityDecisionsTable.id, Number(req.params.id))).limit(1); const [pilot] = d ? await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, d.pilotSystemId)).limit(1) : []; if (!d || !pilot) throw new Error("scope_not_found"); await assertProject(req, pilot.projectId);
    if (typeof b.ownerActorId !== "string" || typeof b.dueDate !== "string" || typeof b.description !== "string" || !b.description.trim()) throw new Error("poam_owner_due_date_description_required");
    const [row] = await db.insert(compliancePoamItemsTable).values({ tenantId: d.tenantId, applicabilityDecisionId: d.id, ownerActorId: b.ownerActorId, dueDate: b.dueDate, description: b.description }).returning(); res.status(201).json({ poam: row });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/poam/:id/close", async (req, res) => {
  try {
    const b = body(req); const [item] = await db.select().from(compliancePoamItemsTable).where(eq(compliancePoamItemsTable.id, Number(req.params.id))).limit(1); if (!item) throw new Error("poam_not_found"); const [d] = await db.select().from(complianceApplicabilityDecisionsTable).where(eq(complianceApplicabilityDecisionsTable.id, item.applicabilityDecisionId)).limit(1); const [pilot] = d ? await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, d.pilotSystemId)).limit(1) : []; if (!d || !pilot) throw new Error("scope_not_found"); await assertProject(req, pilot.projectId);
    const evidenceId = Number(b.closureEvidenceReferenceId);
    const [evidence] = await db.select().from(complianceSubmittedEvidenceReferencesTable).where(and(
      eq(complianceSubmittedEvidenceReferencesTable.id, evidenceId),
      eq(complianceSubmittedEvidenceReferencesTable.tenantId, d.tenantId),
      eq(complianceSubmittedEvidenceReferencesTable.pilotSystemId, pilot.id),
    )).limit(1);
    if (!evidence || evidence.revokedAt || evidence.sourceVerificationStatus !== "VERIFIED") throw new Error("fresh_verified_closure_evidence_required");
    const [latestVerification] = await db.select().from(complianceVerificationResultsTable)
      .where(eq(complianceVerificationResultsTable.applicabilityDecisionId, d.id))
      .orderBy(desc(complianceVerificationResultsTable.id)).limit(1);
    if (!latestVerification || latestVerification.evidenceReferenceId !== evidence.id || latestVerification.outcome !== "PASS" ||
      (latestVerification.validUntil && latestVerification.validUntil.getTime() < Date.now())) {
      throw new Error("closure_evidence_requires_current_fresh_pass");
    }
    const [currentReview] = await db.select().from(complianceIndependentReviewsTable)
      .where(eq(complianceIndependentReviewsTable.verificationResultId, latestVerification.id))
      .orderBy(desc(complianceIndependentReviewsTable.id)).limit(1);
    if (!isPoamClosureEligible({
      evidence, expectedTenantId: d.tenantId, expectedPilotSystemId: pilot.id,
      verification: latestVerification, review: currentReview,
    })) throw new Error("current_independent_acceptance_review_required_for_closure");
    const [row] = await db.update(compliancePoamItemsTable).set({ status: "CLOSED", closureEvidenceReferenceId: evidence.id, closedBy: actor(req), closedAt: new Date() }).where(eq(compliancePoamItemsTable.id, item.id)).returning(); res.json({ poam: row });
  } catch (error) { fail(res, error); }
});

router.post("/compliance-foundation/mappings", async (req, res) => {
  try {
    if (!isAdmin(req)) throw Object.assign(new Error("admin_required"), { status: 403 }); const b = body(req);
    if (!Number.isInteger(b.sourceRequirementId) || !Number.isInteger(b.targetRequirementId) || typeof b.rationale !== "string" || typeof b.sourceUri !== "string") throw new Error("mapping_fields_required");
    const [mapping] = await db.insert(complianceCrossFrameworkMappingsTable).values({ sourceRequirementId: b.sourceRequirementId, targetRequirementId: b.targetRequirementId, mappingType: String(b.mappingType ?? "advisory"), rationale: b.rationale, sourceUri: b.sourceUri }).returning();
    res.status(201).json({ mapping, advisoryOnly: true, evidence: false });
  } catch (error) { fail(res, error); }
});

router.get("/compliance-foundation/pilots/:pilotId/evidence", async (req, res) => {
  try {
    const [pilot] = await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, Number(req.params.pilotId))).limit(1); if (!pilot) throw new Error("pilot_not_found"); await assertProject(req, pilot.projectId);
    const evidence = await db.select().from(complianceSubmittedEvidenceReferencesTable).where(and(
      eq(complianceSubmittedEvidenceReferencesTable.tenantId, pilot.tenantId),
      eq(complianceSubmittedEvidenceReferencesTable.pilotSystemId, pilot.id)
    )).orderBy(desc(complianceSubmittedEvidenceReferencesTable.id));
    res.json({ evidence });
  } catch (error) { fail(res, error); }
});

router.get("/compliance-foundation/pilots/:pilotId/status", async (req, res) => {
  try {
    const raw = req.query.frameworkVersionIds;
    if (raw !== undefined && (typeof raw !== "string" || !/^[1-9][0-9]*(,[1-9][0-9]*){0,7}$/.test(raw))) {
      throw new Error("select_up_to_eight_canonical_framework_versions");
    }
    const selectedFrameworkIds = typeof raw === "string" ? raw.split(",").map(Number) : [];
    if (selectedFrameworkIds.some(id => !Number.isSafeInteger(id)) || new Set(selectedFrameworkIds).size !== selectedFrameworkIds.length) {
      throw new Error("invalid_framework_version_selection");
    }
    const [pilot] = await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, Number(req.params.pilotId))).limit(1); if (!pilot) throw new Error("pilot_not_found"); await assertProject(req, pilot.projectId);
    const refreshed = await refreshBeforeComplianceRead(
      () => refreshAcceptedProposalStatuses({ projectId: pilot.projectId, pilotSystemId: pilot.id, actor: actor(req) }),
      () => loadPilotComplianceRows(pilot.id),
    );
    const versions = selectedFrameworkIds.length ? await db.select().from(complianceFrameworkVersionsTable)
      .where(inArray(complianceFrameworkVersionsTable.id, selectedFrameworkIds)) : [];
    const catalogRequirements = selectedFrameworkIds.length ? await db.select().from(complianceRequirementsTable)
      .where(inArray(complianceRequirementsTable.frameworkVersionId, selectedFrameworkIds)).orderBy(asc(complianceRequirementsTable.id)).limit(5001) : [];
    const sourceObjects = selectedFrameworkIds.length ? await db.select().from(complianceFrameworkSourceObjectsTable)
      .where(inArray(complianceFrameworkSourceObjectsTable.frameworkVersionId, selectedFrameworkIds)) : [];
    const preDecision = buildRegulatoryEvidencePreflight({
      projectId: pilot.projectId, pilotId: pilot.id, active: pilot.active, selectedFrameworkIds,
      catalogs: versions.map(v => ({ ...v, authorityRecordEligible: !v.retiredAt && (
        v.frameworkKey === CMMC_L2_REV2_FRAMEWORK_KEY ? isCmmcL2PostureAuthoritative(v,
          sourceObjects.filter(source => source.frameworkVersionId === v.id),
          catalogRequirements.filter(requirement => requirement.frameworkVersionId === v.id)) :
          v.availability === "AVAILABLE" && v.authoritativeLocalSource && !!v.approvedAt && !!v.approvedBy &&
          !!v.lastReverifiedAt && +v.lastReverifiedAt <= Date.now() && Date.now() - +v.lastReverifiedAt < 24 * 60 * 60_000
      ) })),
      requirements: catalogRequirements.slice(0, 5000), catalogTruncated: catalogRequirements.length > 5000,
      rows: refreshed.value,
    });
    res.json({ pilot: { id: pilot.id, projectId: pilot.projectId, systemName: pilot.systemName }, requirements: refreshed.value,
      sourceReverification: refreshed.sourceReverification, preDecision, score: null, certification: false });
  } catch (error) { fail(res, error); }
});

router.get("/compliance-foundation/pilots/:pilotId/export", async (req, res) => {
  try {
    const [pilot] = await db.select().from(nuclearPilotSystemsTable).where(eq(nuclearPilotSystemsTable.id, Number(req.params.pilotId))).limit(1); if (!pilot) throw new Error("pilot_not_found"); await assertProject(req, pilot.projectId);
    const refreshed = await refreshBeforeComplianceRead(
      () => refreshAcceptedProposalStatuses({ projectId: pilot.projectId, pilotSystemId: pilot.id, actor: actor(req) }),
      () => loadPilotComplianceRows(pilot.id),
    );
    const lineage = await db.select().from(complianceAuditLineageTable).where(eq(complianceAuditLineageTable.tenantId, pilot.tenantId)).orderBy(asc(complianceAuditLineageTable.id));
    const manifest = {
      schema: "compliance-hash-only-manifest/v1", pilotId: pilot.id,
      requirementStatuses: refreshed.value.map(row => ({
        applicabilityId: row.applicability.id, requirementId: row.applicability.requirementId, status: row.status,
        evidenceSha256: row.evidence?.sha256 ?? null, sourceLastCheckedAt: row.evidence?.lastReverifiedAt?.toISOString() ?? null,
        sourceVerificationStatus: row.evidence?.sourceVerificationStatus ?? null,
      })),
      lineage: lineage.map(x => ({ eventSha256: x.eventSha256, previousEventSha256: x.previousEventSha256, payloadSha256: x.payloadSha256 })), certification: false,
    };
    const manifestSha256 = hash(manifest); await db.insert(complianceExportLineageTable).values({ tenantId: pilot.tenantId, pilotSystemId: pilot.id, exportedBy: actor(req), format: "json-hash-only", manifestSha256, lineageHeadSha256: lineage.at(-1)?.eventSha256 ?? hash("genesis") });
    res.json({ manifest, manifestSha256, sourceReverification: refreshed.sourceReverification, verification: "recompute SHA-256 over canonical exported JSON; no evidence bytes included" });
  } catch (error) { fail(res, error); }
});

export default router;