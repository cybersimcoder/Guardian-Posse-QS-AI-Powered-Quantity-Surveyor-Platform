import { Router } from "express";
import { z } from "zod/v4";
import { requireAuth, requireAdmin, getUserEmail } from "../middleware/security.js";
import { ListAurCustodyResponse, RetainAurCustodyResponse, DownloadAurCustodyParams,
  GetAurMonitorResponse, RunAurMonitorResponse, AcknowledgeAurMonitorAlertParams,
  AcknowledgeAurMonitorAlertBody, AcknowledgeAurMonitorAlertResponse, GetAurCustodyBaselineResponse } from "@workspace/api-zod";
import { retainAurCustody, listAurCustody, readOwnedAurCustody, ownedAurCustodyBaseline } from "../services/aurCustody.js";
import { aurMonitorState, runAurMonitor, acknowledgeAurMonitorAlert } from "../services/aurMonitor.js";
import { AuditArchiveError } from "../services/auditEvidenceFileStore.js";
const router = Router();
const empty = z.object({}).strict();
function failed(res: import("express").Response, error: unknown) {
  res.status(error instanceof AuditArchiveError ? error.status : 503).json({
    error: error instanceof AuditArchiveError ? error.message : "Receipt custody or monitoring is unavailable. No successful custody or verification was inferred.",
  });
}
router.get("/custody", requireAuth, requireAdmin, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try { res.json(ListAurCustodyResponse.parse(await listAurCustody(getUserEmail(req)!))); } catch (error) { failed(res, error); }
});
router.post("/custody", requireAuth, requireAdmin, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (!empty.safeParse(req.body ?? {}).success) { res.status(400).json({ error: "Custody scope is assigned by the server." }); return; }
  try { res.status(201).json(RetainAurCustodyResponse.parse(await retainAurCustody(getUserEmail(req)!))); } catch (error) { failed(res, error); }
});
router.get("/custody/:id/bundle", requireAuth, requireAdmin, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const parsed = DownloadAurCustodyParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid snapshot ID." }); return; }
  try {
    const bytes = await readOwnedAurCustody(getUserEmail(req)!, parsed.data.id);
    res.set("Content-Disposition", 'attachment; filename="gp-aur-retained-bundle.json"');
    res.type("application/json").send(bytes);
  } catch (error) { failed(res, error); }
});
router.get("/custody/:id/baseline", requireAuth, requireAdmin, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const parsed = DownloadAurCustodyParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid snapshot ID." }); return; }
  try { res.json(GetAurCustodyBaselineResponse.parse(await ownedAurCustodyBaseline(getUserEmail(req)!, parsed.data.id))); } catch (error) { failed(res, error); }
});
router.get("/monitor", requireAuth, requireAdmin, async (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  try { res.json(GetAurMonitorResponse.parse(await aurMonitorState())); } catch (error) { failed(res, error); }
});
router.post("/monitor/run", requireAuth, requireAdmin, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (!empty.safeParse(req.body ?? {}).success) { res.status(400).json({ error: "A monitor request cannot replace the protected baseline." }); return; }
  try { res.json(RunAurMonitorResponse.parse(await runAurMonitor())); } catch (error) { failed(res, error); }
});
router.post("/monitor/alerts/:id/acknowledge", requireAuth, requireAdmin, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const id = AcknowledgeAurMonitorAlertParams.safeParse(req.params);
  const body = AcknowledgeAurMonitorAlertBody.strict().safeParse(req.body);
  if (!id.success || !body.success || body.data.note.trim().length < 10) { res.status(400).json({ error: "A valid alert and a 10–1000 character acknowledgement note are required." }); return; }
  try { res.json(AcknowledgeAurMonitorAlertResponse.parse(await acknowledgeAurMonitorAlert(id.data.id, getUserEmail(req)!, body.data.note.trim()))); }
  catch (error) { failed(res, error); }
});
export default router;
