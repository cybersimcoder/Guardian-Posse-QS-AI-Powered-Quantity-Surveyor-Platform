/**
 * Route: POST /api/rcr-receipt       — seal a QS calculator run (PCM-XCVIII)
 * Route: GET  /api/rcr-receipt/chain — latest RCR chain (admin)
 * Route: GET  /api/rcr-receipt/head  — chain head (admin)
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordRcrRun, getRcrChain, getRcrChainHead } from "../services/rcrReceipt";

const router: IRouter = Router();

const RcrRunSchema = z.object({
  calcId:              z.string().min(1).max(120),
  calcVersion:         z.string().min(1).max(32).default("1.0.0"),
  inputHash:           z.string().regex(/^[0-9a-f]{64}$/, "inputHash must be 64-char sha256 hex"),
  outputHash:          z.string().regex(/^[0-9a-f]{64}$/, "outputHash must be 64-char sha256 hex"),
  regulationCitation:  z.string().min(1).max(256),
  userId:              z.string().min(1).max(256),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = RcrRunSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid RCR input", issues: parsed.error.issues });
    return;
  }
  try {
    const result = await recordRcrRun(parsed.data);
    res.json({ ok: true, receipt: result });
  } catch (err) {
    console.error("[rcr-receipt] record failed:", err);
    res.status(500).json({ error: "RCR record failed" });
  }
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try {
    res.json({ chain: await getRcrChain(limit) });
  } catch (err) {
    console.error("[rcr-receipt] chain query failed:", err);
    res.status(500).json({ error: "chain query failed" });
  }
});

router.get("/head", requireAdmin, async (_req, res) => {
  try {
    res.json({ head: await getRcrChainHead() });
  } catch (err) {
    console.error("[rcr-receipt] head query failed:", err);
    res.status(500).json({ error: "head query failed" });
  }
});

export default router;
