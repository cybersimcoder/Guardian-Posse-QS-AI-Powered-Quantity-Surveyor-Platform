/**
 * Routes: FAM-AC Talent Scout Recruiting Chain Receipts (PCM-CI, PCM-CII)
 *
 * POST /api/recruiting-chain/rccr          — seal a candidate pipeline event (requireAdmin)
 * GET  /api/recruiting-chain/rccr/chain    — RCCR chain
 * POST /api/recruiting-chain/sir           — seal a sequence launch (requireAdmin)
 * GET  /api/recruiting-chain/sir/chain     — SIR chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import {
  recordRccrRun, getRccrChain,
  recordSirRun, getSirChain,
} from "../services/rccrReceipt";

const router: IRouter = Router();

const RCCR_EVENT_TYPES = [
  "outreach_sent", "reply_received", "interview_scheduled",
  "interview_completed", "offer_extended", "hired", "declined",
] as const;

// ── RCCR ──────────────────────────────────────────────────────────────────────

const RccrSchema = z.object({
  candidateId:     z.string().min(1).max(256),
  sequenceId:      z.string().min(1).max(256),
  scoutId:         z.string().min(1).max(256),
  eventType:       z.enum(RCCR_EVENT_TYPES),
  eventHash:       z.string().regex(/^[0-9a-f]{64}$/, "eventHash must be 64-char sha256 hex"),
  eventTimestamp:  z.string().min(1).max(64),
});

router.post("/rccr", requireAdmin, async (req, res) => {
  const parsed = RccrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid RCCR input", issues: parsed.error.issues });
    return;
  }
  try {
    const result = await recordRccrRun(parsed.data);
    res.json({ ok: true, receipt: result });
  } catch (err) {
    console.error("[rccr-receipt] record failed:", err);
    res.status(500).json({ error: "RCCR record failed" });
  }
});

router.get("/rccr/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try {
    res.json({ chain: await getRccrChain(limit) });
  } catch (err) {
    console.error("[rccr] chain query failed:", err);
    res.status(500).json({ error: "chain query failed" });
  }
});

// ── SIR ───────────────────────────────────────────────────────────────────────

const SirSchema = z.object({
  sequenceId:      z.string().min(1).max(256),
  scoutId:         z.string().min(1).max(256),
  configHash:      z.string().regex(/^[0-9a-f]{64}$/, "configHash must be 64-char sha256 hex"),
  launchTimestamp: z.string().min(1).max(64),
  targetVertical:  z.string().min(1).max(128),
});

router.post("/sir", requireAdmin, async (req, res) => {
  const parsed = SirSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid SIR input", issues: parsed.error.issues });
    return;
  }
  try {
    const result = await recordSirRun(parsed.data);
    res.json({ ok: true, receipt: result });
  } catch (err) {
    console.error("[sir-receipt] record failed:", err);
    res.status(500).json({ error: "SIR record failed" });
  }
});

router.get("/sir/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try {
    res.json({ chain: await getSirChain(limit) });
  } catch (err) {
    console.error("[sir] chain query failed:", err);
    res.status(500).json({ error: "chain query failed" });
  }
});

export default router;
