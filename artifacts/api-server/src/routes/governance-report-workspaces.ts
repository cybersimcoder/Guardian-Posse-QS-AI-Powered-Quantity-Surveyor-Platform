import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  pool,
  governanceReportPostureImportsTable,
  governanceReportRevisionsTable,
  governanceReportReviewsTable,
  governanceReportWorkspacesTable,
  cmmcEvidenceArtifactsTable,
  cmmcEvidenceLinksTable,
  projectsTable,
} from "@workspace/db";
import {
  CreateGovernanceReportPostureImportBody,
  CreateGovernanceReportRevisionBody,
  CreateGovernanceReportReviewBody,
  CreateGovernanceReportWorkspaceBody,
  GetGovernanceReportWorkspaceParams,
  UpdateGovernanceReportWorkspaceBody,
  CreateCmmcDocumentationBody,
  CreateRetainedCmmcInventoryBody,
  type CmmcDocumentationInput,
} from "@workspace/api-zod";
import {
  GrokDraftError,
  buildSafeComputerPacket,
  canDraftGovernanceWorkspace,
  governanceDraftProjection,
  requestGrokDraft,
} from "../services/perplexityGrokDraft.js";
import { isVerifiedLocalOperatorRequest } from "../middleware/security.js";
import { localOperatorRuntimeEnabled } from "../lib/localOperatorAccess.js";
import { CMMC_L2_CONTROLS } from "./sc-cmmc-l2.js";
import {
  compileCmmcDocuments, documentationSources, DocumentationError,
  renderCmmcDocument,
} from "../services/cmmcCollaborativeDocuments.js";
import { captureCmmcInventory, renderCmmcInventory } from "../services/cmmcInventorySnapshot.js";

const REPORT_TYPES = new Set(["SSP", "SAP", "SAR", "POA&M", "cATO Package", "Insurance Package"]);
const SUPPORTED_POSTURE_FRAMEWORKS = new Set(["NIST CSF 2.0", "NIST SP 800-53", "ISO 27001:2022", "SOC 2 Type II", "CMMC L2", "FedRAMP", "PCI DSS v4", "HIPAA", "GDPR", "NERC CIP", "IEC 62443", "DISA STIG", "CMMC Level 1", "NIST AI RMF", "NIST SP 800-171 Rev 3", "IEC 62443-3-3"]);

import { buildPrintableComplianceReport, ReportValidationError, type PrintableReportInput } from "@workspace/governance-documents";
import { canApproveAs, governanceApproverEmail } from "../lib/governance-approvers.js";

