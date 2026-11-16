import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
// phn.ts — FAM-PHN Personal Hub Networking Stack (GP-#2010–#2019)
//
// Your own hardware on the Pi Chain. Every network interface, WireGuard tunnel,
// firewall rule, bandwidth window, and packet-inspection event is receipted.
//
// Endpoints:
//   POST /phn/posture      — field hub submits PHNX-CR posture; requireAuth
//   GET  /phn/posture      — latest posture for the authenticated user
//   GET  /phn/posture/all  — super-admin: all hub postures
//
// Receipt chain sealed in PHNX-CR:
//   PHNI → WGAT → HNFW → MNAT → PQTL → HBWL → HSID → HNRL → HPSI → PHNX

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "crypto";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";

const router = Router();

// ── Bootstrap ─────────────────────────────────────────────────────────────────
if (!CLOUD_PILOT_BUILD) db.execute(sql`
  CREATE TABLE IF NOT EXISTS phn_posture (
    id                  SERIAL PRIMARY KEY,
    hub_id              TEXT NOT NULL,
    owner_email         TEXT NOT NULL DEFAULT '',
    -- individual receipt tags (truncated to 16 chars for storage)
    phni_tag            TEXT,
    wgat_tag            TEXT,
    hnfw_tag            TEXT,
    mnat_tag            TEXT,
    pqtl_tag            TEXT,
    hbwl_tag            TEXT,
    hsid_tag            TEXT,
    hnrl_tag            TEXT,
    hpsi_tag            TEXT,
    phnx_tag            TEXT,
    -- posture metrics
    active_tunnels      INTEGER NOT NULL DEFAULT 0,
    firewall_rule_hash  TEXT NOT NULL DEFAULT '',
    pq_session_count    INTEGER NOT NULL DEFAULT 0,
    hw_identity_match   BOOLEAN NOT NULL DEFAULT true,
    dpi_alerts          INTEGER NOT NULL DEFAULT 0,
    -- summary posture: green | amber | red
    posture             TEXT NOT NULL DEFAULT 'green',
    -- full payload for audit
    payload             JSONB NOT NULL DEFAULT '{}',
    received_at         TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`).then(() =>
  db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_phn_posture_hub_email
      ON phn_posture (owner_email, received_at DESC)
  `)
).then(() => {
  console.log("[DB] tables ready: phn_posture");
}).catch((e: unknown) => {
  console.error("[DB] phn setup failed:", e);
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function phnxReceipt(hubId: string, payload: Record<string, unknown>): string {
  const data = [
    hubId,
    String(payload.phniTag ?? ""),
    String(payload.wgatTag ?? ""),
    String(payload.hnfwTag ?? ""),
    String(payload.mnatTag ?? ""),
    String(payload.pqtlTag ?? ""),
    String(payload.hbwlTag ?? ""),
    String(payload.hsidTag ?? ""),
    String(payload.hnrlTag ?? ""),
    String(payload.hpsiTag ?? ""),
    String(payload.activeTunnels ?? 0),
    String(payload.firewallRuleHash ?? ""),
    String(payload.pqSessionCount ?? 0),
    String(payload.hwIdentityMatch ?? true),
    String(payload.dpiAlerts ?? 0),
    String(Date.now()),
  ].join("|");
  return createHash("sha256").update(data).digest("hex").slice(0, 32);
}

function derivePosture(payload: Record<string, unknown>): "green" | "amber" | "red" {
  const hwMatch = payload.hwIdentityMatch !== false;
  const dpiAlerts = Number(payload.dpiAlerts ?? 0);
  const activeTunnels = Number(payload.activeTunnels ?? 0);
  if (!hwMatch || dpiAlerts >= 5) return "red";
  if (dpiAlerts >= 1 || activeTunnels === 0) return "amber";
  return "green";
}

// ── POST /phn/posture ─────────────────────────────────────────────────────────
// Field hub submits its PHNX-CR posture bundle. Called every ~5 minutes by the
// gp-phn-agent systemd service running on the hub Pi.
router.post("/phn/posture", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim(); // eslint-disable-line @typescript-eslint/no-explicit-any

    const body = req.body as {
      hubId?: string;
      activeTunnels?: number;
      firewallRuleHash?: string;
      pqSessionCount?: number;
      hwIdentityMatch?: boolean;
      dpiAlerts?: number;
      phniTag?: string; wgatTag?: string; hnfwTag?: string;
      mnatTag?: string; pqtlTag?: string; hbwlTag?: string;
      hsidTag?: string; hnrlTag?: string; hpsiTag?: string;
      prevTag?: string;
    };

    const hubId = (body.hubId ?? email).trim();
    if (!hubId) {
      res.status(400).json({ ok: false, error: "hubId required" });
      return;
    }

    const posture = derivePosture(body as Record<string, unknown>);
    const phnxTag = phnxReceipt(hubId, body as Record<string, unknown>);

    await db.execute(sql`
      INSERT INTO phn_posture (
        hub_id, owner_email,
        phni_tag, wgat_tag, hnfw_tag, mnat_tag, pqtl_tag,
        hbwl_tag, hsid_tag, hnrl_tag, hpsi_tag, phnx_tag,
        active_tunnels, firewall_rule_hash, pq_session_count,
        hw_identity_match, dpi_alerts, posture, payload
      ) VALUES (
        ${hubId}, ${email},
        ${body.phniTag ?? null}, ${body.wgatTag ?? null},
        ${body.hnfwTag ?? null}, ${body.mnatTag ?? null},
        ${body.pqtlTag ?? null}, ${body.hbwlTag ?? null},
        ${body.hsidTag ?? null}, ${body.hnrlTag ?? null},
        ${body.hpsiTag ?? null}, ${phnxTag},
        ${body.activeTunnels ?? 0},
        ${body.firewallRuleHash ?? ""},
        ${body.pqSessionCount ?? 0},
        ${body.hwIdentityMatch !== false},
        ${body.dpiAlerts ?? 0},
        ${posture},
        ${JSON.stringify(body)}::jsonb
      )
    `);

    res.json({
      ok: true,
      phnxTag,
      posture,
      receipt: `PHNX-CR · ${hubId} · ${new Date().toISOString()}`,
    });
  } catch (err) {
    console.error("[PHN] posture submit failed:", err);
    res.status(500).json({ ok: false, error: "posture submit failed" });
  }
});

// ── GET /phn/posture ──────────────────────────────────────────────────────────
// Returns the latest PHNX-CR posture for the authenticated user.
router.get("/phn/posture", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim(); // eslint-disable-line @typescript-eslint/no-explicit-any

    const rows = await db.execute(sql`
      SELECT hub_id, active_tunnels, firewall_rule_hash, pq_session_count,
             hw_identity_match, dpi_alerts, posture, phnx_tag, received_at
      FROM phn_posture
      WHERE owner_email = ${email}
      ORDER BY received_at DESC
      LIMIT 1
    `);

    if (!rows.rows.length) {
      res.json({ ok: true, posture: null });
      return;
    }

    const row = rows.rows[0] as Record<string, unknown>;
    res.json({
      ok: true,
      posture: {
        hubId: row.hub_id,
        activeTunnels: row.active_tunnels,
        firewallRuleHash: row.firewall_rule_hash,
        pqSessionCount: row.pq_session_count,
        hwIdentityMatch: row.hw_identity_match,
        dpiAlerts: row.dpi_alerts,
        status: row.posture,
        phnxTag: row.phnx_tag,
        receivedAt: row.received_at,
      },
    });
  } catch (err) {
    console.error("[PHN] posture fetch failed:", err);
    res.status(500).json({ ok: false, error: "posture fetch failed" });
  }
});

// ── GET /phn/posture/all ──────────────────────────────────────────────────────
// Super-admin: all hub postures (most recent per hub).
router.get("/phn/posture/all", requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT DISTINCT ON (hub_id)
        hub_id, owner_email, active_tunnels, firewall_rule_hash,
        pq_session_count, hw_identity_match, dpi_alerts,
        posture, phnx_tag, received_at
      FROM phn_posture
      ORDER BY hub_id, received_at DESC
    `);

    res.json({ ok: true, hubs: rows.rows });
  } catch (err) {
    console.error("[PHN] posture/all failed:", err);
    res.status(500).json({ ok: false, error: "fetch failed" });
  }
});

export default router;
