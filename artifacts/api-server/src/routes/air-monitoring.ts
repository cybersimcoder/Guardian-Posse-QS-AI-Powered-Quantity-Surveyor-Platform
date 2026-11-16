import { Router, raw, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { CreateAirUploadBody, CreateAirUploadResponse, CompleteAirUploadBody, CompleteAirUploadResponse,
  ListAirUploadsResponse, GetAirCalculationResponse } from "@workspace/api-zod";
import { requireAuth, getUserEmail } from "../middleware/security.js";
import { checkProjectAccess } from "./projects.js";
import { AirUploadError, AIR_UPLOAD_LIMIT, listAirUploadRecords, reserveAirUpload, writeLocalAirUpload,
  completeAirUploadRecord, readRetainedAirUpload, readAirCalculation } from "../services/airMonitoringUploads.js";

const router = Router();
const root = "/projects/:projectId/air-monitoring/uploads";
async function access(req: Request, res: Response, next: NextFunction): Promise<void> {
  const id = z.coerce.number().int().positive().safeParse(req.params.projectId);
  if (!id.success) { res.status(400).json({ error: "Invalid project ID." }); return; }
  if (!getUserEmail(req)) { res.status(401).json({ error: "Authentication required." }); return; }
  if (!await checkProjectAccess(id.data, req)) { res.status(404).json({ error: "Project not found or access denied." }); return; }
  next();
}
// Scope guards to this domain; never intercept unrelated project/API routes.
router.use(root, requireAuth, access, (_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
function ids(req: Request) {
  return { projectId: Number(req.params.projectId), uploadId: z.string().uuid().parse(req.params.uploadId) };
}
router.get(root, async (req, res): Promise<void> => {
  const offset = z.coerce.number().int().min(0).max(1_000_000).default(0).parse(req.query.offset);
  res.json(ListAirUploadsResponse.parse(await listAirUploadRecords(Number(req.params.projectId), offset)));
});
router.post(root, async (req, res): Promise<void> => {
  const input = CreateAirUploadBody.parse(req.body);
  res.status(201).json(CreateAirUploadResponse.parse(await reserveAirUpload(Number(req.params.projectId), getUserEmail(req)!, input)));
});
router.put(`${root}/:uploadId/bytes`, raw({ type: "application/octet-stream", limit: AIR_UPLOAD_LIMIT }), async (req, res): Promise<void> => {
  const { projectId, uploadId } = ids(req);
  if (!Buffer.isBuffer(req.body)) { res.status(415).json({ error: "Use application/octet-stream for local source bytes." }); return; }
  await writeLocalAirUpload(projectId, uploadId, req.body); res.sendStatus(204);
});
router.post(`${root}/:uploadId/complete`, async (req, res): Promise<void> => {
  const { projectId, uploadId } = ids(req), input = CompleteAirUploadBody.parse(req.body);
  res.json(CompleteAirUploadResponse.parse(await completeAirUploadRecord(projectId, uploadId, input.draftJson)));
});
router.get(`${root}/:uploadId/bytes`, async (req, res): Promise<void> => {
  const { projectId, uploadId } = ids(req), source = await readRetainedAirUpload(projectId, uploadId);
  // Filename is quoted safely; source bytes and metadata are never public assets.
  res.set("Content-Disposition", `attachment; filename="icam-original.xlsx"; filename*=UTF-8''${encodeURIComponent(source.filename)}`);
  res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").send(source.bytes);
});
router.get(`${root}/:uploadId/calculation`, async (req, res): Promise<void> => {
  const { projectId, uploadId } = ids(req);
  res.json(GetAirCalculationResponse.parse(await readAirCalculation(projectId, uploadId)));
});
router.use(root, (error: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof AirUploadError) { res.status(error.status).json({ error: error.message }); return; }
  if (error instanceof z.ZodError) { res.status(400).json({ error: "Invalid air-monitoring request." }); return; }
  if ((error as { type?: string })?.type === "entity.too.large") { res.status(413).json({ error: "Raw workbook exceeds 50 MB per monitor download." }); return; }
  req.log?.error({ component: "air-monitoring", operation: req.method }, "Private project upload operation failed");
  res.status(503).json({ error: "Private project storage is unavailable. No completed save is confirmed; retry when storage is ready." });
});
export default router;
