import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * grc-relay.ts — FAM-GRC Cross-Site Relay + Compliance Brief Endpoints
 * GP-#2370–#2372 · Patent Pending GRC-CR · Filed 2026-08-15
 *
 * Routes:
 *   POST /grc/relay/inbound        — receive compressed payload from gpcybersecurity.com
 *   POST /grc/relay/encode         — compress + seal any payload for outbound relay
 *   POST /grc/relay/decode         — decode + verify a received compressed payload
 *   GET  /grc/status               — codec health + CPS stats
 *   GET  /grc/compliance-brief/:id — fetch stored compliance brief (decompress + verify)
 *   POST /grc/compress             — compress arbitrary data for storage (FAM-CPP)
 */

import { Router, type Request, type Response } from "express";
import { requireAuth } from "../middleware/security.js";
import { pool } from "@workspace/db";
import { grcEncode, grcDecode, cpsScore } from "../middleware/grcCodec.js";
import { cpCompress, cpDecompress, cpBriefEnvelope } from "../lib/nucleusCompress.js";
import { nc2Encode } from "../lib/embeddedCodec.js";

const router = Router();

// ── Bootstrap: grc_relay_log table ──────────────────────────────────────────
if (!CLOUD_PILOT_BUILD) pool.query(`
  CREATE TABLE IF NOT EXISTS grc_relay_log (
    id              SERIAL PRIMARY KEY,
    direction       TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
    source_system   TEXT NOT NULL DEFAULT 'unknown',
    data_type       TEXT NOT NULL DEFAULT 'generic',
    original_bytes  INT,
    compressed_bytes INT,
    cps             INT,
    seal_tag        TEXT NOT NULL,
    receipt_id      TEXT,
    verified        BOOLEAN NOT NULL DEFAULT FALSE,
    error           TEXT,
    relayed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS grc_compressed_store (
    id                SERIAL PRIMARY KEY,
    ref_type          TEXT NOT NULL,
    ref_id            TEXT NOT NULL,
    compressed_payload TEXT NOT NULL,
    seal_tag          TEXT NOT NULL,
    original_bytes    INT,
    compressed_bytes  INT,
    cps               INT,
    receipt_id        TEXT,
    algorithm         TEXT NOT NULL DEFAULT 'nc2-lz77-v2',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS grc_store_ref_idx ON grc_compressed_store(ref_type, ref_id);
`).then(() => console.log("[GRC] tables ready")).catch((e: unknown) => console.warn("[GRC] table init:", e));

// ── POST /grc/relay/inbound ──────────────────────────────────────────────────
// Called by gpcybersecurity.com to push compressed SSP/SAR/IR data to guardian-qs
router.post("/grc/relay/inbound", requireAuth, async (req: Request, res: Response) => {
  const { compressed, sealTag, sourceSystem = "gpcybersecurity.com", dataType = "generic" } =
    req.body as {
      compressed: string; sealTag: string;
      sourceSystem?: string; dataType?: string;
    };

  if (!compressed || !sealTag) {
    res.status(400).json({ ok: false, error: "compressed and sealTag required" });
    return;
  }

  const result = grcDecode(compressed, sealTag);

  await pool.query(
    `INSERT INTO grc_relay_log (direction, source_system, data_type, cps, seal_tag, receipt_id, verified, error)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    ["inbound", sourceSystem, dataType, null, sealTag, result.receiptId ?? null, result.ok, result.error ?? null]
  );

  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error, patent: "FAM-GRC GP-#2370" });
    return;
  }

  res.json({
    ok:         true,
    verified:   true,
    data:       result.data,
    receiptId:  result.receiptId,
    sourceSystem,
    dataType,
    patent:     "FAM-GRC GP-#2370 GRC-CR",
    note:       "Nucleus decompressed + CRTA seal verified. Payload is cryptographically intact.",
  });
});

// ── POST /grc/relay/encode ───────────────────────────────────────────────────
// Compress + seal any payload for outbound relay to gpcybersecurity.com
router.post("/grc/relay/encode", requireAuth, async (req: Request, res: Response) => {
  const { data, dataType = "generic" } = req.body as { data: unknown; dataType?: string };
  if (data === undefined) {
    res.status(400).json({ ok: false, error: "data required" });
    return;
  }

  const encoded = grcEncode(data);

  await pool.query(
    `INSERT INTO grc_relay_log (direction, data_type, original_bytes, compressed_bytes, cps, seal_tag, receipt_id, verified)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    ["outbound", dataType, encoded.originalBytes, encoded.compressedBytes, encoded.cps, encoded.sealTag, encoded.receiptId, true]
  );

  res.json({
    ok:             true,
    compressed:     encoded.compressed,
    sealTag:        encoded.sealTag,
    receiptId:      encoded.receiptId,
    originalBytes:  encoded.originalBytes,
    compressedBytes: encoded.compressedBytes,
    cps:            encoded.cps,
    dataType,
    instructions:   "Send compressed + sealTag to receiving endpoint. Include X-GP-GRC: <sealTag> header or body field.",
    patent:         "FAM-GRC GP-#2370 GRC-CR",
  });
});

