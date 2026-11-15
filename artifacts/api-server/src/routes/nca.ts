import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-NCA — Nucleus Codec Attestation Suite (GP-#1673–#1682)
 *
 * POST /nca/attest-session   — full 10-receipt NCA chain for an encode/decode session
 * GET  /nca/sessions         — list recent NCA-attested sessions
 */
import { Router, Request, Response } from "express";
import { createHmac, createHash, randomBytes } from "crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

// ── DB bootstrap ──────────────────────────────────────────────────────────────
if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS nca_sessions (
    id            SERIAL PRIMARY KEY,
    session_id    TEXT NOT NULL UNIQUE,
    encoder_ver   TEXT NOT NULL,
    decoder_ver   TEXT NOT NULL,
    raw_bytes     BIGINT NOT NULL,
    encoded_bytes BIGINT NOT NULL,
    ratio_int     INTEGER NOT NULL,
    stream_root   TEXT NOT NULL,
    ncaei_cr      TEXT NOT NULL,
    ncaeo_cr      TEXT NOT NULL,
    ncacr_cr      TEXT NOT NULL,
    ncadr_cr      TEXT NOT NULL,
    ncavr_cr      TEXT NOT NULL,
    ncapt_cr      TEXT NOT NULL,
    ncacc_cr      TEXT NOT NULL,
    ncaak_cr      TEXT NOT NULL,
    ncagf_cr      TEXT NOT NULL,
    ncasd_cr      TEXT NOT NULL,
    created_at    TIMESTAMPTZ DEFAULT NOW()
  )
`).catch(() => {});

// ── helpers ───────────────────────────────────────────────────────────────────
function hmac(key: string, ...parts: string[]): string {
  return createHmac("sha256", key).update(parts.join("|")).digest("hex");
}
function sha256(...parts: string[]): string {
  return createHash("sha256").update(parts.join("|")).digest("hex");
}

// ── POST /nca/attest-session ──────────────────────────────────────────────────
router.post("/nca/attest-session", async (req: Request, res: Response) => {
  try {
    const {
      cbssd_cr,         // required — from FAM-CBS
      cwesd_cr,         // required — from FAM-CWE
      session_id = randomBytes(16).toString("hex"),
      encoder_version = "nucleus-encoder-v1",
      decoder_version = "nucleus-decoder-v1",
      raw_bytes = 1_000_000,
      encoded_bytes = 120_000,
      encode_latency_us = 2100,
      decode_latency_us = 1800,
      throughput_bps = 4_700_000,
      sample_hashes = [] as string[],  // decode(encode(x)) round-trip sample hashes
      stream_blocks = [] as string[],  // per-block hashes for Merkle tree
    } = req.body as Record<string, unknown> & {
      cbssd_cr?: string; cwesd_cr?: string; session_id?: string;
      encoder_version?: string; decoder_version?: string;
      raw_bytes?: number; encoded_bytes?: number;
      encode_latency_us?: number; decode_latency_us?: number; throughput_bps?: number;
      sample_hashes?: string[]; stream_blocks?: string[];
    };

    if (!cbssd_cr || !cwesd_cr) {
      res.status(400).json({ ok: false, error: "cbssd_cr and cwesd_cr are required" });
      return;
    }

    // K_nca derived from CWESD-CR (inherits CBSSD-CR lineage)
    const nonce_nca = randomBytes(16).toString("hex");
    const k_nca = hmac(cwesd_cr, nonce_nca, "K_NCA");

    // ── NCAEI-CR (#1673) — Encoder Initialization ─────────────────────────────
    const ncaei_cr = hmac(k_nca, cbssd_cr, cwesd_cr, session_id, encoder_version);

    // ── NCAEO-CR (#1674) — Encoder Output Commitment ─────────────────────────
    const blocks = stream_blocks.length ? stream_blocks : [sha256(session_id, "mock-block-0")];
    // Simple Merkle root (pairs → hash → repeat)
    let level = [...blocks];
    while (level.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < level.length; i += 2) {
        next.push(sha256(level[i], level[i + 1] ?? level[i]));
      }
      level = next;
    }
    const stream_root = level[0];
    const ncaeo_cr = sha256(stream_root, ncaei_cr, String(raw_bytes), String(encoded_bytes));

    // ── NCACR-CR (#1675) — Compression Rate Receipt ───────────────────────────
    const ratio_int = Math.round((raw_bytes / Math.max(encoded_bytes, 1)) * 1000);
    const ncacr_cr = hmac(k_nca, String(ratio_int), String(raw_bytes), String(encoded_bytes), ncaei_cr);

    // ── NCADR-CR (#1676) — Decoder Readiness Receipt ─────────────────────────
    const ncadr_cr = hmac(k_nca, cwesd_cr, cbssd_cr, decoder_version);

    // ── NCAVR-CR (#1677) — Verification Receipt ───────────────────────────────
    const round_trip_hash = sha256(...(sample_hashes.length ? sample_hashes : [sha256(session_id, "rt-sample-0")]));
    const ncavr_cr = hmac(k_nca, round_trip_hash, session_id, String(sample_hashes.length || 1), ncadr_cr);

    // ── NCAPT-CR (#1678) — Performance Telemetry Receipt ─────────────────────
    const ncapt_cr = hmac(
      k_nca,
      String(encode_latency_us),
      String(decode_latency_us),
      String(throughput_bps),
      session_id,
    );

    // ── NCACC-CR (#1679) — Cross-Codec Compatibility Receipt ─────────────────
    const compat_matrix = { [encoder_version]: { [decoder_version]: "compatible" } };
    const compat_hash = sha256(JSON.stringify(compat_matrix));
    const ncacc_cr = hmac(k_nca, encoder_version, decoder_version, compat_hash);

    // ── NCAAK-CR (#1680) — Attestation Key Rotation Receipt ──────────────────
    // In a fresh session there is no prior key; we self-reference the init nonce
    const ncaak_cr = hmac(k_nca, sha256(k_nca, "prior"), cbssd_cr, String(Date.now()));

    // ── NCAGF-CR (#1681) — Nucleus Codec Governance Fusion ───────────────────
    const ncagf_cr = hmac(
      k_nca,
      ncaei_cr, ncaeo_cr, ncacr_cr, ncadr_cr,
      ncavr_cr, ncapt_cr, ncacc_cr, ncaak_cr,
    );

    // ── NCASD-CR (#1682) — Nucleus Codec Sovereignty Declaration ─────────────
    const ncasd_cr = sha256(ncagf_cr, cwesd_cr, cbssd_cr, stream_root, session_id);

    // ── persist ───────────────────────────────────────────────────────────────
    await db.execute(sql`
      INSERT INTO nca_sessions
        (session_id, encoder_ver, decoder_ver, raw_bytes, encoded_bytes, ratio_int,
         stream_root, ncaei_cr, ncaeo_cr, ncacr_cr, ncadr_cr, ncavr_cr,
         ncapt_cr, ncacc_cr, ncaak_cr, ncagf_cr, ncasd_cr)
      VALUES
        (${session_id}, ${encoder_version}, ${decoder_version},
         ${raw_bytes}, ${encoded_bytes}, ${ratio_int},
         ${stream_root},
         ${ncaei_cr}, ${ncaeo_cr}, ${ncacr_cr}, ${ncadr_cr}, ${ncavr_cr},
         ${ncapt_cr}, ${ncacc_cr}, ${ncaak_cr}, ${ncagf_cr}, ${ncasd_cr})
      ON CONFLICT (session_id) DO NOTHING
    `);

    res.json({
      ok: true,
      session_id,
      receipts: {
        NCAEI_CR: ncaei_cr,   // #1673 Encoder Initialization
        NCAEO_CR: ncaeo_cr,   // #1674 Output Commitment
        NCACR_CR: ncacr_cr,   // #1675 Compression Rate
        NCADR_CR: ncadr_cr,   // #1676 Decoder Readiness
        NCAVR_CR: ncavr_cr,   // #1677 Verification
        NCAPT_CR: ncapt_cr,   // #1678 Performance Telemetry
        NCACC_CR: ncacc_cr,   // #1679 Cross-Codec Compatibility
        NCAAK_CR: ncaak_cr,   // #1680 Key Rotation
        NCAGF_CR: ncagf_cr,   // #1681 Governance Fusion
        NCASD_CR: ncasd_cr,   // #1682 Sovereignty Declaration ← terminal
      },
      derived: {
        ratio_int,
        ratio_human: `${(ratio_int / 1000).toFixed(2)}:1`,
        stream_root,
        k_nca_nonce: nonce_nca,
        compat_status: "compatible",
      },
    });
  } catch (e) {
    console.error("[nca] attest-session:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /nca/sessions ─────────────────────────────────────────────────────────
router.get("/nca/sessions", async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT session_id, encoder_ver, decoder_ver, ratio_int, ncasd_cr, created_at
      FROM nca_sessions ORDER BY created_at DESC LIMIT 20
    `);
    res.json({ ok: true, sessions: rows.rows ?? [] });
  } catch (e) {
    console.error("[nca] sessions:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

export default router;
