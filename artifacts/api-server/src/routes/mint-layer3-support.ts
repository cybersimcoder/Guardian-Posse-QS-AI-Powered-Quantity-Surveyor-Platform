import { Router, type NextFunction, type Request, type Response } from "express";
import { db, mintLayer3EvidenceTable, mintLayer3EvidenceReviewHistoryTable } from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { requireAuth, requireAdmin, requireActionToken } from "../middleware/security.js";
import {
  evaluateMintLayer3Qualification,
  evaluateMintLayer3Support,
  getMintLayer3SupportManifest,
  type MintLayer3Evidence,
} from "../services/mintLayer3Support.js";

const router = Router();
const identity = (req: Request) => String((req as any).verifiedEmail ?? "").trim().toLowerCase();
const manifest = getMintLayer3SupportManifest();
const digest = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
const safeEvidencePath = (value: unknown) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.startsWith("mint-layer3/evidence/") &&
  !value.startsWith("/") &&
  !value.includes("\\") &&
  !/^[a-z][a-z0-9+.-]*:/i.test(value) &&
  !value.split("/").some((segment) => segment.length === 0 || segment === "..");
const requireEvidenceActionToken = (req: Request, res: Response, next: NextFunction) =>
  requireActionToken(`mint_layer3_evidence_${String(req.params.action)}`)(req, res, next);

router.get("/mint-layer3/support-manifest", requireAuth, (_req: Request, res: Response) => {
  res.json({ ok: true, manifest: getMintLayer3SupportManifest() });
});

router.get("/mint-layer3/qualification-gates", requireAuth, (_req: Request, res: Response) => {
  res.json({
    ok: true,
    status: "BLOCKED",
    gates: getMintLayer3SupportManifest().qualificationGates,
    manifestVersion: getMintLayer3SupportManifest().manifestVersion,
  });
});

router.post("/mint-layer3/qualification-evaluate", requireAuth, async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const releaseDigest = typeof body.releaseDigest === "string" ? body.releaseDigest : "";
  const hardwareProfileDigest = typeof body.hardwareProfileDigest === "string" ? body.hardwareProfileDigest : "";
  if (!digest(releaseDigest) || !digest(hardwareProfileDigest)) {
    res.status(400).json({ ok: false, error: "releaseDigest and hardwareProfileDigest must be SHA-256 digests" });
    return;
  }
  const rows = await db.select().from(mintLayer3EvidenceTable).where(and(
    eq(mintLayer3EvidenceTable.product, manifest.product),
    eq(mintLayer3EvidenceTable.manifestVersion, manifest.manifestVersion),
    eq(mintLayer3EvidenceTable.releaseDigest, releaseDigest),
    eq(mintLayer3EvidenceTable.hardwareProfileDigest, hardwareProfileDigest),
    eq(mintLayer3EvidenceTable.status, "approved"),
  ));
  const now = new Date();
  const evidence: Record<string, MintLayer3Evidence[]> = {};
  for (const row of rows) {
    (evidence[row.gateId] ??= []).push({
      type: row.evidenceType, valid: true, status: "verified",
      observedAt: row.observedAt.toISOString(), expiresAt: row.expiresAt?.toISOString(),
      sha256: row.sha256, issuer: row.issuerIdentity, reviewer: row.reviewerIdentity!,
      durationDays: row.pilotDurationDays ?? undefined,
    });
  }
  res.json({ ok: true, qualification: evaluateMintLayer3Qualification(evidence, now) });
});

router.post("/mint-layer3/evidence", requireAuth, async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const gate = manifest.qualificationGates.find((candidate) => candidate.id === body.gateId);
  const pilotDuration = body.pilotDurationDays;
  const required = ["gateId", "evidenceType", "releaseDigest", "hardwareProfileDigest", "objectStoragePath", "sha256", "observedAt"];
  if (required.some((key) => typeof body[key] !== "string" || !(body[key] as string).trim()) ||
      !digest(body.releaseDigest) || !digest(body.hardwareProfileDigest) || !digest(body.sha256) ||
      !gate || typeof body.evidenceType !== "string" || !gate.requiredEvidenceTypes.includes(body.evidenceType) ||
      !safeEvidencePath(body.objectStoragePath) ||
      (pilotDuration !== undefined && (!Number.isInteger(pilotDuration) || (pilotDuration as number) < 0)) ||
      (body.gateId === "internal-30-day-pilot" && (!Number.isInteger(pilotDuration) || (pilotDuration as number) < 30)) ||
      (body.gateId === "limited-customer-90-day-pilot" && (!Number.isInteger(pilotDuration) || (pilotDuration as number) < 90))) {
    res.status(400).json({ ok: false, error: "invalid evidence metadata or unknown gateId" });
    return;
  }
  const observedAt = new Date(body.observedAt as string);
  const expiresAt = body.expiresAt === undefined ? null : new Date(body.expiresAt as string);
  if (
    !Number.isFinite(observedAt.getTime()) ||
    observedAt.getTime() > Date.now() + 5 * 60_000 ||
    (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt <= observedAt))
  ) {
    res.status(400).json({ ok: false, error: "observedAt must not be in the future and expiresAt must be later" });
    return;
  }
  const issuer = identity(req);
  const creationData = {
    gateId: body.gateId, evidenceType: body.evidenceType, releaseDigest: body.releaseDigest,
    hardwareProfileDigest: body.hardwareProfileDigest, objectStoragePath: body.objectStoragePath,
    sha256: body.sha256, observedAt: observedAt.toISOString(), expiresAt: expiresAt?.toISOString() ?? null,
    pilotDurationDays: typeof body.pilotDurationDays === "number" ? body.pilotDurationDays : null,
    issuerIdentity: issuer, product: manifest.product, manifestVersion: manifest.manifestVersion,
  };
  const [row] = await db.insert(mintLayer3EvidenceTable).values({
    gateId: creationData.gateId as string,
    product: creationData.product,
    manifestVersion: creationData.manifestVersion,
    releaseDigest: creationData.releaseDigest as string,
    hardwareProfileDigest: creationData.hardwareProfileDigest as string,
    evidenceType: creationData.evidenceType as string,
    objectStoragePath: creationData.objectStoragePath as string,
    sha256: creationData.sha256 as string,
    issuerIdentity: issuer,
    observedAt,
    expiresAt,
    pilotDurationDays: creationData.pilotDurationDays,
    status: "pending",
    creationData,
  }).returning();
  res.status(201).json({ ok: true, evidence: row });
});