// ── POST /grc/relay/decode ───────────────────────────────────────────────────
router.post("/grc/relay/decode", requireAuth, async (req: Request, res: Response) => {
  const { compressed, sealTag } = req.body as { compressed: string; sealTag: string };
  if (!compressed || !sealTag) {
    res.status(400).json({ ok: false, error: "compressed and sealTag required" });
    return;
  }
  const result = grcDecode(compressed, sealTag);
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, verified: true, data: result.data, receiptId: result.receiptId, patent: "FAM-GRC GP-#2370" });
});

// ── POST /grc/compress ───────────────────────────────────────────────────────
// FAM-CPP: compress any data for DB storage, return compressed row fields
router.post("/grc/compress", requireAuth, async (req: Request, res: Response) => {
  const { data, refType, refId } = req.body as { data: unknown; refType?: string; refId?: string };
  if (data === undefined) {
    res.status(400).json({ ok: false, error: "data required" });
    return;
  }

  const row = cpCompress(data);

  if (refType && refId) {
    await pool.query(
      `INSERT INTO grc_compressed_store (ref_type, ref_id, compressed_payload, seal_tag, original_bytes, compressed_bytes, cps, receipt_id, algorithm)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT DO NOTHING`,
      [refType, refId, row.compressedPayload, row.sealTag, row.originalBytes, row.compressedBytes, row.cps, row.receiptId, row.algorithm]
    );
  }

  res.json({
    ok:               true,
    compressedPayload: row.compressedPayload,
    sealTag:          row.sealTag,
    originalBytes:    row.originalBytes,
    compressedBytes:  row.compressedBytes,
    cps:              row.cps,
    receiptId:        row.receiptId,
    algorithm:        row.algorithm,
    refType,
    refId,
    patent:           "FAM-CPP GP-#2373 CPP-CR",
    note:             "Store compressedPayload + sealTag. On read: decompress = verify.",
  });
});

// ── GET /grc/compliance-brief/:refType/:refId ────────────────────────────────
// FAM-CPP: fetch a stored compressed compliance artifact, decompress + verify = human readable
router.get("/grc/compliance-brief/:refType/:refId", requireAuth, async (req: Request, res: Response) => {
  const { refType, refId } = req.params;
  const row = await pool.query<{
    compressed_payload: string; seal_tag: string; cps: number;
    receipt_id: string; original_bytes: number; compressed_bytes: number;
  }>(
    `SELECT compressed_payload, seal_tag, cps, receipt_id, original_bytes, compressed_bytes
     FROM grc_compressed_store WHERE ref_type=$1 AND ref_id=$2 ORDER BY id DESC LIMIT 1`,
    [refType, refId]
  );
  if (!row.rows.length) {
    res.status(404).json({ ok: false, error: `No compressed artifact found for ${refType}/${refId}` });
    return;
  }
  const r = row.rows[0];
  const result = cpDecompress(r.compressed_payload, r.seal_tag);
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error, verified: result.verified });
    return;
  }
  res.json(cpBriefEnvelope(result.data, {
    sealTag:   r.seal_tag,
    cps:       r.cps,
    receiptId: r.receipt_id,
    decodeMs:  result.decodeMs ?? 0,
    source:    `${refType}/${refId}`,
  }));
});

// ── GET /grc/status ──────────────────────────────────────────────────────────
router.get("/grc/status", requireAuth, async (_req: Request, res: Response) => {
  const [relayStats, storeStats] = await Promise.all([
    pool.query<{ direction: string; cnt: string; avg_cps: string }>(
      `SELECT direction, COUNT(*) cnt, ROUND(AVG(cps)) avg_cps FROM grc_relay_log GROUP BY direction`
    ),
    pool.query<{ cnt: string; avg_cps: string; avg_ratio: string }>(
      `SELECT COUNT(*) cnt, ROUND(AVG(cps)) avg_cps,
       ROUND(AVG(CASE WHEN original_bytes>0 THEN compressed_bytes::FLOAT/original_bytes ELSE NULL END)*100) avg_ratio
       FROM grc_compressed_store`
    ),
  ]);

  // Quick live codec probe
  const probe = nc2Encode("GP Route Codec status probe — FAM-GRC GP-#2370");
  const liveCps = cpsScore(probe.originalBytes, probe.compressedBytes);

  res.json({
    ok: true,
    liveCodec: { cps: liveCps, mode: probe.mode, ratio: probe.ratio },
    relay:    relayStats.rows,
    store:    storeStats.rows[0] ?? { cnt: "0", avg_cps: null, avg_ratio: null },
    patent:   "FAM-GRC GP-#2370 GRC-CR · FAM-CPP GP-#2373 CPP-CR",
  });
});

// ── GET /grc/relay-log ───────────────────────────────────────────────────────
router.get("/grc/relay-log", requireAuth, async (req: Request, res: Response) => {
  const limit = Math.min(100, parseInt((req.query["limit"] as string) ?? "25", 10));
  const rows = await pool.query(
    `SELECT * FROM grc_relay_log ORDER BY id DESC LIMIT $1`, [limit]
  );
  res.json({ ok: true, log: rows.rows, patent: "FAM-GRC GP-#2370" });
});

export default router;
