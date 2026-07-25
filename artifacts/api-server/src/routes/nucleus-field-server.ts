/**
 * Nucleus Field Server Control Routes
 *
 * GP-#1135 (NFSC — Nucleus Field Server Control)
 * GP-#1137 (NECB — Nucleus Embedded Codec Bridge)
 * GP-#1139 (NSAD — Nucleus Super Admin Delegation)
 *
 * Admin-gated browser-initiated lifecycle control for the Nucleus Codec
 * field servers. When external VPS nodes (NUCLEUS_ENCODER_URL /
 * NUCLEUS_DECODER_URL) are unreachable, an admin can activate the
 * embedded in-process codec so the dashboard shows green and encode/decode
 * operations continue with full CRTA receipt governance.
 *
 * Routes:
 *   POST  /nucleus/field-server/start   — activate embedded encoder + decoder
 *   POST  /nucleus/field-server/stop    — deactivate embedded mode
 *   GET   /nucleus/field-server/state   — runtime state (admin polling)
 */
import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { embeddedCodec } from "../lib/embeddedCodec.js";

const router = Router();

// ── POST /nucleus/field-server/start ─────────────────────────────────────────

router.post(
  "/nucleus/field-server/start",
  requireAuth,
  requireAdmin,
  (_req: Request, res: Response) => {
    embeddedCodec.active    = true;
    embeddedCodec.encoderUp = true;
    embeddedCodec.decoderUp = true;
    embeddedCodec.startedAt = new Date().toISOString();

    const receiptId = `NFSC-START-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    embeddedCodec.lastReceiptId = receiptId;

    console.log(
      `[nucleus-field-server] Embedded codec activated · nodeId=${embeddedCodec.nodeId} · receipt=${receiptId}`,
    );

    res.json({
      ok:        true,
      receipt:   receiptId,
      nodeId:    embeddedCodec.nodeId,
      startedAt: embeddedCodec.startedAt,
      mode:      "embedded",
      message:   "Embedded encoder + decoder active. CRTA chain running.",
    });
  },
);

// ── POST /nucleus/field-server/stop ──────────────────────────────────────────

router.post(
  "/nucleus/field-server/stop",
  requireAuth,
  requireAdmin,
  (_req: Request, res: Response) => {
    const wasActive = embeddedCodec.active;
    embeddedCodec.active    = false;
    embeddedCodec.encoderUp = false;
    embeddedCodec.decoderUp = false;
    embeddedCodec.startedAt = null;

    const receiptId = `NFSC-STOP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    embeddedCodec.lastReceiptId = receiptId;

    console.log(
      `[nucleus-field-server] Embedded codec deactivated · wasActive=${wasActive} · receipt=${receiptId}`,
    );

    res.json({
      ok:      true,
      receipt: receiptId,
      ts:      new Date().toISOString(),
      message: "Embedded encoder + decoder stopped.",
    });
  },
);

// ── GET /nucleus/field-server/state ──────────────────────────────────────────

router.get(
  "/nucleus/field-server/state",
  requireAuth,
  requireAdmin,
  (_req: Request, res: Response) => {
    res.json({
      ok:            true,
      active:        embeddedCodec.active,
      encoderUp:     embeddedCodec.encoderUp,
      decoderUp:     embeddedCodec.decoderUp,
      blocksEncoded: embeddedCodec.blocksEncoded,
      blocksDecoded: embeddedCodec.blocksDecoded,
      chainDepth:    embeddedCodec.chainDepth,
      startedAt:     embeddedCodec.startedAt,
      lastReceiptId: embeddedCodec.lastReceiptId,
      nodeId:        embeddedCodec.nodeId,
    });
  },
);

export default router;