export const governanceReportWorkspacesRouter = Router();

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}
function sha256(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}
function isRetainedInventory(value: unknown): boolean {
  return !!value && typeof value === "object" &&
    (value as Record<string, unknown>).documentLayout === "cmmc-inventory-v1";
}
function renderHtml(snapshot: Record<string, unknown>): string {
  if (snapshot.documentLayout === "cmmc-inventory-v1") return renderCmmcInventory(snapshot);
  if (snapshot.documentLayout === "governance-printable-v1") {
    if (typeof snapshot.reportType !== "string" || !REPORT_TYPES.has(snapshot.reportType)) {
      throw new ReportValidationError("Select an existing GP report format.");
    }
    const required = ["organization", "system", "boundary", "owner", "preparer", "classification", "reportingPeriod"];
    const missing = required.filter(key => typeof snapshot[key] !== "string" || !(snapshot[key] as string).trim());
    if (missing.length || !Array.isArray(snapshot.frameworks) || !snapshot.frameworks.length || !Array.isArray(snapshot.findings)) {
      throw new ReportValidationError(`Complete the required document fields: ${missing.join(", ") || "frameworks and findings"}.`);
    }
    return buildPrintableComplianceReport(snapshot as unknown as PrintableReportInput);
  }
  if (snapshot.documentLayout === "cmmc-collaboration-v1") return renderCmmcDocument(snapshot);
  // Canonical JSON makes this deliberately self-contained and byte-stable.
  const body = canonicalJson(snapshot)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const title = typeof snapshot.reportType === "string" && REPORT_TYPES.has(snapshot.reportType)
    ? snapshot.reportType : "Governance Report";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>body{font:11pt Arial,sans-serif;color:#172033;margin:0;line-height:1.5}main{max-width:8in;margin:auto;padding:.7in}h1{color:#10243e;border-bottom:2px solid #1769aa;padding-bottom:.2rem}pre{white-space:pre-wrap;word-break:break-word;background:#f1f5f9;border:1px solid #cbd5e1;padding:1rem}</style></head><body><main><h1>${title}</h1><p>Immutable governance report revision.</p><pre>${body}</pre></main></body></html>`;
}
// Deliberately exported only to permit byte-level integrity smoke tests without a database.
export const governanceReportWorkspaceIntegrity = { canonicalJson, renderHtml, sha256 };
function owner(req: Request): string { return (req as any).verifiedEmail as string; }
function isAdmin(req: Request): boolean { return canApproveAs(req) || (req as any).verifiedIsAdmin === true; }
function invalid(res: Response, error: unknown): void {
  res.status(400).json({ error: "validation_error", details: error instanceof Error ? error.message : "Invalid request" });
}
async function workspaceForRead(req: Request, id: string) {
  const filters = [eq(governanceReportWorkspacesTable.id, id)];
  if (!isAdmin(req)) filters.push(eq(governanceReportWorkspacesTable.ownerEmail, owner(req)));
  return (await db.select().from(governanceReportWorkspacesTable).where(and(...filters)).limit(1))[0] ?? null;
}
async function responseWorkspace(workspace: typeof governanceReportWorkspacesTable.$inferSelect) {
  const revision = workspace.latestRevision
    ? (await db.select().from(governanceReportRevisionsTable).where(and(eq(governanceReportRevisionsTable.workspaceId, workspace.id), eq(governanceReportRevisionsTable.revisionNumber, workspace.latestRevision))).limit(1))[0] ?? null
    : null;
  return {
    id: workspace.id, title: workspace.title, reportType: workspace.reportType,
    approvalState: workspace.approvalState, documentInput: workspace.documentInput,
    findings: workspace.findings, evidenceReferences: workspace.evidenceReferences,
    createdAt: workspace.createdAt, updatedAt: workspace.updatedAt, ownerEmail: workspace.ownerEmail,
    latestRevision: revision && { number: revision.revisionNumber, inputSnapshot: revision.inputSnapshot, htmlSha256: revision.htmlSha256, createdBy: revision.createdBy, createdAt: revision.createdAt },
  };
}
async function responseWorkspaceDetail(workspace: typeof governanceReportWorkspacesTable.$inferSelect) {
  const [base, revisions, reviews, postureImports] = await Promise.all([
    responseWorkspace(workspace),
    db.select().from(governanceReportRevisionsTable)
      .where(eq(governanceReportRevisionsTable.workspaceId, workspace.id))
      .orderBy(desc(governanceReportRevisionsTable.revisionNumber)),
    db.select().from(governanceReportReviewsTable)
      .where(eq(governanceReportReviewsTable.workspaceId, workspace.id))
      .orderBy(desc(governanceReportReviewsTable.createdAt)),
    db.select().from(governanceReportPostureImportsTable)
      .where(eq(governanceReportPostureImportsTable.workspaceId, workspace.id))
      .orderBy(desc(governanceReportPostureImportsTable.capturedAt)),
  ]);
  return {
    ...base,
    revisions: revisions.map(revision => ({
      number: revision.revisionNumber,
      inputSnapshot: revision.inputSnapshot,
      htmlSha256: revision.htmlSha256,
      createdBy: revision.createdBy,
      createdAt: revision.createdAt,
    })),
    reviews: reviews.map(review => ({
      status: review.decision,
      rationale: review.rationale,
      actor: review.actor,
      createdAt: review.createdAt,
      ...(review.explicitHumanAttestation ? { explicitHumanAttestation: true } : {}),
      ...(review.approvalDate ? { approvalDate: review.approvalDate } : {}),
    })),
    postureImports: postureImports.map(posture => ({
      framework: posture.framework,
      // sourceRoute is a controlled enum value written by this route.
      source: posture.sourceRoute as "route" | "hub",
      capturedAt: posture.capturedAt,
      // The generated contract requires this. Imports accepted by this API always set it.
      sourceUpdatedAt: posture.sourceUpdatedAt!,
      freshnessState: posture.freshnessState,
      payloadSha256: posture.payloadSha256,
      rawSnapshot: posture.rawSnapshot,
    })),
    currentExportSha256: base.latestRevision?.htmlSha256 ?? null,
  };
}

const spiderClawDraftInput = z.object({
  kind: z.enum(["governance-audit", "cmmc-l2"]),
  organization: z.string().trim().min(1).max(160),
  system: z.string().trim().min(1).max(160),
  boundary: z.string().trim().min(1).max(500),
  classification: z.string().trim().min(1).max(120),
}).strict();

/** Hub intake metadata is not automatically implementation evidence. */
export function buildSpiderClawDraft(
  input: z.infer<typeof spiderClawDraftInput>,
  receipts: { source_id: string; event_id: string; event_hash: string; receipt_id: string; received_at: Date }[],
  capturedAt: string,
) {
  const cmmc = input.kind === "cmmc-l2";
  if (cmmc && (CMMC_L2_CONTROLS.length !== 110 ||
      new Set(CMMC_L2_CONTROLS.map(c => c.id)).size !== 110 ||
      new Set(CMMC_L2_CONTROLS.map(c => c.domain)).size !== 14))
    throw new Error("CMMC Level 2 baseline is incomplete");
  const source = receipts.map(row => ({
    sourceId: row.source_id, eventId: row.event_id, eventHash: row.event_hash.trim(),
    hubReceiptId: row.receipt_id, hubReceivedAt: row.received_at.toISOString(),
    evidenceStatus: "Hub intake metadata only; no control implementation verified",
  }));
  const limitation = "DRAFT ONLY. Hub-received SpiderClaw metadata is not an independently verified control result, a PCM action receipt, an assessment, or a certification. Human review and evidence linkage required.";
  const gaps = cmmc ? CMMC_L2_CONTROLS.map(c => ({
    id: c.id, family: c.domain, title: c.title, status: "NOT_ASSESSED",
    evidenceGap: "No owner-scoped, approved implementation evidence linked to this practice.",
    policyDraft: `PROPOSED POLICY LANGUAGE — The organization shall define and document how ${c.title.toLowerCase()} is implemented for this system. Specify roles, procedures, and retained evidence before adoption. No implementation is asserted.`,
  })) : [];
  const reportType = cmmc ? "SSP" : "SAR";
  const title = `SpiderClaw ${cmmc ? "CMMC Level 2 SSP" : "governance and audit report"} — ${input.system}`;
  const documentInput = {
    ...input, reportType, owner: "Local installation operator (human identity not verified)",
    preparer: "SpiderClaw Hub documentation compiler", frameworks: cmmc ? ["CMMC L2"] : [],
    reportingPeriod: capturedAt.slice(0, 10), approvalState: "DRAFT",
    generatedAt: capturedAt, approvalName: "", approvalDate: "", explicitHumanAttestation: false,
    documentId: crypto.randomUUID(), spiderClawSource: {
      status: source.length ? "HUB_RECEIPT_METADATA_ONLY" : "NOT_CONNECTED",
      capturedAt, receipts: source, limitations: limitation,
    },
    spiderClawGaps: gaps,
    details: cmmc ? {
      systemDescription: `Operator-supplied system boundary: ${input.boundary}. ${limitation}`,
      boundaryComponents: [], assets: [], dataTypes: [], users: [], interconnections: [],
      controlImplementations: gaps.map(g => ({ label: `${g.id} ${g.title}`, value: `${g.status}: ${g.evidenceGap} ${g.policyDraft}` })),
    } : {
      assessmentMethodology: `Hub intake metadata review only. ${limitation}`,
      results: source.map(s => ({ label: s.hubReceiptId, value: `${s.sourceId} / ${s.eventHash} / ${s.hubReceivedAt} — metadata only` })),
      determinations: [], risks: [], limitations: [limitation],
      evidenceCitations: source.map(s => `Hub receipt ${s.hubReceiptId}; event ${s.eventId}`),
    },
  };
  const snapshot = { ...documentInput, findings: [], evidenceProvenance: source.map(s => `Hub receipt ${s.hubReceiptId}`) };
  return { title, reportType, documentInput, snapshot,
    evidenceReferences: source.map(s => ({ name: `Hub receipt ${s.hubReceiptId}`, ...s })) };
}

export function buildSpiderClawPoamDraft(ssp: ReturnType<typeof buildSpiderClawDraft>) {
  const title = ssp.title.replace("SSP", "POA&M");
  const documentInput = {
    ...ssp.documentInput, reportType: "POA&M", documentId: crypto.randomUUID(),
    details: {
      weaknessSource: "No verified deficiencies have been identified by this generator. The 110 NOT_ASSESSED practices in the companion SSP are assessment gaps, not automatically POA&M weaknesses.",
      rootCause: "Not determined", resources: "Not determined", milestones: [],
      closureValidation: "Human assessor must link reviewed evidence and confirm each actual deficiency before entering remediation milestones.",
    },
  };
  const snapshot = { ...documentInput, findings: [], evidenceProvenance: ssp.snapshot.evidenceProvenance };
  return { title, reportType: "POA&M", documentInput, snapshot, evidenceReferences: ssp.evidenceReferences };
}

governanceReportWorkspacesRouter.post("/governance-report-workspaces/spiderclaw-drafts", async (req, res) => {
  // The cloud has no authority to adopt a physical Hub's SpiderClaw receipts.
  if (!localOperatorRuntimeEnabled() || !isVerifiedLocalOperatorRequest(req))
    return res.status(403).json({ error: "A Hub loopback installation-operator session is required." });
  const parsed = spiderClawDraftInput.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  try {
    const exists = await pool.query<{ name: string | null }>("SELECT to_regclass('spiderclaw_event_receipts') AS name");
    const rows = exists.rows[0]?.name
      ? (await pool.query<{ source_id: string; event_id: string; event_hash: string; receipt_id: string; received_at: Date }>(
        `SELECT source_id, event_id, event_hash, receipt_id, received_at FROM spiderclaw_event_receipts
         ORDER BY received_at DESC, receipt_id DESC LIMIT 100`,
      )).rows : [];
    const draft = buildSpiderClawDraft(parsed.data, rows, new Date().toISOString());
    const drafts = parsed.data.kind === "cmmc-l2" ? [draft, buildSpiderClawPoamDraft(draft)] : [draft];
    const created = await db.transaction(async tx => {
      const documents: { id: string; title: string; reportType: string; htmlSha256: string }[] = [];
      for (const item of drafts) {
        const id = crypto.randomUUID();
        await tx.insert(governanceReportWorkspacesTable).values({
          id, ownerEmail: owner(req), title: item.title, reportType: item.reportType,
          approvalState: "DRAFT", documentInput: item.documentInput, findings: [],
          evidenceReferences: item.evidenceReferences, latestRevision: 1,
        });
        const htmlSha256 = sha256(renderHtml(item.snapshot));
        await tx.insert(governanceReportRevisionsTable).values({
          id: crypto.randomUUID(), workspaceId: id, revisionNumber: 1,
          inputSnapshot: item.snapshot, htmlSha256, createdBy: owner(req),
        });
        documents.push({ id, title: item.title, reportType: item.reportType, htmlSha256 });
      }
      return documents;
    });
    res.status(201).json({ ...created[0], documents: created,
      status: "DRAFT", receiptCount: rows.length, gapCount: parsed.data.kind === "cmmc-l2" ? 110 : 0 });
  } catch (error) {
    req.log?.error?.({ error }, "SpiderClaw draft could not be saved");
    res.status(503).json({ error: "SpiderClaw document store unavailable; no draft was saved." });
  }
});

function localDocumentationAccess(req: Request, res: Response): boolean {
  if (!localOperatorRuntimeEnabled() || !isVerifiedLocalOperatorRequest(req)) {
    res.status(403).json({ error: "Documentation compilation and Zo packet preparation require the local Hub installation-operator session." });
    return false;
  }
  if (!owner(req)?.trim()) {
    res.status(401).json({ error: "A verified document owner is required." });
    return false;
  }
  return true;
}

async function cmmcSources(
  tx: Pick<typeof db, "select">, input: CmmcDocumentationInput, documentOwner: string,
) {
  const artifacts = await tx.select().from(cmmcEvidenceArtifactsTable).where(and(
    eq(cmmcEvidenceArtifactsTable.ownerEmail, documentOwner),
    inArray(cmmcEvidenceArtifactsTable.id, input.evidenceArtifactIds),
  )).orderBy(asc(cmmcEvidenceArtifactsTable.id)).for("share");
  const links = artifacts.length
    ? await tx.select().from(cmmcEvidenceLinksTable)
      .where(inArray(cmmcEvidenceLinksTable.artifactId, artifacts.map(a => a.id)))
      .orderBy(asc(cmmcEvidenceLinksTable.id)).for("share")
    : [];
  return documentationSources(input, artifacts, links, documentOwner);
}

function documentationFailure(req: Request, res: Response, error: unknown) {
  if (error instanceof DocumentationError) return res.status(error.status).json({ error: error.message });
  req.log?.error?.({ errorClass: error instanceof Error ? error.name : "UnknownError" }, "CMMC documentation operation failed");
  return res.status(503).json({ error: "Local documentation store unavailable; no document save was confirmed." });
}

governanceReportWorkspacesRouter.post("/governance-report-workspaces/cmmc-collaboration/packet", async (req, res) => {
  if (!localDocumentationAccess(req, res)) return;
  const parsed = CreateCmmcDocumentationBody.strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  try {
    const source = await db.transaction(tx => cmmcSources(tx, parsed.data, owner(req)), { isolationLevel: "repeatable read" });
    res.json({ status: "PREPARED_NOT_SENT", packet: source.packet, packetSha256: source.packetSha256,
      rawEvidenceTransferred: false, providerInvoked: false });
  } catch (error) { documentationFailure(req, res, error); }
});

governanceReportWorkspacesRouter.post("/governance-report-workspaces/cmmc-inventory", async (req, res) => {
  if (!localDocumentationAccess(req, res)) return;
  const parsed = CreateRetainedCmmcInventoryBody.strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  try {
    const result = await db.transaction(async tx => {
      const [project] = await tx.select({ id: projectsTable.id }).from(projectsTable).where(and(
        eq(projectsTable.id, parsed.data.projectId), eq(projectsTable.ownerEmail, owner(req)),
      )).limit(1).for("share");
      if (!project) throw new DocumentationError(404, "An owned local project is required; no inventory was saved");
      const artifacts = await tx.select().from(cmmcEvidenceArtifactsTable).where(and(
        eq(cmmcEvidenceArtifactsTable.ownerEmail, owner(req)),
        eq(cmmcEvidenceArtifactsTable.projectId, parsed.data.projectId),
      )).orderBy(asc(cmmcEvidenceArtifactsTable.id)).limit(1001).for("share");
      if (artifacts.length > 1000) throw new DocumentationError(422, "Inventory too large; no partial draft was saved");
      const mappings = artifacts.length ? await tx.select().from(cmmcEvidenceLinksTable)
        .where(inArray(cmmcEvidenceLinksTable.artifactId, artifacts.map(a => a.id)))
        .orderBy(asc(cmmcEvidenceLinksTable.id)).limit(10001).for("share") : [];
      const snapshot = captureCmmcInventory(parsed.data.projectId, owner(req), artifacts, mappings, new Date().toISOString());
      const id = crypto.randomUUID();
      const htmlSha256 = sha256(renderHtml(snapshot));
      await tx.insert(governanceReportWorkspacesTable).values({
        id, ownerEmail: owner(req), title: snapshot.title, reportType: snapshot.reportType,
        documentInput: snapshot, findings: [], evidenceReferences: [],
        approvalState: "DRAFT", latestRevision: 1,
      });
      await tx.insert(governanceReportRevisionsTable).values({
        id: crypto.randomUUID(), workspaceId: id, revisionNumber: 1,
        inputSnapshot: snapshot, htmlSha256, createdBy: owner(req),
      });
      return { id, title: snapshot.title, status: "DRAFT", sourceSnapshotSha256: snapshot.sourceSnapshotSha256,
        htmlSha256, artifactCount: artifacts.length, scope: "local-owner-project" };
    }, { isolationLevel: "repeatable read" });
    res.status(201).json(result);
  } catch (error) { documentationFailure(req, res, error); }
});

governanceReportWorkspacesRouter.post("/governance-report-workspaces/cmmc-collaboration", async (req, res) => {
  if (!localDocumentationAccess(req, res)) return;
  const parsed = CreateCmmcDocumentationBody.strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  try {
    const result = await db.transaction(async tx => {
      const source = await cmmcSources(tx, parsed.data, owner(req));
      const drafts = compileCmmcDocuments(parsed.data, source, new Date().toISOString());
      const documents: { id: string; title: string; reportType: string; htmlSha256: string }[] = [];
      for (const draft of drafts) {
        const id = crypto.randomUUID();
        await tx.insert(governanceReportWorkspacesTable).values({
          id, ownerEmail: owner(req), title: draft.title, reportType: draft.reportType,
          documentInput: draft.documentInput, findings: draft.findings, evidenceReferences: draft.evidenceReferences,
          approvalState: "DRAFT", latestRevision: 1,
        });
        const htmlSha256 = sha256(renderHtml(draft.snapshot));
        await tx.insert(governanceReportRevisionsTable).values({
          id: crypto.randomUUID(), workspaceId: id, revisionNumber: 1,
          inputSnapshot: draft.snapshot, htmlSha256, createdBy: owner(req),
        });
        documents.push({ id, title: draft.title, reportType: draft.reportType, htmlSha256 });
      }
      return { id: documents[0].id, documents, status: "DRAFT",
        evidenceCount: source.ordered.length, findingsCount: parsed.data.findings?.length ?? 0,
        packetSha256: source.packetSha256, evidenceIndexSha256: drafts[0].snapshot.evidenceIndexSha256,
        zoStatus: drafts[0].snapshot.zo.status };
    }, { isolationLevel: "repeatable read" });
    res.status(201).json(result);
  } catch (error) { documentationFailure(req, res, error); }
});

governanceReportWorkspacesRouter.get("/governance-report-workspaces/:workspaceId/cmmc-evidence-index", async (req, res) => {
  try {
    const params = GetGovernanceReportWorkspaceParams.safeParse(req.params);
    if (!params.success) return invalid(res, params.error);
    const workspace = await workspaceForRead(req, params.data.workspaceId);
    if (!workspace) return res.status(404).json({ error: "not_found" });
    const revision = (await db.select().from(governanceReportRevisionsTable).where(and(
      eq(governanceReportRevisionsTable.workspaceId, workspace.id),
      eq(governanceReportRevisionsTable.revisionNumber, workspace.latestRevision),
    )).limit(1))[0];
    if (!revision) return res.status(409).json({ error: "Retained revision required" });
    const snapshot = revision.inputSnapshot as Record<string, unknown>;
    if (sha256(renderHtml(snapshot)) !== revision.htmlSha256 ||
        snapshot.documentLayout !== "cmmc-collaboration-v1" ||
        typeof snapshot.evidenceIndexJson !== "string" ||
        sha256(snapshot.evidenceIndexJson) !== snapshot.evidenceIndexSha256)
      return res.status(409).json({ error: "Evidence index revision integrity mismatch" });
    res.setHeader("Content-Disposition", `attachment; filename="cmmc-evidence-index-${workspace.id}.json"`);
    res.setHeader("X-Content-SHA256", snapshot.evidenceIndexSha256 as string);
    res.type("application/json").send(snapshot.evidenceIndexJson);
  } catch (error) { documentationFailure(req, res, error); }
});

governanceReportWorkspacesRouter.get("/governance-report-workspaces", async (req, res) => {
  const filters = [eq(governanceReportWorkspacesTable.archived, false)];
  if (!isAdmin(req)) filters.push(eq(governanceReportWorkspacesTable.ownerEmail, owner(req)));
  const rows = await db.select().from(governanceReportWorkspacesTable).where(and(...filters)).orderBy(desc(governanceReportWorkspacesTable.updatedAt));
  res.json(await Promise.all(rows.map(responseWorkspace)));
});

governanceReportWorkspacesRouter.post("/governance-report-workspaces", async (req, res) => {
  const parsed = CreateGovernanceReportWorkspaceBody.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  const v = parsed.data;
  if (isRetainedInventory(v.documentInput))
    return res.status(409).json({ error: "Use the server-owned CMMC inventory capture endpoint." });
  const row = (await db.insert(governanceReportWorkspacesTable).values({
    id: crypto.randomUUID(), ownerEmail: owner(req), title: v.title, reportType: v.reportType,
    approvalState: "DRAFT", documentInput: v.documentInput, findings: v.findings, evidenceReferences: v.evidenceReferences,
  }).returning())[0];
  res.status(201).json(await responseWorkspace(row));
});

governanceReportWorkspacesRouter.get("/governance-report-workspaces/:workspaceId", async (req, res) => {
  const parsed = GetGovernanceReportWorkspaceParams.safeParse(req.params);
  if (!parsed.success) return invalid(res, parsed.error);
  const row = await workspaceForRead(req, parsed.data.workspaceId);
  if (!row) return res.status(404).json({ error: "not_found" });
  res.json(await responseWorkspaceDetail(row));
});

governanceReportWorkspacesRouter.post("/governance-report-workspaces/:workspaceId/grok-draft", async (req, res): Promise<void> => {
  const params = GetGovernanceReportWorkspaceParams.safeParse(req.params);
  if (!params.success) {
    invalid(res, params.error);
    return;
  }
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length !== 0) {
    res.status(400).json({ error: "validation_error", details: "Request body must be an empty object" });
    return;
  }

  // Unlike the ordinary read endpoint, this AI operation is strictly owner-only,
  // including for admins. Do not retrieve or disclose any workspace content for
  // a non-owner.
  const workspace = (await db.select().from(governanceReportWorkspacesTable).where(and(
    eq(governanceReportWorkspacesTable.id, params.data.workspaceId),
    eq(governanceReportWorkspacesTable.ownerEmail, owner(req)),
  )).limit(1))[0];
  if (!workspace || !canDraftGovernanceWorkspace(workspace.ownerEmail, owner(req))) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const revision = workspace.latestRevision
    ? (await db.select().from(governanceReportRevisionsTable).where(and(
      eq(governanceReportRevisionsTable.workspaceId, workspace.id),
      eq(governanceReportRevisionsTable.revisionNumber, workspace.latestRevision),
    )).limit(1))[0] ?? null
    : null;
  const postureImports = await db.select().from(governanceReportPostureImportsTable)
    .where(eq(governanceReportPostureImportsTable.workspaceId, workspace.id));
  const projection = governanceDraftProjection({
    reportType: workspace.reportType,
    postureFrameworks: postureImports.map(row => row.framework),
    allowedFrameworks: SUPPORTED_POSTURE_FRAMEWORKS,
    findings: workspace.findings,
    evidenceReferences: workspace.evidenceReferences,
    revisionSha256: revision?.htmlSha256,
  });
  try {
    res.json(await requestGrokDraft(projection));
  } catch (error) {
    if (error instanceof GrokDraftError) {
      res.status(error.status).json({
        error: error.code, details: error.message,
        computerPacket: buildSafeComputerPacket(projection),
      });
      return;
    }
    res.status(502).json({ error: "provider_request_failed", details: "Perplexity draft request failed" });
  }
});

