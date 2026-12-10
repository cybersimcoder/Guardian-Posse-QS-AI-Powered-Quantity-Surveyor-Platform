import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { requireAuth, getUserEmail } from "../middleware/security.js";
import { GetAuditEvidenceOverviewResponse, ListAuditEvidenceArchivesResponse, CreateAuditEvidenceArchiveResponse,
  VerifyAuditEvidenceArchiveResponse } from "@workspace/api-zod";
import { ListAuditEvidenceActivityResponse, ListAuditEvidenceReceiptsResponse, ListAuditEvidenceChainsResponse,
  VerifyOwnedAuditEvidenceChainResponse, GetAuditEvidenceClockResponse, RetainAuditEvidenceClockResponse } from "@workspace/api-zod";
import { auditEvidenceOverview, listAuditArchives, createAuditArchive, readOwnedAuditArchive, AuditArchiveError } from "../services/auditEvidenceArchives.js";
import { listOwnerAuditActivity, listOwnerAuditReceipts, listOwnerAuditChains, verifyOwnerAuditChain } from "../services/auditEvidenceLive.js";
import { auditClockState, retainAuditClock } from "../services/auditClockEvidence.js";
import { createRadiologicalEvidenceRun, listRadiologicalEvidenceRuns, readRadiologicalEvidenceRun } from "../services/radiologicalEvidence.js";
import { CreateRadiologicalEvidenceRunBody, CreateRadiologicalEvidenceRunResponse, ListRadiologicalEvidenceRunsResponse, GetRadiologicalEvidenceRunResponse } from "@workspace/api-zod";
import { ApproveNativeHubLogsBody, GetNativeHubLogEvidenceResponse, CollectNativeHubLogsResponse } from "@workspace/api-zod";
import { requirePlatformAuth, requirePlatformAdmin } from "../middleware/security.js";
import { nativeLogState, setNativeLogApproval, collectNativeLogs } from "../services/nativeHubLogEvidence.js";

