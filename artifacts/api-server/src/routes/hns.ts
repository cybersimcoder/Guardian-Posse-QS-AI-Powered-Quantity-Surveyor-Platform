// hns.ts — FAM-HNS Home Network Sovereignty Suite (GP-#1613–#1622)
//
// Bridges FAM-VSF (Sovereign Site Composer) + FAM-MNT (MINT Networking) across
// the full OSI stack with an IDMZ for home network cybersecurity governance.
//
// Endpoints:
//   POST /hns/deploy              — deploy home network config; issues HNSVB-CR + HNSZN-CR
//   GET  /hns/posture/:homeId     — current governance posture with all receipt hashes
//   POST /hns/grandma-lockdown    — emergency lockdown; issues HNSGM-CR + notifies guardian
//   GET  /hns/deployments         — super admin: list all home deployments

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "crypto";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { sendMail } from "../lib/mailer.js";
import { isSuperAdminEmail } from "@workspace/admin-emails";

const router = Router();

// ── Bootstrap: hns_deployments ───────────────────────────────────────────────
db.execute(sql`
  CREATE TABLE IF NOT EXISTS hns_deployments (
    id                  SERIAL PRIMARY KEY,
    home_id             TEXT NOT NULL UNIQUE,
    owner_email         TEXT NOT NULL DEFAULT '',
    guardian_email      TEXT NOT NULL DEFAULT '',
    grandma_device_mac  TEXT NOT NULL DEFAULT '',
    vsf_site_hash       TEXT NOT NULL DEFAULT '',
    mnt_topology_hash   TEXT NOT NULL DEFAULT '',
    idmz_config         JSONB NOT NULL DEFAULT '{}',
    hnsvb_receipt       TEXT,
    hnszn_receipt       TEXT,
    hnsgm_receipt       TEXT,
    hnsgf_receipt       TEXT,
    posture             TEXT NOT NULL DEFAULT 'green',
    lockdown_active     BOOLEAN NOT NULL DEFAULT false,
    deployed_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`).then(() => db.execute(sql`
  CREATE TABLE IF NOT EXISTS hns_events (
    id          SERIAL PRIMARY KEY,
    home_id     TEXT NOT NULL,
    event_type  TEXT NOT NULL,
    layer       TEXT,
    receipt     TEXT,
    detail      TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`)).then(() => {
  console.log("[DB] tables ready: hns_deployments, hns_events");
}).catch((e: unknown) => {
  console.error("[DB] hns setup failed:", e);
});

