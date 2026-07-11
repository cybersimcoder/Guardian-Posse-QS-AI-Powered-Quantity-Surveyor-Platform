/**
 * Routes: PCM-LXVIII RTOS PQC Key-Encapsulation Receipt (RPKER)
 * POST /api/rtos-pqc-kem        — run ML-KEM-768 + bind to RTOS task context
 * GET  /api/rtos-pqc-kem/chain  — fetch RPKER chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import {
  recordRtosPqcKem,
  getRpkerChain,
  runMlKemRoundTrip,
} from "../services/rtosPqcKem.js";

const router: IRouter = Router();

const RpkerSchema = z.object({
  taskId: z.string().min(1).max(128),
  rtcrChainHead: z.string().length(64, "Must be a 64-char sha256 hex string"),
});

// POST /api/rtos-pqc-kem
router.post("/", requireAdmin, async (req, res) => {
  const parsed = RpkerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const receipt = await recordRtosPqcKem(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record RTOS PQC KEM receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `RPKER-${receipt.rpkerSerial}: task=${parsed.data.taskId} KEM=ML-KEM-768 nonce=${receipt.kemNonce.slice(0, 8)}… sharedSecretHash=${receipt.sharedSecretHash.slice(0, 8)}…`,
  });
});

// GET /api/rtos-pqc-kem/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getRpkerChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/rtos-pqc-kem/demo
router.get("/demo", requireAdmin, async (_req, res) => {
  const result = await runMlKemRoundTrip();
  return res.json({
    ...result,
    note: "Ephemeral ML-KEM-768 round-trip. sharedSecretHash = sha256(sharedSecret). roundTripOk = decaps recovers same shared secret as encaps.",
  });
});

export default router;
