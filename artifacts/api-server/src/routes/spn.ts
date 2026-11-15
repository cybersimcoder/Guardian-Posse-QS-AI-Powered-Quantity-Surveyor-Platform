import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SPN — Sovereign Platform Network API
 * GP-#1633–#1642
 *
 * Routes:
 *   POST /spn/discover     — SPNDI-CR → SPNMR-CR enrollment handshake
 *   GET  /spn/nodes        — list registered mesh nodes
 *   POST /spn/heartbeat    — SPNHB-CR liveness attestation
 *   GET  /spn/registry     — full SPN chain registry (admin)
 */

import { Router } from "express";
import crypto from "crypto";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

// ── Ensure tables exist ────────────────────────────────────────────────────────
async function ensureTables() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS spn_nodes (
      id            SERIAL PRIMARY KEY,
      mesh_id       TEXT NOT NULL,
      site_id       TEXT NOT NULL UNIQUE,
      mesh_node_id  TEXT NOT NULL UNIQUE,
      spndi_cr      TEXT NOT NULL,
      spnmr_cr      TEXT NOT NULL,
      domain_hash   TEXT NOT NULL,
      mesh_pub_key  TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'ACTIVE',
      missed_hb     INT  NOT NULL DEFAULT 0,
      enrolled_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_hb_at    TIMESTAMPTZ
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS spn_heartbeats (
      id           SERIAL PRIMARY KEY,
      site_id      TEXT NOT NULL,
      mesh_node_id TEXT NOT NULL,
      spnhb_cr     TEXT NOT NULL,
      epoch        BIGINT NOT NULL,
      nonce        TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}
if (!CLOUD_PILOT_BUILD) ensureTables().catch(console.error);

function sha256(data: string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}
function hmac(key: string, data: string): string {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}

// ── POST /spn/discover — SPNDI-CR → SPNMR-CR enrollment ───────────────────────
router.post("/discover", requireAuth, async (req, res) => {
  try {
    await ensureTables();
    const { meshId, siteId, supportedReceipts, vgssdCr } = req.body as {
      meshId: string;
      siteId: string;
      supportedReceipts?: string[];
      vgssdCr?: string;
    };

    if (!meshId || !siteId) {
      return res.status(400).json({ error: "meshId and siteId required" });
    }

    const ts = new Date().toISOString();
    const epoch = Date.now();
    const meshPubKey = sha256(`pubkey:${siteId}:${epoch}`);

    // GP-#1633 — SPNDI-CR
    const domainHash = sha256(
      JSON.stringify(supportedReceipts ?? ["CRTA-CR", "MIA-CR", "IAR-CR", "ACL-CR"]) +
      `:${meshPubKey}:${siteId}:${epoch}`
    );
    const spndiCr = sha256(`SPNDI:${domainHash}:${meshId}:${epoch}`);

    // GP-#1634 — SPNMR-CR (coordinator co-signature)
    const meshNodeId = `node-${sha256(`${siteId}:${meshId}`).slice(0, 16)}`;
    const coordKey = sha256(`coord:${meshId}:${process.env.SESSION_SECRET ?? "spn-coord-key"}`);
    const spnmrCr = hmac(coordKey, `${spndiCr}:${meshNodeId}:${ts}`);

    // GP-#1635 — SPNPR-CR (self-route: initial routing table entry)
    const routeMetric = { hopCount: 0, latencyMs: 0, attestedBy: meshNodeId };
    const spnprCr = sha256(`SPNPR:${meshNodeId}:${meshNodeId}:${JSON.stringify(routeMetric)}:${epoch}`);

    // GP-#1636 — SPNCW-CR (codeword routing — includes VGSSD-CR if provided)
    const parentReceipt = vgssdCr ?? "VGSSD-CR:not-provided";
    const spncwCr = sha256(`SPNCW:${parentReceipt}:${meshNodeId}:${epoch}`);

    // GP-#1637 — SPNHB-CR (initial heartbeat)
    const nonce = sha256(`hb-nonce:${meshNodeId}:${epoch}`).slice(0, 8);
    const spnhbCr = sha256(`SPNHB:${meshNodeId}:${epoch}:${nonce}`);

    // GP-#1638 — SPNRC-CR (self-path certificate)
    const spnrcCr = sha256(`SPNRC:${spnprCr}:1:${meshNodeId}`);

    // GP-#1639 — SPNFC-CR (federation stub — single-org for now)
    const spnfcCr = sha256(`SPNFC:${spnmrCr}:${meshId}:single-org`);

    // GP-#1640 — SPNRL-CR (relay wrapper for self-announcement)
    const spnrlCr = sha256(`SPNRL:${spnmrCr}:${spnrcCr}:${epoch}`);

    // GP-#1641 — SPNGF-CR
    const kSpn = hmac(spndiCr, `${meshId}:${ts}`);
    const heads = [spnmrCr, spnprCr, spncwCr, spnhbCr, spnrcCr, spnfcCr, spnrlCr].join(":");
    const spngfCr = hmac(kSpn, heads);

    // GP-#1642 — SPNSD-CR (embeds VGSSD-CR transitively)
    const meshRoot = sha256(`mesh-root:${meshId}:${epoch}`);
    const spnsdCr = sha256(`${spngfCr}:${parentReceipt}:${meshRoot}:1`);

    // Persist node
    await db.execute(sql`
      INSERT INTO spn_nodes (mesh_id, site_id, mesh_node_id, spndi_cr, spnmr_cr,
        domain_hash, mesh_pub_key, last_hb_at)
      VALUES (${meshId},${siteId},${meshNodeId},${spndiCr},${spnmrCr},${domainHash},${meshPubKey},NOW())
      ON CONFLICT (site_id) DO UPDATE SET
        spndi_cr=EXCLUDED.spndi_cr, spnmr_cr=EXCLUDED.spnmr_cr,
        status='ACTIVE', missed_hb=0, last_hb_at=NOW()
    `);

    return res.json({
      ok: true,
      meshNodeId,
      chainId: spnsdCr.slice(0, 16),
      receipts: {
        "SPNDI-CR (GP-#1633)": spndiCr,
        "SPNMR-CR (GP-#1634)": spnmrCr,
        "SPNPR-CR (GP-#1635)": spnprCr,
        "SPNCW-CR (GP-#1636)": spncwCr,
        "SPNHB-CR (GP-#1637)": spnhbCr,
        "SPNRC-CR (GP-#1638)": spnrcCr,
        "SPNFC-CR (GP-#1639)": spnfcCr,
        "SPNRL-CR (GP-#1640)": spnrlCr,
        "SPNGF-CR (GP-#1641)": spngfCr,
        "SPNSD-CR (GP-#1642)": spnsdCr,
      },
      vgsBinding: { parentReceipt, transitiveBinding: "Ω₁–Ω₄ via VGSSD-CR" },
      ts,
    });
  } catch (err) {
    console.error("[SPN discover]", err);
    return res.status(500).json({ error: "Mesh discovery failed" });
  }
});

// ── GET /spn/nodes — list active mesh nodes ────────────────────────────────────
router.get("/nodes", requireAuth, async (_req, res) => {
  try {
    await ensureTables();
    const result = await db.execute(sql`
      SELECT site_id, mesh_node_id, mesh_id, status, missed_hb, enrolled_at, last_hb_at
      FROM spn_nodes ORDER BY enrolled_at DESC LIMIT 100
    `);
    const rows = result.rows ?? [];
    return res.json({ nodes: rows, count: rows.length });
  } catch (err) {
    console.error("[SPN nodes]", err);
    return res.status(500).json({ error: "Failed to fetch nodes" });
  }
});

// ── POST /spn/heartbeat — SPNHB-CR liveness attestation ───────────────────────
router.post("/heartbeat", requireAuth, async (req, res) => {
  try {
    await ensureTables();
    const { siteId } = req.body as { siteId: string };
    if (!siteId) return res.status(400).json({ error: "siteId required" });

    const epoch = Date.now();
    const nonce = sha256(`hb:${siteId}:${epoch}`).slice(0, 8);
    const spnhbCr = sha256(`SPNHB:${siteId}:${epoch}:${nonce}`);

    await db.execute(sql`
      UPDATE spn_nodes SET last_hb_at=NOW(), missed_hb=0, status='ACTIVE'
      WHERE site_id=${siteId}
    `);
    await db.execute(sql`
      INSERT INTO spn_heartbeats (site_id, mesh_node_id, spnhb_cr, epoch, nonce)
      SELECT site_id, mesh_node_id, ${spnhbCr}, ${epoch}, ${nonce}
      FROM spn_nodes WHERE site_id=${siteId}
    `);

    return res.json({ ok: true, "SPNHB-CR": spnhbCr, epoch });
  } catch (err) {
    console.error("[SPN heartbeat]", err);
    return res.status(500).json({ error: "Heartbeat failed" });
  }
});

// ── GET /spn/registry — admin: full SPN chain registry ────────────────────────
router.get("/registry", requireSuperAdmin, async (_req, res) => {
  try {
    await ensureTables();
    const [nodes, hb] = await Promise.all([
      db.execute(sql`SELECT * FROM spn_nodes ORDER BY enrolled_at DESC LIMIT 200`),
      db.execute(sql`SELECT * FROM spn_heartbeats ORDER BY created_at DESC LIMIT 100`),
    ]);
    return res.json({ nodes: nodes.rows ?? [], heartbeats: hb.rows ?? [] });
  } catch (err) {
    console.error("[SPN registry]", err);
    return res.status(500).json({ error: "Failed to fetch registry" });
  }
});

export default router;
