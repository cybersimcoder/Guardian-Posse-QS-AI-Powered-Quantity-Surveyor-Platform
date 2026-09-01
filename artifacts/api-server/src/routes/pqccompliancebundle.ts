/**
 * Routes: PCM-LXV PQC-Signed Compliance Bundle Receipt (PQCB)
 * POST /api/pqc-compliance-bundle        — seal a CB chain head with ML-DSA-65
 * GET  /api/pqc-compliance-bundle/chain  — fetch PQCB chain
 * POST /api/pqc-compliance-bundle/verify — verify ML-DSA sig on a receipt
 * GET  /api/pqc-compliance-bundle/keygen — generate a fresh ML-DSA-65 keypair
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordPqcComplianceBundle,
  getPqcbChain,
  verifyPqcbReceipt,
  generatePqcbKeypair,
} from "../services/pqcComplianceBundle.js";

const router: IRouter = Router();

const PqcbSchema = z.object({
  modelId: z.string().min(1),
  cbChainHead: z.string().length(64, "Must be a 64-char sha256 hex string"),
  bundleDigest: z.string().length(64, "Must be a 64-char sha256 hex string"),
});

// POST /api/pqc-compliance-bundle
router.post("/", requireAdmin, async (req, res) => {
  const parsed = PqcbSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const receipt = await recordPqcComplianceBundle(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record PQC compliance bundle receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `PQCB sealed: model=${parsed.data.modelId} cbChainHead=${parsed.data.cbChainHead.slice(0, 8)}… (PQCB-${receipt.pqcbSerial})`,
  });
});

// GET /api/pqc-compliance-bundle/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getPqcbChain(100);
  return res.json({ chain, count: chain.length });
});

// POST /api/pqc-compliance-bundle/verify
router.post("/verify", requireAdmin, async (req, res) => {
  const schema = z.object({
    receiptId: z.number().int().positive(),
    publicKeyHex: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const chain = await getPqcbChain(1000);
  const receipt = chain.find((r) => r.id === parsed.data.receiptId);
  if (!receipt) {
    return res.status(404).json({ error: "Receipt not found" });
  }

  const verification = verifyPqcbReceipt(receipt, parsed.data.publicKeyHex);
  return res.json({
    receiptId: parsed.data.receiptId,
    pqcbSerial: receipt.pqcbSerial,
    ...verification,
  });
});

// GET /api/pqc-compliance-bundle/keygen
router.get("/keygen", requireAdmin, (_req, res) => {
  const keypair = generatePqcbKeypair();
  return res.json({
    ...keypair,
    note: "Store secretKeyHex as PQCB_SECRET_KEY and publicKeyHex as PQCB_PUBLIC_KEY env vars.",
  });
});

export default router;