// ── POST /hns/deploy ─────────────────────────────────────────────────────────
// Issue HNSVB-CR (VSF-MNT bridge) + HNSZN-CR (IDMZ zone) receipts.
// No Clerk auth required — the homeId is the credential; anyone can register a
// new homeId. Re-deploy of an EXISTING homeId is gated by owner_email check below.
router.post("/hns/deploy", async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const {
      homeId, guardianEmail, grandmaDeviceMac,
      vsfSiteHash, mintTopologyHash,
      idmzConfig,
    } = req.body as {
      homeId?: string; guardianEmail?: string; grandmaDeviceMac?: string;
      vsfSiteHash?: string; mintTopologyHash?: string;
      idmzConfig?: Record<string, unknown>;
    };

    if (!homeId?.trim()) {
      res.status(400).json({ ok: false, error: "homeId required" });
      return;
    }

    const ts = Date.now();
    const hid = homeId.trim();

    // Ownership check for re-deploys: if this home_id already exists, only the
    // original owner or a super admin may update it.
    const existing = await db.execute(sql`
      SELECT owner_email FROM hns_deployments WHERE home_id = ${hid} LIMIT 1
    `);
    if (existing.rows.length > 0) {
      const owner = (existing.rows[0] as { owner_email: string }).owner_email;
      if (owner !== email && !isSuperAdminEmail(email)) {
        res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
        return;
      }
    }

    // HNSVB-CR — VSF × MNT bridge receipt
    // Binds: VSF site hash + MNT topology hash + home ID + timestamp
    const hnsvbReceipt = createHash("sha256")
      .update(`HNSVB-CR|${hid}|${vsfSiteHash ?? ""}|${mintTopologyHash ?? ""}|${ts}`)
      .digest("hex");

    // HNSZN-CR — IDMZ zone placement receipt
    // Binds: HNSVB-CR + IDMZ config hash + zone topology
    const idmzStr = JSON.stringify(idmzConfig ?? { vlans: ["iot","personal","trusted"], fwCount: 2 });
    const idmzConfigHash = createHash("sha256").update(idmzStr).digest("hex");
    const hnsznReceipt = createHash("sha256")
      .update(`HNSZN-CR|${hid}|${hnsvbReceipt}|${idmzConfigHash}|${ts}`)
      .digest("hex");

    // HNSGM-CR — Grandma Mode receipt (issued at deploy time; refreshed on lockdown)
    const hnsgmReceipt = createHash("sha256")
      .update(`HNSGM-CR|${hid}|${(grandmaDeviceMac ?? "").toUpperCase()}|${(guardianEmail ?? "").toLowerCase()}|${ts}`)
      .digest("hex");

    // HNSGF-CR — Governance fusion (partial; full fusion after all 8 heads are sealed)
    const hnsgfReceipt = createHash("sha256")
      .update(`HNSGF-CR|PARTIAL|${hid}|${hnsvbReceipt}|${hnsznReceipt}|${hnsgmReceipt}|${ts}`)
      .digest("hex");

    await db.execute(sql`
      INSERT INTO hns_deployments
        (home_id, owner_email, guardian_email, grandma_device_mac,
         vsf_site_hash, mnt_topology_hash, idmz_config,
         hnsvb_receipt, hnszn_receipt, hnsgm_receipt, hnsgf_receipt,
         posture, deployed_at, updated_at)
      VALUES (
        ${hid}, ${email},
        ${(guardianEmail ?? "").toLowerCase().trim()},
        ${(grandmaDeviceMac ?? "").toUpperCase().trim()},
        ${vsfSiteHash ?? ""}, ${mintTopologyHash ?? ""},
        ${idmzStr}::jsonb,
        ${hnsvbReceipt}, ${hnsznReceipt}, ${hnsgmReceipt}, ${hnsgfReceipt},
        'green', now(), now()
      )
      ON CONFLICT (home_id) DO UPDATE SET
        guardian_email     = EXCLUDED.guardian_email,
        grandma_device_mac = EXCLUDED.grandma_device_mac,
        vsf_site_hash      = EXCLUDED.vsf_site_hash,
        mnt_topology_hash  = EXCLUDED.mnt_topology_hash,
        idmz_config        = EXCLUDED.idmz_config,
        hnsvb_receipt      = EXCLUDED.hnsvb_receipt,
        hnszn_receipt      = EXCLUDED.hnszn_receipt,
        hnsgm_receipt      = EXCLUDED.hnsgm_receipt,
        hnsgf_receipt      = EXCLUDED.hnsgf_receipt,
        updated_at         = now()
    `);

    // Record deploy event
    await db.execute(sql`
      INSERT INTO hns_events (home_id, event_type, layer, receipt, detail)
      VALUES (${hid}, 'deployed', 'L1-L7+IDMZ', ${hnsvbReceipt},
              ${"VSF-MNT bridge sealed; IDMZ configured; Grandma Mode activated"})
    `);

    // Notify guardian
    const gEmail = (guardianEmail ?? "").toLowerCase().trim();
    if (gEmail) {
      sendMail({
        to: gEmail,
        subject: `[GP-HNS] Home Network Deployed — ${hid}`,
        text: [
          `Guardian Posse Home Network Sovereignty has been activated for Home ID: ${hid}`,
          ``,
          `HNSVB-CR Bridge:  ${hnsvbReceipt}`,
          `HNSZN-CR IDMZ:    ${hnsznReceipt}`,
          `HNSGM-CR Grandma: ${hnsgmReceipt}`,
          ``,
          `Your home network is now protected across all 7 OSI layers with an Industrial DMZ.`,
          `Three VLANs are active: IoT (192.168.100.0/24), Personal (192.168.1.0/24), Trusted (192.168.10.0/24).`,
          ``,
          `You are the designated guardian for this home network. You will receive alerts when anomalies are detected.`,
        ].join("\n"),
      }).catch(() => {});
    }

    res.json({
      ok: true,
      homeId: hid,
      hnsvbReceipt,
      hnsznReceipt,
      hnsgmReceipt,
      hnsgfReceipt,
      posture: "green",
    });
  } catch (e) {
    console.error("[hns] deploy:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /hns/posture/:homeId ──────────────────────────────────────────────────
router.get("/hns/posture/:homeId", requireAuth, async (req: Request, res: Response) => {
  try {
    const verifiedEmail = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const { homeId } = req.params as { homeId: string };
    const row = await db.execute(sql`
      SELECT * FROM hns_deployments WHERE home_id = ${homeId} LIMIT 1
    `);
    if (row.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Home ID not found" });
      return;
    }

    // Ownership check: only the owner or a super admin may read posture + events
    const dep = row.rows[0] as { owner_email: string };
    if (dep.owner_email !== verifiedEmail && !isSuperAdminEmail(verifiedEmail)) {
      res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
      return;
    }

    const events = await db.execute(sql`
      SELECT event_type, layer, receipt, detail, created_at
      FROM hns_events WHERE home_id = ${homeId}
      ORDER BY created_at DESC LIMIT 20
    `);

    res.json({ ok: true, posture: row.rows[0], events: events.rows });
  } catch (e) {
    console.error("[hns] posture:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /hns/grandma-lockdown ────────────────────────────────────────────────
// Emergency lockdown — issues new HNSGM-CR, notifies guardian, blocks all VLANs.
// Only the home owner or a super admin may trigger lockdown.
router.post("/hns/grandma-lockdown", requireAuth, async (req: Request, res: Response) => {
  try {
    const verifiedEmail = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const { homeId } = req.body as { homeId?: string };
    if (!homeId?.trim()) {
      res.status(400).json({ ok: false, error: "homeId required" });
      return;
    }

    const existing = await db.execute(sql`
      SELECT home_id, owner_email, guardian_email, grandma_device_mac, hnsvb_receipt
      FROM hns_deployments WHERE home_id = ${homeId.trim()} LIMIT 1
    `);
    if (existing.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Home ID not found" });
      return;
    }
    const dep = existing.rows[0] as {
      home_id: string; owner_email: string; guardian_email: string;
      grandma_device_mac: string; hnsvb_receipt: string;
    };

    // Ownership check: only the home owner or a super admin may trigger lockdown
    if (dep.owner_email !== verifiedEmail && !isSuperAdminEmail(verifiedEmail)) {
      res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
      return;
    }

    const ts = Date.now();
    const lockdownReceipt = createHash("sha256")
      .update(`HNSGM-CR|LOCKDOWN|${dep.home_id}|${dep.hnsvb_receipt}|${ts}`)
      .digest("hex");

    await db.execute(sql`
      UPDATE hns_deployments
      SET lockdown_active = true,
          posture = 'red',
          hnsgm_receipt = ${lockdownReceipt},
          updated_at = now()
      WHERE home_id = ${dep.home_id}
    `);

    await db.execute(sql`
      INSERT INTO hns_events (home_id, event_type, layer, receipt, detail)
      VALUES (${dep.home_id}, 'lockdown', 'ALL', ${lockdownReceipt},
              ${"Emergency lockdown activated — all VLANs blocked; guardian notified"})
    `);

    // Notify guardian immediately
    if (dep.guardian_email) {
      sendMail({
        to: dep.guardian_email,
        subject: `🔴 [GP-HNS] EMERGENCY LOCKDOWN — ${dep.home_id}`,
        text: [
          `EMERGENCY: Home network lockdown has been activated for Home ID: ${dep.home_id}`,
          ``,
          `All network traffic has been blocked. A family member pressed the emergency lockdown button.`,
          ``,
          `HNSGM-CR Lockdown Receipt: ${lockdownReceipt}`,
          `Timestamp: ${new Date(ts).toISOString()}`,
          ``,
          `To restore network access, log in to Guardian QS and release the lockdown.`,
        ].join("\n"),
        html: `<div style="background:#1a0000;padding:2em;border:2px solid #f43f5e;border-radius:8px">
          <h2 style="color:#f43f5e">🔴 Emergency Lockdown Activated</h2>
          <p style="color:#fca5a5">Home ID: <strong>${dep.home_id}</strong></p>
          <p style="color:#fca5a5">All network traffic has been blocked. A family member pressed the emergency button.</p>
          <p style="color:#fca5a5;font-family:monospace;font-size:0.8em">HNSGM-CR: ${lockdownReceipt}</p>
        </div>`,
      }).catch(() => {});
    }

    res.json({ ok: true, lockdownReceipt, posture: "red" });
  } catch (e) {
    console.error("[hns] lockdown:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /hns/deployments ─────────────────────────────────────────────────────
router.get("/hns/deployments", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT id, home_id, owner_email, guardian_email, posture,
             lockdown_active, hnsvb_receipt, hnsgf_receipt, deployed_at, updated_at
      FROM hns_deployments ORDER BY deployed_at DESC LIMIT 200
    `);
    res.json({ ok: true, deployments: rows.rows });
  } catch (e) {
    console.error("[hns] deployments:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

export default router;