const router = Router();
router.use("/audit-evidence", requireAuth, (req, res, next) => {
  if (!getUserEmail(req)) { res.status(401).json({ error: "Verified account identity is required." }); return; }
  res.set("Cache-Control", "private, no-store"); next();
});
router.get("/audit-evidence", async (req, res): Promise<void> => {
  res.json(GetAuditEvidenceOverviewResponse.parse(await auditEvidenceOverview(getUserEmail(req)!)));
});
router.get("/audit-evidence/native-logs", async (req, res): Promise<void> => {
  res.json(GetNativeHubLogEvidenceResponse.parse(await nativeLogState(getUserEmail(req)!)));
});
const nativeOwner = (req: Request, res: Response, next: NextFunction) => {
  if ((req as Request & { macOwner?: boolean }).macOwner !== true) {
    res.status(403).json({ error: "A device-bound installation-owner session is required. Cloud and local identities are not joined." }); return;
  }
  next();
};
const nativeRate = rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false });
router.post("/audit-evidence/native-logs/approval", nativeRate, requirePlatformAuth, requirePlatformAdmin, nativeOwner, async (req, res): Promise<void> => {
  const input = ApproveNativeHubLogsBody.strict().parse(req.body);
  await setNativeLogApproval(getUserEmail(req)!, input.source, input.approved);
  res.json(GetNativeHubLogEvidenceResponse.parse(await nativeLogState(getUserEmail(req)!)));
});
router.post("/audit-evidence/native-logs/collect", nativeRate, requirePlatformAuth, requirePlatformAdmin, nativeOwner, async (req, res): Promise<void> => {
  z.object({}).strict().parse(req.body ?? {});
  res.json(CollectNativeHubLogsResponse.parse(await collectNativeLogs(getUserEmail(req)!)));
});
router.get("/audit-evidence/radiological-demo", async (req, res): Promise<void> => {
  res.json(ListRadiologicalEvidenceRunsResponse.parse(await listRadiologicalEvidenceRuns(getUserEmail(req)!)));
});
router.post("/audit-evidence/radiological-demo", rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false }), async (req, res): Promise<void> => {
  const input = CreateRadiologicalEvidenceRunBody.strict().parse(req.body);
  res.status(201).json(CreateRadiologicalEvidenceRunResponse.parse(await createRadiologicalEvidenceRun(getUserEmail(req)!, input)));
});
router.get("/audit-evidence/radiological-demo/:runId", async (req, res): Promise<void> => {
  const id = z.string().uuid().parse(req.params.runId);
  res.json(GetRadiologicalEvidenceRunResponse.parse(await readRadiologicalEvidenceRun(getUserEmail(req)!, id)));
});
router.get("/audit-evidence/activity", async (req, res): Promise<void> => {
  const before = z.coerce.number().int().positive().optional().parse(req.query.beforeId);
  res.json(ListAuditEvidenceActivityResponse.parse(await listOwnerAuditActivity(getUserEmail(req)!, before)));
});
router.get("/audit-evidence/receipts", async (req, res): Promise<void> => {
  const before = z.coerce.number().int().positive().optional().parse(req.query.beforeId);
  res.json(ListAuditEvidenceReceiptsResponse.parse(await listOwnerAuditReceipts(getUserEmail(req)!, before)));
});
router.get("/audit-evidence/chains", async (req, res): Promise<void> => {
  res.json(ListAuditEvidenceChainsResponse.parse(await listOwnerAuditChains(getUserEmail(req)!)));
});
router.get("/audit-evidence/chains/verify", async (req, res): Promise<void> => {
  const stream = z.string().min(1).max(128).parse(req.query.stream);
  res.json(VerifyOwnedAuditEvidenceChainResponse.parse(await verifyOwnerAuditChain(getUserEmail(req)!, stream)));
});
router.get("/audit-evidence/clock", async (req, res): Promise<void> => {
  res.json(GetAuditEvidenceClockResponse.parse(await auditClockState(getUserEmail(req)!)));
});
router.post("/audit-evidence/clock/observations", async (req, res): Promise<void> => {
  if (req.body && Object.keys(req.body).length) { res.status(400).json({ error: "Clock observations are collected by this host; submitted clock assertions are not accepted." }); return; }
  res.status(201).json(RetainAuditEvidenceClockResponse.parse(await retainAuditClock(getUserEmail(req)!)));
});
router.get("/audit-evidence/archives", async (req, res): Promise<void> => {
  res.json(ListAuditEvidenceArchivesResponse.parse(await listAuditArchives(getUserEmail(req)!)));
});
router.post("/audit-evidence/archives", async (req, res): Promise<void> => {
  // No caller-controlled owner, path, source SQL or file content is accepted.
  if (req.body && Object.keys(req.body).length) { res.status(400).json({ error: "Archive sources and owner are selected by the server; no request body is accepted." }); return; }
  res.status(201).json(CreateAuditEvidenceArchiveResponse.parse(await createAuditArchive(getUserEmail(req)!)));
});
router.get("/audit-evidence/archives/:archiveId/download", async (req, res): Promise<void> => {
  const id = z.string().uuid().parse(req.params.archiveId);
  const archive = await readOwnedAuditArchive(getUserEmail(req)!, id);
  res.set("Content-Disposition", `attachment; filename="gp-audit-evidence-${id}.json"`);
  res.type("application/json").send(archive.bytes);
});
router.get("/audit-evidence/archives/:archiveId/verify", async (req, res): Promise<void> => {
  const id = z.string().uuid().parse(req.params.archiveId);
  const archive = await readOwnedAuditArchive(getUserEmail(req)!, id);
  res.json(VerifyAuditEvidenceArchiveResponse.parse({ id, checksumVerified: true, signatureVerified: false,
    receiptChainsVerified: false, bytes: archive.bytes.length, checkedAt: new Date().toISOString() }));
});
router.use("/audit-evidence", (error: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof AuditArchiveError) { res.status(error.status).json({ error: error.message }); return; }
  if (error instanceof z.ZodError) { res.status(400).json({ error: "Invalid audit archive reference." }); return; }
  req.log?.error({ component: "audit-evidence", operation: req.method }, "Audit archive operation could not be confirmed");
  res.status(503).json({ error: "Audit storage is unavailable or the save could not be confirmed. Refresh saved history before retrying; bytes may already have reached private storage." });
});
export default router;
