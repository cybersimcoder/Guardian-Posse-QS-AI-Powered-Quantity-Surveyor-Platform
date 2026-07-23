/**
 * OT (Operational Technology) SCADA Command Authorization Gate
 * ─────────────────────────────────────────────────────────────────────────────
 * POST /api/ot/authorize  — command authorization webhook (API-key gated)
 * GET  /api/ot/receipts   — SCART audit trail (protected)
 * GET  /api/ot/verify/:serial — public receipt verifier (no auth)
 * GET  /api/ot/policy     — current gate policy config (protected)
 *
 * NERC CIP-007 / IEC 62443-3-3 SR 2.1 / NIST SP 800-82 Rev.3
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireApiKey, requireAuth } from "../middleware/security";
import { authorizeCommand, getScartChain, getScartStats, getOtPolicy, verifyScartReceipt } from "../services/otReceipt";

const router: IRouter = Router();

const PURDUE_ZONES = ["L0", "L1", "L2", "L3", "L4"] as const;

const commandSchema = z.object({
  commandId:   z.string().min(1).max(128),
  deviceId:    z.string().min(1).max(128),
  commandType: z.string().min(1).max(64),
  targetZone:  z.enum(PURDUE_ZONES),
  sourceZone:  z.enum(PURDUE_ZONES),
  operatorId:  z.string().min(1).max(128),
  systemId:    z.string().min(1).max(256),
  value:       z.string().max(64).optional(),
});

// ── POST /api/ot/authorize ────────────────────────────────────────────────────
// SCADA DCS/HMI calls this before forwarding any command to a field device.
// API-key gated (x-api-key header). Returns authorized/denied + SCART receipt.
router.post("/ot/authorize", requireApiKey, async (req, res) => {
  const parsed = commandSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid command input", issues: parsed.error.issues });
    return;
  }

  const receipt = await authorizeCommand(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to authorize command" });
    return;
  }

  res.status(receipt.authorized ? 200 : 403).json({
    authorized: receipt.authorized,
    verdict: receipt.verdict,
    receiptId: receipt.id,
    scartSerial: receipt.scartSerial,
    scartTag: receipt.scartTag,
    keyed: receipt.keyed,
    gates: {
      zone:      { passed: receipt.zonePassed,       reason: receipt.zoneReason       },
      interlock: { passed: receipt.interlockPassed,   reason: receipt.interlockReason  },
      provenance:{ passed: receipt.provenancePassed,  reason: receipt.provenanceReason },
    },
    issuedAt: receipt.issuedAt,
  });
});

// ── GET /api/ot/receipts ──────────────────────────────────────────────────────
router.get("/ot/receipts", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const [chain, stats] = await Promise.all([getScartChain(limit), getScartStats()]);
  res.json({ chain, stats, count: chain.length });
});

// ── GET /api/ot/verify/:serial ────────────────────────────────────────────────
// Public verifier — no auth required.
router.get("/ot/verify/:serial", async (req, res) => {
  const serial = Number(req.params.serial);
  if (!Number.isInteger(serial) || serial < 1) {
    res.status(400).json({ error: "serial must be a positive integer" });
    return;
  }
  const result = await verifyScartReceipt(serial);
  if (!result.found) {
    res.status(404).json({ error: `SCART-${serial} not found` });
    return;
  }
  res.json(result);
});

// ── GET /api/ot/policy ────────────────────────────────────────────────────────
router.get("/ot/policy", requireAuth, async (_req, res) => {
  res.json(getOtPolicy());
});

export default router;
