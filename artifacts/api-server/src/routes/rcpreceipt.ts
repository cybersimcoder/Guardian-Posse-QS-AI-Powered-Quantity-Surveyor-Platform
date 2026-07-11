/**
 * Routes: PCM-LXXX Cross-Protocol Bridge Receipt (RCP)
 * POST /api/rcp-receipt        — bridge rtosPCM FAM-T + FAM-U chain heads
 * GET  /api/rcp-receipt/chain  — fetch RCP chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordRcpReceipt, getRcpChain } from "../services/rcpReceipt.js";

const router: IRouter = Router();

const HexTag = z.string().regex(/^[0-9a-f]{64}$/, "must be hex sha256 or HMAC tag");

const RcpSchema = z.object({
  stcChainHead: HexTag,
  wecChainHead: HexTag,
  rhaChainHead: HexTag,
  protocolManifest: z.record(z.string(), z.string()),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = RcpSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordRcpReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record RCP receipt" });
  return res.status(201).json({
    receipt,
    message: `RCP bridged: FAM-T(stc=${parsed.data.stcChainHead.slice(0, 8)}…, wec=${parsed.data.wecChainHead.slice(0, 8)}…) + FAM-U(rha=${parsed.data.rhaChainHead.slice(0, 8)}…) bridgeHash=${receipt.bridgeHash.slice(0, 12)}… (RCP-${receipt.rcpSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getRcpChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
