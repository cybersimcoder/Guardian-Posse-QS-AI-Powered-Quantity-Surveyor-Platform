/**
 * Routes: FAM-AD Legal Engine Compliance Chain Receipts (PCM-CIII, PCM-CIV, PCM-CV)
 *
 * POST /api/legal-chain/lecr          — seal engine config at deployment (requireAdmin)
 * GET  /api/legal-chain/lecr/chain    — LECR chain
 * POST /api/legal-chain/rcfr          — seal regulatory corpus version (requireAdmin)
 * GET  /api/legal-chain/rcfr/chain    — RCFR chain
 * POST /api/legal-chain/aqir          — seal per-run quorum config (requireAdmin)
 * GET  /api/legal-chain/aqir/chain    — AQIR chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import {
  recordLecrRun, getLecrChain,
  recordRcfrRun, getRcfrChain,
  recordAqirRun, getAqirChain,
} from "../services/lecrReceipt";

const router: IRouter = Router();
const HEX64 = /^[0-9a-f]{64}$/;

// ── LECR ──────────────────────────────────────────────────────────────────────

const LecrSchema = z.object({
  modelId:              z.string().min(1).max(256),
  promptHash:           z.string().regex(HEX64, "promptHash must be 64-char sha256 hex"),
  tempThreshold:        z.string().min(1).max(64),
  calibrationParamHash: z.string().regex(HEX64, "calibrationParamHash must be 64-char sha256 hex"),
  engineVersion:        z.string().min(1).max(64),
  deployedAt:           z.string().min(1).max(64),
});

router.post("/lecr", requireAdmin, async (req, res) => {
  const parsed = LecrSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid LECR input", issues: parsed.error.issues }); return; }
  try { res.json({ ok: true, receipt: await recordLecrRun(parsed.data) }); }
  catch (err) { console.error("[lecr] record failed:", err); res.status(500).json({ error: "LECR record failed" }); }
});

router.get("/lecr/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try { res.json({ chain: await getLecrChain(limit) }); }
  catch (err) { console.error("[lecr] chain failed:", err); res.status(500).json({ error: "chain query failed" }); }
});

// ── RCFR ──────────────────────────────────────────────────────────────────────

const RcfrSchema = z.object({
  corpusId:      z.string().min(1).max(256),
  corpusVersion: z.string().min(1).max(64),
  rulesHash:     z.string().regex(HEX64, "rulesHash must be 64-char sha256 hex"),
  effectiveDate: z.string().min(1).max(64),
  jurisdiction:  z.string().min(1).max(128),
});

router.post("/rcfr", requireAdmin, async (req, res) => {
  const parsed = RcfrSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid RCFR input", issues: parsed.error.issues }); return; }
  try { res.json({ ok: true, receipt: await recordRcfrRun(parsed.data) }); }
  catch (err) { console.error("[rcfr] record failed:", err); res.status(500).json({ error: "RCFR record failed" }); }
});

router.get("/rcfr/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try { res.json({ chain: await getRcfrChain(limit) }); }
  catch (err) { console.error("[rcfr] chain failed:", err); res.status(500).json({ error: "chain query failed" }); }
});

// ── AQIR ──────────────────────────────────────────────────────────────────────

const AqirSchema = z.object({
  runId:           z.string().min(1).max(256),
  agentCount:      z.number().int().min(1).max(64),
  kappaThreshold:  z.string().min(1).max(32),
  outlierCutoff:   z.string().min(1).max(32),
  quorumAlgorithm: z.string().min(1).max(128),
  quorumResult:    z.enum(["pass", "fail", "abstain"]),
});

router.post("/aqir", requireAdmin, async (req, res) => {
  const parsed = AqirSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid AQIR input", issues: parsed.error.issues }); return; }
  try { res.json({ ok: true, receipt: await recordAqirRun(parsed.data) }); }
  catch (err) { console.error("[aqir] record failed:", err); res.status(500).json({ error: "AQIR record failed" }); }
});

router.get("/aqir/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try { res.json({ chain: await getAqirChain(limit) }); }
  catch (err) { console.error("[aqir] chain failed:", err); res.status(500).json({ error: "chain query failed" }); }
});

export default router;