governanceReportWorkspacesRouter.patch("/governance-report-workspaces/:workspaceId", async (req, res) => {
  const params = GetGovernanceReportWorkspaceParams.safeParse(req.params);
  const body = UpdateGovernanceReportWorkspaceBody.safeParse(req.body);
  if (!params.success || !body.success) return invalid(res, !params.success ? params.error : body.error);
  // A non-admin user can never use the admin read exception to modify a workspace.
  const existing = (await db.select().from(governanceReportWorkspacesTable).where(and(eq(governanceReportWorkspacesTable.id, params.data.workspaceId), eq(governanceReportWorkspacesTable.ownerEmail, owner(req)))).limit(1))[0];
  if (!existing) return res.status(404).json({ error: "not_found" });
  if (isRetainedInventory(existing.documentInput) || isRetainedInventory(body.data.documentInput))
    return res.status(409).json({ error: "Retained inventories are frozen; capture a new inventory instead." });
  const row = (await db.update(governanceReportWorkspacesTable).set({ ...body.data, updatedAt: new Date() }).where(eq(governanceReportWorkspacesTable.id, existing.id)).returning())[0];
  res.json(await responseWorkspace(row));
});

governanceReportWorkspacesRouter.post("/governance-report-workspaces/:workspaceId/revisions", async (req, res) => {
  const params = GetGovernanceReportWorkspaceParams.safeParse(req.params);
  const body = CreateGovernanceReportRevisionBody.safeParse(req.body);
  if (!params.success || !body.success) return invalid(res, !params.success ? params.error : body.error);
  if (isRetainedInventory(body.data.inputSnapshot))
    return res.status(409).json({ error: "Client-supplied retained inventories are not allowed." });
  // Never change the renderer or bytes of an already retained revision.
  const inputSnapshot = body.data.inputSnapshot.documentLayout === "governance-printable-v1"
    ? { ...body.data.inputSnapshot, approvalState: "DRAFT", explicitHumanAttestation: false,
      generatedAt: body.data.inputSnapshot.generatedAt || new Date().toISOString(),
      documentId: body.data.inputSnapshot.documentId || params.data.workspaceId }
    : body.data.inputSnapshot;
  try { renderHtml(inputSnapshot); }
  catch (error) {
    if (error instanceof ReportValidationError) {
      return res.status(400).json({ error: "report_input_incomplete", details: error.message });
    }
    return res.status(400).json({ error: "invalid_report_format", details: "Check the selected report type and report-specific fields." });
  }
  const result = await db.transaction(async tx => {
    const locked = await tx.execute(sql`select id from governance_report_workspaces where id = ${params.data.workspaceId} and owner_email = ${owner(req)} for update`);
    if (!locked.rows.length) return null;
    const workspace = (await tx.select().from(governanceReportWorkspacesTable).where(eq(governanceReportWorkspacesTable.id, params.data.workspaceId)).limit(1))[0];
    if (isRetainedInventory(workspace.documentInput)) return { reservedInventory: true };
    const revisionNumber = workspace.latestRevision + 1;
    const html = renderHtml(inputSnapshot);
    const revision = (await tx.insert(governanceReportRevisionsTable).values({ id: crypto.randomUUID(), workspaceId: workspace.id, revisionNumber, inputSnapshot, htmlSha256: sha256(html), createdBy: owner(req) }).returning())[0];
    await tx.update(governanceReportWorkspacesTable).set({ latestRevision: revisionNumber, approvalState: "DRAFT", updatedAt: new Date() }).where(eq(governanceReportWorkspacesTable.id, workspace.id));
    return revision;
  });
  if (!result) return res.status(404).json({ error: "not_found" });
  if ("reservedInventory" in result)
    return res.status(409).json({ error: "Retained inventories are frozen; capture a new inventory instead." });
  res.status(201).json({ number: result.revisionNumber, inputSnapshot: result.inputSnapshot, htmlSha256: result.htmlSha256, createdBy: result.createdBy, createdAt: result.createdAt });
});

