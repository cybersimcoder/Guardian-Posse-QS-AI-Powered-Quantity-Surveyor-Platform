/**
 * Routes: PCM-CVI Quantum-Safe Receipt (QSR)
 * POST /api/qsr/sign       — sign a CRTA tag with ML-DSA-65
 * POST /api/qsr/verify     — verify ML-DSA-65 sig on a stored receipt
 * GET  /api/qsr/chain      — fetch QSR chain (admin)
 * GET  /api/qsr/stats      — signing stats (admin)
 * GET  /api/qsr/keygen     — generate fresh ML-DSA-65 keypair (admin)
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireApiKey, requireAdmin } from "../middleware/security.js";
import {
  signQsr,
  verifyQsrSig,
  getQsrChain,
  getQsrStats,
  generateQsrKeypair,
} from "../services/qsrReceipt.js";

const router: IRouter = Router();

const SignSchema = z.object({
  crtaTag:  z.string().min(16, "crtaTag must be at least 16 chars"),
  purpose:  z.string().min(1),
  sourceId: z.string().optional(),
});

// POST /api/qsr/sign — api-key gated (VCG, inference agents, etc. call this)
router.post("/sign", requireApiKey, async (req, res) => {
  const parsed = SignSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }
  const receipt = await signQsr(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record QSR receipt" });
  }
  return res.status(201).json({
    receiptId: receipt.id,
    qsrSerial: receipt.qsrSerial,
    qsrTag:    receipt.qsrTag,
    mlDsaPublicKeyHash: receipt.mlDsaPublicKeyHash,
    keyed:     receipt.keyed,
    issuedAt:  receipt.issuedAt,
    note: receipt.keyed
      ? "ML-DSA-65 (FIPS 204) signature sealed — quantum-harvest resistant"
      : "Dormant-until-keyed: set QSR_SECRET_KEY + QSR_PUBLIC_KEY to activate ML-DSA-65 signing",
  });
});

// POST /api/qsr/verify
router.post("/verify", requireAdmin, async (req, res) => {
  const schema = z.object({
    receiptId:    z.number().int().positive(),
    publicKeyHex: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }
  const result = await verifyQsrSig(parsed.data.receiptId, parsed.data.publicKeyHex);
  return res.json({ receiptId: parsed.data.receiptId, ...result });
});

// GET /api/qsr/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getQsrChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/qsr/stats
router.get("/stats", requireAdmin, async (_req, res) => {
  const stats = await getQsrStats();
  return res.json(stats);
});

// GET /api/qsr/keygen
router.get("/keygen", requireAdmin, (_req, res) => {
  const kp = generateQsrKeypair();
  return res.json({
    ...kp,
    note: "Set QSR_SECRET_KEY=<secretKeyHex> and QSR_PUBLIC_KEY=<publicKeyHex> in env to activate ML-DSA-65 signing.",
  });
});

export default router;
