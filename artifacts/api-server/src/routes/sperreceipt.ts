/**
 * Routes: FAM-AB Site Photo + Video Evidence Receipts (PCM-XCIX, PCM-C)
 *
 * POST /api/sper-receipt          — seal a site photo (requireAdmin)
 * GET  /api/sper-receipt/chain    — SPER chain
 * POST /api/ssvr-receipt          — seal a video survey session (requireAdmin)
 * GET  /api/ssvr-receipt/chain    — SSVR chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import {
  recordSperRun, getSperChain,
  recordSsvrRun, getSsvrChain,
} from "../services/sperReceipt";

const router: IRouter = Router();

// ── SPER ──────────────────────────────────────────────────────────────────────

const SperSchema = z.object({
  deviceId:         z.string().min(1).max(256),
  imagePhash:       z.string().min(1).max(128),
  imageSha256:      z.string().regex(/^[0-9a-f]{64}$/, "imageSha256 must be 64-char sha256 hex"),
  surveyPlanRef:    z.string().min(1).max(256),
  captureTimestamp: z.string().min(1).max(64),
  geoTag:           z.string().min(1).max(128),
});

router.post("/sper", requireAdmin, async (req, res) => {
  const parsed = SperSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid SPER input", issues: parsed.error.issues });
    return;
  }
  try {
    const result = await recordSperRun(parsed.data);
    res.json({ ok: true, receipt: result });
  } catch (err) {
    console.error("[sper-receipt] record failed:", err);
    res.status(500).json({ error: "SPER record failed" });
  }
});

router.get("/sper/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try {
    res.json({ chain: await getSperChain(limit) });
  } catch (err) {
    console.error("[sper-receipt] chain query failed:", err);
    res.status(500).json({ error: "chain query failed" });
  }
});

// ── SSVR ──────────────────────────────────────────────────────────────────────

const SsvrSchema = z.object({
  deviceId:         z.string().min(1).max(256),
  sessionStart:     z.string().min(1).max(64),
  sessionEnd:       z.string().min(1).max(64),
  framesMerkleRoot: z.string().regex(/^[0-9a-f]{64}$/, "framesMerkleRoot must be 64-char hex"),
  frameCount:       z.number().int().min(0),
  surveyZoneId:     z.string().min(1).max(256),
});

router.post("/ssvr", requireAdmin, async (req, res) => {
  const parsed = SsvrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid SSVR input", issues: parsed.error.issues });
    return;
  }
  try {
    const result = await recordSsvrRun(parsed.data);
    res.json({ ok: true, receipt: result });
  } catch (err) {
    console.error("[ssvr-receipt] record failed:", err);
    res.status(500).json({ error: "SSVR record failed" });
  }
});

router.get("/ssvr/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try {
    res.json({ chain: await getSsvrChain(limit) });
  } catch (err) {
    console.error("[ssvr-receipt] chain query failed:", err);
    res.status(500).json({ error: "chain query failed" });
  }
});

export default router;
