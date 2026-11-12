import { Router, type Request, type Response, type NextFunction } from "express";
import { randomUUID } from "node:crypto";
import multer from "multer";
import { z } from "zod";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, projectsTable, pfGovernanceAssetsTable as assets, pfGovernanceVersionsTable as versions, pfGovernanceEventsTable as events } from "@workspace/db";
import { CreateGovernedProjectBody, ReviewGovernedAssetBody } from "@workspace/api-zod";
import type { PfAsset, PfDetail, PfEvent, PfVersion } from "@workspace/api-zod";
import { requireAuth, verifyToken } from "../middleware/security.js";
import { ensureProjectFileGovernance } from "../services/projectFileGovernanceSchema.js";
import { canonicalPf, pfHash, pfIdentity, PF_LIMITATIONS, verifyPfEvidence } from "../services/projectFileGovernanceIntegrity.js";

const router = Router();
type Asset = typeof assets.$inferSelect;
type Version = typeof versions.$inferSelect;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type PrincipalRequest = Request & { pfOwner: string; pfEmail: string };
const principal = (req: Request) => req as PrincipalRequest;
const fail = (status: number, message: string): never => { throw Object.assign(new Error(message), { status }); };
const uuid = (value: unknown) => z.string().uuid().parse(value);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 4, fieldSize: 2048 } });
router.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); next(); });
router.use(requireAuth, (req, res, next) => {
  // A local or legacy email claim must never adopt Clerk-owned project custody.
  const token = verifyToken(String(req.headers.authorization).slice(7));
  if (!token?.verifiedClerkUserId) { res.status(403).json({ error: "A verified cloud API session is required for this project/file register." }); return; }
  principal(req).pfOwner = `clerk:${token.verifiedClerkUserId}`;
  principal(req).pfEmail = token.email.trim().toLowerCase();
  next();
});
router.use(async (_req, _res, next) => {
  try { await ensureProjectFileGovernance(); next(); } catch (error) { next(error); }
});

async function owned(tx: Tx | typeof db, owner: string, id: string, lock = false): Promise<Asset> {
  const query = tx.select().from(assets).where(and(eq(assets.id, id), eq(assets.ownerId, owner))).limit(1);
  const [asset] = await (lock ? query.for("update") : query);
  return asset ?? fail(404, "Governance asset not found.");
}
async function rows(tx: Tx | typeof db, assetId: string) {
  const v = await tx.select().from(versions).where(eq(versions.assetId, assetId)).orderBy(asc(versions.number)).limit(1001);
  const e = await tx.select().from(events).where(eq(events.assetId, assetId)).orderBy(asc(events.sequence)).limit(5001);
  if (v.length > 1000 || e.length > 5000) fail(413, "Evidence history exceeds the bounded reader; no partial integrity verdict is issued.");
  return { v, e };
}
function versionDto(v: Version): PfVersion {
  return { id: v.id, number: v.number, sha256: v.sha256, byteSize: v.byteSize,
    basis: v.basis as PfVersion["basis"], capturedAt: v.capturedAt.toISOString(), projectSnapshot: v.projectSnapshot };
}
async function detail(tx: Tx | typeof db, asset: Asset): Promise<PfDetail> {
  const { v, e } = await rows(tx, asset.id);
  const current = v.at(-1);
  const review = e.filter(event => event.type === "owner_review" && event.versionId === current?.id).at(-1);
  return {
    schema: "gp-project-file-governance/v1",
    asset: { id: asset.id, kind: asset.kind as PfAsset["kind"], title: asset.title, purpose: asset.purpose,
      projectId: asset.projectId, sourceKind: asset.sourceKind as PfAsset["sourceKind"], sourceId: asset.sourceId,
      createdAt: asset.createdAt.toISOString(), currentVersion: current ? versionDto(current) : null,
      reviewState: (review?.preimage.decision ?? "unreviewed") as PfAsset["reviewState"] },
    versions: v.map(versionDto),
    events: e.map(event => ({ id: event.id, sequence: event.sequence, versionId: event.versionId,
      type: event.type as PfEvent["type"], capturedAt: event.capturedAt.toISOString(),
      previousHash: event.previousHash, hash: event.hash, preimage: event.preimage })),
    integrity: verifyPfEvidence(asset, v, e) ? "consistent" : "mismatch", limitations: PF_LIMITATIONS,
  };
}
async function assertIntegrity(tx: Tx, asset: Asset) {
  const r = await rows(tx, asset.id);
  if (!verifyPfEvidence(asset, r.v, r.e)) fail(409, "Stored evidence is inconsistent. No new event was appended.");
  return r;
}
async function appendEvent(tx: Tx, asset: Asset, versionId: string, type: string, data: Record<string, unknown>, at = new Date()) {
  // All callers hold this asset row's FOR UPDATE lock through commit.
  const [previous] = await tx.select().from(events).where(eq(events.assetId, asset.id)).orderBy(desc(events.sequence)).limit(1);
  const id = randomUUID(), sequence = (previous?.sequence ?? 0) + 1, previousHash = previous?.hash ?? "GENESIS";
  const preimage = { ...data, schema: "gp-pf-event/v1", eventId: id, assetId: asset.id, subjectHash: pfHash(asset.ownerId),
    identityHash: pfIdentity(asset), versionId, type, sequence, previousHash, capturedAt: at.toISOString() };
  await tx.insert(events).values({ id, assetId: asset.id, sequence, versionId, type, capturedAt: at,
    previousHash, preimage, hash: pfHash(canonicalPf(preimage)) });
}
async function capture(tx: Tx, asset: Asset, bytes: Buffer, basis: string, snapshot: Record<string, unknown> | null) {
  const [previous] = await tx.select().from(versions).where(eq(versions.assetId, asset.id)).orderBy(desc(versions.number)).limit(1);
  const sha256 = pfHash(bytes);
  if (basis !== "file_bytes" && previous?.sha256 === sha256) return;
  const version = { id: randomUUID(), assetId: asset.id, number: (previous?.number ?? 0) + 1, sha256,
    byteSize: bytes.length, basis, capturedAt: new Date(), projectSnapshot: snapshot };
  await tx.insert(versions).values(version);
  await appendEvent(tx, asset, version.id, "capture", { sha256, byteSize: bytes.length, number: version.number, basis,
    provenance: "first_observed_or_recaptured", aiInvolvement: "not_inferred_from_register_capture" }, version.capturedAt);
}
async function sourceProject(tx: Tx | typeof db, req: Request, id: number) {
  const [project] = await tx.select({ id: projectsTable.id, title: projectsTable.name, status: projectsTable.status,
    sourceCreatedAt: projectsTable.createdAt }).from(projectsTable)
    .where(and(eq(projectsTable.id, id), eq(projectsTable.ownerEmail, principal(req).pfEmail))).limit(1);
  if (!project) fail(404, "Source project is not available to this verified owner.");
  return { sourceSystem: "guardian-qs", sourceId: project.id, title: project.title, status: project.status,
    sourceCreatedAt: project.sourceCreatedAt.toISOString() };
}

