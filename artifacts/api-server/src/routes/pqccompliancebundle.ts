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
  loadAndVerifyPqcbChain,
  verifyPqcbReceipt,
  generatePqcbKeypair,
} from "../services/pqcComplianceBundle.js";
import {
  verifyPqcbAnchor,
  writePqcbAnchor,
} from "../services/pqcComplianceBundleAnchor.js";

const router: IRouter = Router();

// A caller must select an observation-age policy. Omitting it intentionally
// returns policy-unconfigured, never an implicit fresh/ready verdict.
const AnchorAgeQuery = z.object({
  maxAnchorAgeSeconds: z.coerce.number().int().positive().max(31_536_000).optional(),
});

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
router.get("/chain", requireAdmin, async (req, res) => {
  const parsed = AnchorAgeQuery.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid anchor-age policy", issues: parsed.error.issues });
  const chain = await getPqcbChain(100);
  const verification = await loadAndVerifyPqcbChain();
  const anchor = await verifyPqcbAnchor(undefined, {
    maxAgeMs: parsed.data.maxAnchorAgeSeconds === undefined ? undefined : parsed.data.maxAnchorAgeSeconds * 1000,
  });
  return res.json({ chain, count: chain.length, verification, anchor });
});

router.post("/chain/anchor", requireAdmin, async (_req, res) => {
  try {
    const anchor = await writePqcbAnchor();
    return res.status(201).json({
      anchor,
      note: "Anchor strength depends on PQCB_ANCHOR_DIR being operator-controlled append-only/WORM storage.",
    });
  } catch (err: any) {
    return res.status(409).json({ error: err?.message ?? "PQCB chain cannot be anchored" });
  }
});

router.get("/chain/anchor", requireAdmin, async (req, res) => {
  const parsed = AnchorAgeQuery.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid anchor-age policy", issues: parsed.error.issues });
  return res.json(await verifyPqcbAnchor(undefined, {
    maxAgeMs: parsed.data.maxAnchorAgeSeconds === undefined ? undefined : parsed.data.maxAnchorAgeSeconds * 1000,
  }));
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
