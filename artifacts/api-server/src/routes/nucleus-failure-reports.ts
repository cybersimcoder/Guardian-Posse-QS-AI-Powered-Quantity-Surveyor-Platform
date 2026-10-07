import { Router } from "express";
import { requireNucleusCodecAccess } from "../middleware/offlineNucleusAuth.js";
import { failureObservation, failureOwner, listFailures, makeFailureDocument, retainFailure } from "../services/nucleusFailureReports.js";

const router = Router();
router.use("/nucleus/failure-reports", requireNucleusCodecAccess, (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});
router.get("/nucleus/failure-reports", async (req, res) => {
  const owner = failureOwner(req);
  if (!owner) { res.status(401).json({ error: "report_owner_required" }); return; }
  try { res.json({ reports: await listFailures(owner) }); }
  catch { res.status(503).json({ error: "failure_report_store_unavailable" }); }
});
router.post("/nucleus/failure-reports", async (req, res) => {
  const owner = failureOwner(req);
  if (!owner) { res.status(401).json({ error: "report_owner_required" }); return; }
  const parsed = failureObservation.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "invalid_failure_observation" }); return; }
  try {
    res.status(201).json(await retainFailure(owner, makeFailureDocument(parsed.data, "BROWSER_OBSERVATION")));
  } catch (error) {
    res.status(error instanceof Error && error.message === "failure_report_conflict" ? 409 : 503)
      .json({ error: "failure_report_retention_unconfirmed" });
  }
});
export default router;