router.get("/", async (req, res, next) => {
  try {
    const all = await db.select().from(assets).where(eq(assets.ownerId, principal(req).pfOwner)).orderBy(desc(assets.createdAt)).limit(201);
    let sourceProjects: Array<{ id: number; title: string }> = [], sourceProjectStatus = "available";
    try {
      sourceProjects = await db.select({ id: projectsTable.id, title: projectsTable.name }).from(projectsTable)
        .where(eq(projectsTable.ownerEmail, principal(req).pfEmail)).orderBy(desc(projectsTable.id)).limit(200);
    } catch { sourceProjectStatus = "unavailable"; }
    const summaries = await db.transaction(async tx => {
      const result: PfAsset[] = [];
      for (const asset of all.slice(0, 200)) result.push((await detail(tx, asset)).asset);
      return result;
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
    res.json({ assets: summaries,
      sourceProjects, sourceProjectStatus, truncated: all.length > 200 || sourceProjects.length === 200, limitations: PF_LIMITATIONS });
  } catch (error) { next(error); }
});
router.post("/projects", async (req, res, next) => {
  try {
    const body = CreateGovernedProjectBody.strict().parse(req.body);
    if (!body.title.trim() || !body.purpose.trim()) fail(400, "Title and intended purpose are required.");
    const result = await db.transaction(async tx => {
      const snapshot = body.platformProjectId ? await sourceProject(tx, req, body.platformProjectId)
        : { title: body.title.trim(), purpose: body.purpose.trim(), sourceSystem: "owner_registered_guardian_posse_project" };
      const [asset] = await tx.insert(assets).values({
        id: randomUUID(), ownerId: principal(req).pfOwner, kind: "project",
        title: snapshot.title, purpose: body.purpose.trim(), projectId: null,
        sourceKind: body.platformProjectId ? "qs_project" : "registered_project", sourceId: body.platformProjectId ?? null,
      }).returning();
      await capture(tx, asset, Buffer.from(canonicalPf(snapshot)), body.platformProjectId ? "qs_project_metadata" : "registered_project_metadata", snapshot);
      return detail(tx, asset);
    });
    res.status(201).json(result);
  } catch (error) { next(error); }
});
const fileFields = z.object({ authorized: z.literal("true"), assetId: z.string().uuid().optional(), projectId: z.string().uuid().optional() }).strict();
router.post("/files", upload.single("file"), async (req, res, next) => {
  try {
    const body = fileFields.parse(req.body);
    if (!req.file) fail(400, "Select one file, up to 10 MiB.");
    const file = req.file!;
    const result = await db.transaction(async tx => {
      let asset: Asset;
      if (body.assetId) {
        asset = await owned(tx, principal(req).pfOwner, body.assetId, true);
        if (asset.kind !== "file") fail(400, "Only file records accept file versions.");
        if (body.projectId && body.projectId !== asset.projectId) fail(400, "A version cannot move a file to another project.");
        await assertIntegrity(tx, asset);
      } else {
        if (body.projectId && (await owned(tx, principal(req).pfOwner, body.projectId, true)).kind !== "project")
          fail(400, "The parent must be an owned governance project.");
        const name = file.originalname.replace(/\\/g, "/").split("/").at(-1)?.replace(/[\x00-\x1f\x7f]/g, "").slice(0, 200) || "Captured file";
        [asset] = await tx.insert(assets).values({ id: randomUUID(), ownerId: principal(req).pfOwner, kind: "file", title: name,
          purpose: "", projectId: body.projectId ?? null, sourceKind: "file_capture", sourceId: null }).returning();
      }
      await capture(tx, asset, file.buffer, "file_bytes", null);
      return detail(tx, asset);
    });
    res.status(201).json(result);
  } catch (error) { next(error); }
  finally { if (req.file) req.file.buffer.fill(0); }
});
router.get("/assets/:assetId", async (req, res, next) => {
  try {
    const id = uuid(req.params.assetId);
    res.json(await db.transaction(async tx => detail(tx, await owned(tx, principal(req).pfOwner, id)),
      { isolationLevel: "repeatable read", accessMode: "read only" }));
  } catch (error) { next(error); }
});
router.get("/assets/:assetId/export", async (req, res, next) => {
  try {
    const id = uuid(req.params.assetId), result = await db.transaction(async tx => detail(tx, await owned(tx, principal(req).pfOwner, id)),
      { isolationLevel: "repeatable read", accessMode: "read only" });
    res.setHeader("Content-Disposition", `attachment; filename="gp-project-file-${id}.json"`);
    res.json(result);
  } catch (error) { next(error); }
});
router.post("/assets/:assetId/capture", async (req, res, next) => {
  try {
    const id = uuid(req.params.assetId);
    res.json(await db.transaction(async tx => {
      const asset = await owned(tx, principal(req).pfOwner, id, true);
      await assertIntegrity(tx, asset);
      if (asset.sourceKind !== "qs_project" || !asset.sourceId) fail(400, "Only linked platform projects support source recapture.");
      const snapshot = await sourceProject(tx, req, asset.sourceId!);
      await capture(tx, asset, Buffer.from(canonicalPf(snapshot)), "qs_project_metadata", snapshot);
      return detail(tx, asset);
    }));
  } catch (error) { next(error); }
});
router.post("/assets/:assetId/reviews", async (req, res, next) => {
  try {
    const id = uuid(req.params.assetId), body = ReviewGovernedAssetBody.strict().parse(req.body);
    if (body.attestation !== true) fail(400, "Explicit owner review attestation is required.");
    res.json(await db.transaction(async tx => {
      const asset = await owned(tx, principal(req).pfOwner, id, true);
      const { v } = await assertIntegrity(tx, asset);
      if (v.at(-1)?.id !== body.versionId) fail(409, "The version changed. Reload before reviewing the current version.");
      await appendEvent(tx, asset, body.versionId, "owner_review", { decision: body.decision, independentReview: false, explicitAttestation: true });
      return detail(tx, asset);
    }));
  } catch (error) { next(error); }
});
router.post("/assets/:assetId/verify", upload.single("file"), async (req, res, next) => {
  try {
    const id = uuid(req.params.assetId);
    const body = z.object({ versionId: z.string().uuid(), authorized: z.literal("true") }).strict().parse(req.body);
    if (!req.file) fail(400, "Resubmit the original file for comparison.");
    const sha256 = pfHash(req.file!.buffer), byteSize = req.file!.size;
    res.json(await db.transaction(async tx => {
      const asset = await owned(tx, principal(req).pfOwner, id, true);
      const { v } = await assertIntegrity(tx, asset);
      const current = v.at(-1)!;
      if (asset.kind !== "file") fail(400, "This operation compares file bytes only.");
      if (current.id !== body.versionId) fail(409, "The version changed. Reload before comparing the current version.");
      await appendEvent(tx, asset, current.id, "file_verification", {
        observedSha256: sha256, observedByteSize: byteSize, match: sha256 === current.sha256 && byteSize === current.byteSize });
      return detail(tx, asset);
    }));
  } catch (error) { next(error); }
  finally { if (req.file) req.file.buffer.fill(0); }
});
router.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (error instanceof multer.MulterError) { res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: "Upload rejected. Use one file up to 10 MiB and the declared metadata fields." }); return; }
  if (error instanceof z.ZodError) { res.status(400).json({ error: "Invalid governance request. Check the required fields and explicit authorization." }); return; }
  const e = error as { status?: number; code?: string; cause?: { code?: string }; message?: string };
  if (e.code === "23505" || e.cause?.code === "23505") { res.status(409).json({ error: "This source project is already registered." }); return; }
  res.status(e.status ?? 503).json({ error: e.status ? e.message : "Governance storage unavailable. No successful capture is assumed." });
});
export default router;