governanceReportWorkspacesRouter.post("/governance-report-workspaces/:workspaceId/reviews", async (req, res) => {
  const params = GetGovernanceReportWorkspaceParams.safeParse(req.params);
  // JSON carries dates as strings; the generated schema expects a Date.
  // Require the exact calendar date instead of silently rolling February 31.
  const rawDate = req.body?.approvalDate;
  const parsedDate = typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? new Date(`${rawDate}T00:00:00.000Z`) : new Date(NaN);
  const validDate = !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === rawDate;
  const body = CreateGovernanceReportReviewBody.safeParse({
    ...req.body, ...(rawDate !== undefined ? { approvalDate: validDate ? parsedDate : new Date(NaN) } : {}),
  });
  if (!params.success || !body.success) return invalid(res, !params.success ? params.error : body.error);
  const v = body.data;
  if (v.status === "APPROVED" && (!canApproveAs(req, v.approverEmail) || !v.explicitHumanAttestation || !v.approvalDate)) {
    return res.status(403).json({ error: "approval_attestation_required" });
  }
  const result = await db.transaction(async tx => {
    const filters = [eq(governanceReportWorkspacesTable.id, params.data.workspaceId)];
    // Approval is an admin action; all other review writes remain owner-scoped.
    if (!isAdmin(req)) filters.push(eq(governanceReportWorkspacesTable.ownerEmail, owner(req)));
    const workspace = (await tx.select().from(governanceReportWorkspacesTable).where(and(...filters)).limit(1).for("update"))[0];
    if (!workspace) return null;
    if (v.status === "APPROVED" && workspace.latestRevision < 1) throw new Error("latest_revision_required");
    if (v.status === "APPROVED") {
      const [revision] = await tx.select().from(governanceReportRevisionsTable).where(and(
        eq(governanceReportRevisionsTable.workspaceId, workspace.id),
        eq(governanceReportRevisionsTable.revisionNumber, workspace.latestRevision),
      )).limit(1);
      if (!revision) throw new Error("latest_revision_required");
      const snapshot = revision.inputSnapshot as Record<string, unknown>;
      if (snapshot.documentLayout === "governance-printable-v1" &&
          snapshot.approvalName !== governanceApproverEmail(req)) throw new Error("saved_approver_mismatch");
    }
    const nextState = v.status === "REVIEWED" ? "REVIEWED" : v.status === "APPROVED" ? "APPROVED" : "DRAFT";
    const review = (await tx.insert(governanceReportReviewsTable).values({
      id: crypto.randomUUID(), workspaceId: workspace.id, decision: v.status, rationale: v.rationale,
      actor: owner(req), explicitHumanAttestation: v.explicitHumanAttestation === true,
      approvalDate: v.status === "APPROVED" ? v.approvalDate : null,
    }).returning())[0];
    await tx.update(governanceReportWorkspacesTable).set({ approvalState: nextState, updatedAt: new Date() }).where(eq(governanceReportWorkspacesTable.id, workspace.id));
    return review;
  }).catch(error => error instanceof Error && error.message === "latest_revision_required" ? "NO_REVISION"
    : error instanceof Error && error.message === "saved_approver_mismatch" ? "APPROVER_MISMATCH" : Promise.reject(error));
  if (!result) return res.status(404).json({ error: "not_found" });
  if (result === "NO_REVISION") return res.status(409).json({ error: "latest_revision_required" });
  if (result === "APPROVER_MISMATCH") return res.status(409).json({
    error: "saved_approver_mismatch",
    details: "Save a new draft revision with the signed-in super admin selected before approving.",
  });
  res.status(201).json({
    status: result.decision,
    rationale: result.rationale,
    actor: result.actor,
    createdAt: result.createdAt,
    ...(result.explicitHumanAttestation ? { explicitHumanAttestation: true } : {}),
    ...(result.approvalDate ? { approvalDate: result.approvalDate } : {}),
  });
});