router.get("/mint-layer3/evidence", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const rows = await db.select().from(mintLayer3EvidenceTable).orderBy(desc(mintLayer3EvidenceTable.createdAt));
  res.json({ ok: true, evidence: rows });
});

router.get("/mint-layer3/evidence/:id", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ ok: false, error: "invalid id" });
  const [evidence] = await db.select().from(mintLayer3EvidenceTable).where(eq(mintLayer3EvidenceTable.id, id));
  if (!evidence) return res.status(404).json({ ok: false, error: "not_found" });
  const reviews = await db.select().from(mintLayer3EvidenceReviewHistoryTable)
    .where(eq(mintLayer3EvidenceReviewHistoryTable.evidenceId, id)).orderBy(desc(mintLayer3EvidenceReviewHistoryTable.createdAt));
  res.json({ ok: true, evidence, reviews });
});

router.post("/mint-layer3/evidence/:id/:action", requireAuth, requireAdmin, requireEvidenceActionToken, async (req: Request, res: Response) => {
  const action = String(req.params.action);
  if (!["approve", "reject", "revoke", "supersede"].includes(action)) return res.status(404).json({ ok: false, error: "unknown action" });
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ ok: false, error: "invalid id" });
  const reviewer = identity(req);
  const reason = typeof req.body?.reason === "string" ? req.body.reason : null;
  const result = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(mintLayer3EvidenceTable).where(eq(mintLayer3EvidenceTable.id, id));
    if (!row) return { error: "not_found" as const };
    const expectedStatus = action === "approve" || action === "reject" ? "pending" : "approved";
    if (action === "approve" && row.issuerIdentity.toLowerCase() === reviewer.toLowerCase()) return { error: "separation_of_duties" as const };
    if (action !== "approve" && !reason?.trim()) return { error: "reason_required" as const };
    if (row.status !== expectedStatus) return { error: "invalid_transition" as const };
    const status = action === "approve" ? "approved" : action === "reject" ? "rejected" : action === "revoke" ? "revoked" : "superseded";
    const [updated] = await tx.update(mintLayer3EvidenceTable).set({
      status, reviewerIdentity: reviewer, reviewedAt: new Date(), decisionReason: reason,
    }).where(and(
      eq(mintLayer3EvidenceTable.id, id),
      eq(mintLayer3EvidenceTable.status, expectedStatus),
    )).returning();
    if (!updated) return { error: "invalid_transition" as const };
    await tx.insert(mintLayer3EvidenceReviewHistoryTable).values({
      evidenceId: id, action, reviewerIdentity: reviewer, reason,
      immutableData: { status, evidenceId: id, reviewerIdentity: reviewer, reason },
    });
    return { evidence: updated };
  });
  if ("error" in result) return res.status(result.error === "not_found" ? 404 : 409).json({ ok: false, error: result.error });
  res.json({ ok: true, evidence: result.evidence });
});

router.post("/mint-layer3/support-decision", requireAuth, (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const requiredStrings = ["hardware", "storageClass", "powerProfile", "operatingSystem", "architecture", "networkMode"];
  const requiredNumbers = ["ramGb", "storageGb"];
  if (
    requiredStrings.some((key) => typeof body[key] !== "string") ||
    requiredNumbers.some((key) => typeof body[key] !== "number" || !Number.isFinite(body[key]))
  ) {
    res.status(400).json({
      ok: false,
      error: "hardware, ramGb, storageGb, storageClass, powerProfile, operatingSystem, architecture, and networkMode are required",
    });
    return;
  }
  const decision = evaluateMintLayer3Support({
    hardware: body.hardware as string,
    ramGb: body.ramGb as number,
    storageGb: body.storageGb as number,
    storageClass: body.storageClass as string,
    powerProfile: body.powerProfile as string,
    operatingSystem: body.operatingSystem as string,
    architecture: body.architecture as string,
    networkMode: body.networkMode as string,
    use: typeof body.use === "string" ? body.use : undefined,
    releaseState: typeof body.releaseState === "string" ? body.releaseState : undefined,
    signatureStatus: typeof body.signatureStatus === "string" ? body.signatureStatus : undefined,
    digest: typeof body.digest === "string" ? body.digest : undefined,
    heartbeat: body.heartbeat === true,
    receipt: body.receipt === true,
  });
  res.json({ ok: true, decision });
});

export default router;