governanceReportWorkspacesRouter.post("/governance-report-workspaces/:workspaceId/posture-imports", async (req, res) => {
  const params = GetGovernanceReportWorkspaceParams.safeParse(req.params);
  const body = CreateGovernanceReportPostureImportBody.safeParse(req.body);
  if (!params.success || !body.success) return invalid(res, !params.success ? params.error : body.error);
  const v = body.data;
  const payloadSha256 = sha256(canonicalJson(v.rawSnapshot));
  if (typeof req.body?.payloadSha256 === "string" && req.body.payloadSha256.toLowerCase() !== payloadSha256) {
    return res.status(400).json({ error: "payload_sha256_mismatch" });
  }
  if (!SUPPORTED_POSTURE_FRAMEWORKS.has(v.framework) && v.freshnessState !== "NOT_CONNECTED") {
    return res.status(400).json({ error: "unsupported_framework_requires_not_connected" });
  }
  const workspace = (await db.select().from(governanceReportWorkspacesTable).where(and(eq(governanceReportWorkspacesTable.id, params.data.workspaceId), eq(governanceReportWorkspacesTable.ownerEmail, owner(req)))).limit(1))[0];
  if (!workspace) return res.status(404).json({ error: "not_found" });
  const row = (await db.insert(governanceReportPostureImportsTable).values({
    id: crypto.randomUUID(), workspaceId: workspace.id, framework: v.framework,
    sourceRoute: v.source === "route" ? "route" : "hub", sourceHubId: v.source === "hub" ? "hub" : null,
    capturedAt: v.capturedAt, sourceUpdatedAt: v.sourceUpdatedAt, freshnessState: v.freshnessState,
    payloadSha256, rawSnapshot: v.rawSnapshot,
  }).returning())[0];
  res.status(201).json({
    framework: row.framework,
    source: v.source,
    capturedAt: row.capturedAt,
    sourceUpdatedAt: row.sourceUpdatedAt,
    freshnessState: row.freshnessState,
    payloadSha256: row.payloadSha256,
    rawSnapshot: row.rawSnapshot,
  });
});

governanceReportWorkspacesRouter.get("/governance-report-workspaces/:workspaceId/export", async (req, res) => {
  const params = GetGovernanceReportWorkspaceParams.safeParse(req.params);
  if (!params.success) return invalid(res, params.error);
  const workspace = await workspaceForRead(req, params.data.workspaceId);
  if (!workspace) return res.status(404).json({ error: "not_found" });
  if (workspace.latestRevision < 1) return res.status(409).json({ error: "latest_revision_required" });
  const revision = (await db.select().from(governanceReportRevisionsTable).where(and(eq(governanceReportRevisionsTable.workspaceId, workspace.id), eq(governanceReportRevisionsTable.revisionNumber, workspace.latestRevision))).limit(1))[0];
  if (!revision) return res.status(500).json({ error: "revision_integrity_failure" });
  try {
    const html = renderHtml(revision.inputSnapshot as Record<string, unknown>);
    if (sha256(html) !== revision.htmlSha256) return res.status(409).json({ error: "revision_hash_mismatch" });
    res.type("text/html").send(html);
  } catch (error) {
    if (error instanceof DocumentationError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
});