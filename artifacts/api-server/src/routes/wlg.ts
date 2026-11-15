import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
// wlg.ts — White Label Governance (FAM-WLG) + Sovereign Composer (FAM-SCO) API
//
// WLG endpoints:
//   POST /wlg/change-order          — partner submits a CO (auth + SCOAG-CR check enforced)
//   GET  /wlg/change-orders         — super admin: list all COs
//   POST /wlg/change-order-approve  — super admin: approve or deny a CO
//   POST /wlg/advance-co-stage      — super admin: advance to patch_issued / verified / archived
//   GET  /wlg/change-order-status   — authenticated partner: own CO list with stage timeline
//
// SCO endpoints:
//   GET  /sco/agreement-ack         — authenticated: check if current user has acked the agreement
//   POST /sco/agreement-ack         — authenticated: partner acknowledges the Software Agreement

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "crypto";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { sendMail } from "../lib/mailer.js";

const router = Router();

export const CURRENT_AGREEMENT_VERSION = "SCOAG-v1-2026-08-01";

// ── Software Agreement version anchor ────────────────────────────────────────
// SCOAG-CR: bump AGREEMENT_VERSION + update AGREEMENT_HASH when terms change.
// Existing partner acks will be flagged outdated and require re-acknowledgment.
const AGREEMENT_VERSION = "1.0";
const AGREEMENT_HASH = createHash("sha256")
  .update(`SCO-AGREEMENT|version=${AGREEMENT_VERSION}|GP-FAM-SCO-SCOAG-CR|2026-08-01`)
  .digest("hex");

// ── Bootstrap: wlg_change_orders ─────────────────────────────────────────────
if (!CLOUD_PILOT_BUILD) db.execute(sql`
  CREATE TABLE IF NOT EXISTS wlg_change_orders (
    id                  SERIAL PRIMARY KEY,
    co_number           TEXT NOT NULL,
    partner_email       TEXT NOT NULL,
    partner_org         TEXT NOT NULL DEFAULT '',
    deployment_id       TEXT NOT NULL DEFAULT '',
    change_type         TEXT NOT NULL DEFAULT 'patch',
    change_title        TEXT NOT NULL DEFAULT '',
    description         TEXT NOT NULL DEFAULT '',
    affected_components TEXT NOT NULL DEFAULT '',
    priority            TEXT NOT NULL DEFAULT 'standard',
    status              TEXT NOT NULL DEFAULT 'pending',
    stage_events        JSONB NOT NULL DEFAULT '[]',
    receipt_hash        TEXT,
    reviewer_note       TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at         TIMESTAMPTZ
  )
`).then(() => db.execute(sql`
  ALTER TABLE wlg_change_orders
    ADD COLUMN IF NOT EXISTS stage_events JSONB NOT NULL DEFAULT '[]'
`)).then(() => db.execute(sql`
  CREATE UNIQUE INDEX IF NOT EXISTS wlg_co_number_unique
  ON wlg_change_orders(co_number)
`)).then(() => db.execute(sql`
  CREATE UNIQUE INDEX IF NOT EXISTS wlg_active_co_unique
  ON wlg_change_orders(partner_email, change_type)
  WHERE status = 'pending' OR status = 'approved'
`)).then(() => {
  console.log("[DB] table ready: wlg_change_orders (with stage_events)");
}).catch((e: unknown) => {
  console.error("[DB] wlg_change_orders setup failed:", e);
});

// ── Bootstrap: sco_agreement_acks ────────────────────────────────────────────
if (!CLOUD_PILOT_BUILD) db.execute(sql`
  CREATE TABLE IF NOT EXISTS sco_agreement_acks (
    id                  SERIAL PRIMARY KEY,
    partner_email       TEXT NOT NULL,
    agreement_version   TEXT NOT NULL DEFAULT '1.0',
    agreement_hash      TEXT NOT NULL,
    acked_at            TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`).then(() => db.execute(sql`
  CREATE UNIQUE INDEX IF NOT EXISTS sco_agreement_acks_email_version_unique
  ON sco_agreement_acks(partner_email, agreement_version)
`)).then(() => {
  console.log("[DB] table ready: sco_agreement_acks");
}).catch((e: unknown) => {
  console.error("[DB] sco_agreement_acks setup failed:", e);
});

// ── Helpers ───────────────────────────────────────────────────────────────────

async function nextCoNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const row = await db.execute(sql`
    SELECT COUNT(*) AS cnt FROM wlg_change_orders
    WHERE co_number LIKE ${"WLG-" + year + "-%"}
  `);
  const cnt = Number((row.rows[0] as { cnt: string }).cnt) + 1;
  return `WLG-${year}-${String(cnt).padStart(5, "0")}`;
}

async function hasActiveAck(email: string): Promise<boolean> {
  const rows = await db.execute(sql`
    SELECT id FROM sco_agreement_acks
    WHERE partner_email = ${email}
      AND agreement_version = ${AGREEMENT_VERSION}
      AND agreement_hash    = ${AGREEMENT_HASH}
    LIMIT 1
  `);
  return rows.rows.length > 0;
}

// Appends a stage event to the existing JSONB array and returns serialized JSON.
function appendStageEvent(
  existing: unknown,
  stage: string,
  opts?: { actor?: string; hash?: string },
): string {
  const arr = Array.isArray(existing) ? [...existing] : [];
  arr.push({ stage, at: new Date().toISOString(), ...opts });
  return JSON.stringify(arr);
}

// ── GET /sco/agreement-ack ────────────────────────────────────────────────────
// Returns whether the authenticated user has acknowledged the current agreement.
router.get("/sco/agreement-ack", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();

    const scoagReceipt = createHash("sha256")
      .update(`SCOAG-CR|${email}|${AGREEMENT_VERSION}|${AGREEMENT_HASH}|${Date.now()}`)
      .digest("hex");
    const acked = await hasActiveAck(email);
    res.json({ ok: true, hasAck: acked, version: AGREEMENT_VERSION, agreementHash: AGREEMENT_HASH });
  } catch (e) {
    console.error("[sco] agreement-ack GET:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /sco/agreement-ack ───────────────────────────────────────────────────
// Partner acknowledges the Software Agreement. Upserts the ack record and
// returns a SCOAG-CR receipt binding email + version + hash.
router.post("/sco/agreement-ack", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    if (!email.includes("@")) {
      res.status(401).json({ ok: false, error: "Authentication required" });
      return;
    }

    // Upsert: if this email+version already exists, update acked_at.
    await db.execute(sql`
      INSERT INTO sco_agreement_acks (partner_email, agreement_version, agreement_hash, acked_at)
      VALUES (${email}, ${AGREEMENT_VERSION}, ${AGREEMENT_HASH}, now())
      ON CONFLICT (partner_email, agreement_version)
      DO UPDATE SET agreement_hash = ${AGREEMENT_HASH}, acked_at = now()
    `);

    const scoagReceipt = createHash("sha256")
      .update(`SCOAG-CR|${email}|${AGREEMENT_VERSION}|${AGREEMENT_HASH}|${Date.now()}`)
      .digest("hex");

    res.json({
      ok: true,
      receipt: scoagReceipt,
      version: AGREEMENT_VERSION,
      agreementHash: AGREEMENT_HASH,
      ackedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.error("[sco] agreement-ack POST:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /wlg/change-order ────────────────────────────────────────────────────
// Partner submits a Change Order (auth + SCOAG-CR check enforced).
router.post("/wlg/change-order", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();

    const scoagReceipt = createHash("sha256")
      .update(`SCOAG-CR|${email}|${AGREEMENT_VERSION}|${AGREEMENT_HASH}|${Date.now()}`)
      .digest("hex");
    const verifiedEmail = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    if (!verifiedEmail.includes("@")) {
      res.status(401).json({ ok: false, error: "Authentication required to submit a Change Order" });
      return;
    }

    const {
      partnerOrg, deploymentId,
      changeType, changeTitle, description,
      affectedComponents, priority,
    } = req.body as {
      partnerOrg?: string; deploymentId?: string;
      changeType?: string;  changeTitle?: string; description?: string;
      affectedComponents?: string; priority?: string;
    };

    const norm = verifiedEmail;
    const type = (changeType ?? "patch").trim();

    // ── SCOAG-CR enforcement ─────────────────────────────────────────────────
    const acked = await hasActiveAck(norm);
    if (!acked) {
      res.status(409).json({
        ok: false,
        error: "SCOAG_HASH_MISMATCH: No active Software Agreement acknowledgment found for this email. Acknowledge the agreement at /sovereign-composer before submitting a Change Order.",
        code: "SCOAG_HASH_MISMATCH",
      });
      return;
    }

    const coNumber = await nextCoNumber();

    // SCOCO-CR: SHA-256 over CO number + partner + deploymentId + type + timestamp
    const scocoCrHash = createHash("sha256")
      .update(`SCOCO-CR|${coNumber}|${norm}|${(deploymentId ?? "").trim()}|${type}|${Date.now()}`)
      .digest("hex");

    const submittedEvent = JSON.stringify([{
      stage: "submitted",
      at: new Date().toISOString(),
      actor: norm,
      hash: scocoCrHash,
    }]);

    // Race-safe dedup: partial unique index on (partner_email, change_type) WHERE pending|approved
    const inserted = await db.execute(sql`
      INSERT INTO wlg_change_orders
        (co_number, partner_email, partner_org, deployment_id, change_type,
         change_title, description, affected_components, priority, stage_events)
      VALUES (
        ${coNumber}, ${norm},
        ${(partnerOrg ?? "").trim()},
        ${(deploymentId ?? "").trim()},
        ${type},
        ${(changeTitle ?? "").trim()},
        ${(description ?? "").trim()},
        ${(affectedComponents ?? "").trim()},
        ${["emergency","priority","standard"].includes(priority ?? "") ? priority : "standard"},
        ${submittedEvent}::jsonb
      )
      ON CONFLICT DO NOTHING
      RETURNING id, co_number
    `);

    if (inserted.rows.length === 0) {
      // An active CO already exists for this partner+type
    const existing = await db.execute(sql`
      SELECT id, co_number, partner_email, status, stage_events
      FROM wlg_change_orders
      WHERE partner_email = ${norm} AND change_type = ${type}
        AND status IN ('pending','approved')
      ORDER BY created_at DESC LIMIT 1
    `);
    const row = existing.rows[0] as {
      co_number: string; partner_email: string; status: string; stage_events: unknown;
      change_type: string; change_title: string; deployment_id: string;
    };
      res.json({ ok: true, status: row?.status ?? "pending", coNumber: row?.co_number ?? coNumber });
      return;
    }

    // Fire-and-forget admin alert
    const adminEmail = process.env.GMAIL_EMAIL ?? "";
    if (adminEmail) {
      const lines = [
        `Change Order: ${coNumber}`,
        `SCOCO-CR:   ${scocoCrHash}`,
        `Type:       ${type}`,
        `Title:      ${(changeTitle ?? "").trim() || "(not provided)"}`,
        `Partner:    ${norm}`,
        `Org:        ${(partnerOrg ?? "").trim() || "(not provided)"}`,
        `Deploy ID:  ${(deploymentId ?? "").trim() || "(not provided)"}`,
        `Priority:   ${priority ?? "standard"}`,
        `Components: ${(affectedComponents ?? "").trim() || "(not provided)"}`,
        ``,
        `Description: ${(description ?? "").trim() || "(not provided)"}`,
      ].join("\n");
      sendMail({
        to: adminEmail,
        subject: `[GP WLG] Change Order ${coNumber} — ${norm}`,
        text: `New White Label Governance Change Order received.\n\n${lines}`,
        html: `<p><strong>[GP WLG] New Change Order: ${coNumber}</strong></p><pre style="font-family:monospace;background:#f8f8f8;padding:1em">${lines}</pre>`,
      }).catch(() => {});
    }

    res.json({ ok: true, status: "pending", coNumber, scocoCrHash });
  } catch (e) {
    console.error("[wlg] change-order:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /sco/agreement-acks ──────────────────────────────────────────────────
// Super admin: list all partner agreement acknowledgements.
// Left-joins wlg_change_orders to surface the most recent CO per partner.
router.get("/sco/agreement-acks", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT id, co_number, change_type, change_title, deployment_id, status,
             stage_events, receipt_hash, reviewer_note, created_at, reviewed_at
      FROM wlg_change_orders
      ORDER BY created_at DESC LIMIT 50
    `);
    const acks = rows.rows.map((r: any) => ({
      ...r,
      current: r.agreement_version === AGREEMENT_VERSION && r.agreement_hash === AGREEMENT_HASH,
    }));
    res.json({ ok: true, acks });
  } catch (e) {
    console.error("[sco] agreement-acks GET:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /wlg/change-order-approve ───────────────────────────────────────────
// Super admin: approve or deny a pending Change Order.
router.post("/wlg/change-order-approve", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const { id, action, reviewerNote } = req.body as {
      id?: number; action?: "approve" | "deny"; reviewerNote?: string;
    };
    if (!id || !["approve", "deny"].includes(action ?? "")) {
      res.status(400).json({ ok: false, error: "id and action (approve|deny) required" });
      return;
    }

    const existing = await db.execute(sql`
      SELECT id, co_number, partner_email, status, stage_events
      FROM wlg_change_orders WHERE id = ${id}
    `);
    if (existing.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Change Order not found" });
      return;
    }
    const row = existing.rows[0] as {
      co_number: string; partner_email: string; status: string; stage_events: unknown;
      change_type: string; change_title: string; deployment_id: string;
    };

    const newStatus = action === "approve" ? "approved" : "denied";
    if (row.status === newStatus) {
      res.json({ ok: true, status: newStatus, alreadySet: true });
      return;
    }

    // SCOSK-CR receipt hash (only generated on approve)
    let receiptHash: string | null = null;
    if (newStatus === "approved") {
      receiptHash = createHash("sha256")
        .update(`SCOSK-CR|${row.co_number}|${row.partner_email}|${newStatus}|${Date.now()}`)
        .digest("hex");
    }
    const updatedEvents = appendStageEvent(row.stage_events, newStatus);

    await db.execute(sql`
      UPDATE wlg_change_orders
      SET status        = ${newStatus},
          reviewed_at   = now(),
          receipt_hash  = ${receiptHash},
          reviewer_note = ${(reviewerNote ?? "").trim() || null},
          stage_events  = ${updatedEvents}::jsonb
      WHERE id = ${id}
    `);

    const approvedText = [
      `Change Order ${row.co_number} — Approved`,
      ``,
      `Your change order has been reviewed and approved by Guardian Posse.`,
      ``,
      `Change Type: ${row.change_type}`,
      `Title:       ${row.change_title || "(not specified)"}`,
      `Deploy ID:   ${row.deployment_id || "(not specified)"}`,
      `SCOSK-CR Receipt: ${receiptHash}`,
      ``,
      (reviewerNote ?? "").trim() ? `Reviewer note: ${reviewerNote}` : "",
      ``,
      `You may now apply the approved patch kit to your deployment.`,
      `The receipt hash above cryptographically binds this approval to your baseline.`,
      ``,
      `— Guardian Posse Team`,
    ].filter(Boolean).join("\n");

    const deniedText = [
      `Change Order ${row.co_number} — Not Approved`,
      ``,
      `Your change order was not approved at this time.`,
      ``,
      `Change Type: ${row.change_type}`,
      `Title:       ${row.change_title || "(not specified)"}`,
      ``,
      (reviewerNote ?? "").trim() ? `Reviewer note: ${reviewerNote}` : "",
      ``,
      `Reply to this email to resubmit or request clarification.`,
      ``,
      `— Guardian Posse Team`,
    ].filter(Boolean).join("\n");

    sendMail({
      to: row.partner_email,
      subject: newStatus === "approved"
        ? `[GP WLG] Change Order ${row.co_number} — Approved`
        : `[GP WLG] Change Order ${row.co_number} — Update`,
      text: newStatus === "approved" ? approvedText : deniedText,
      html: newStatus === "approved"
        ? `<p><strong style="color:#22c55e">Change Order ${row.co_number} — Approved</strong></p>
           <p>Your change order has been reviewed and approved by Guardian Posse.</p>
           <table cellpadding="4" style="font-family:monospace">
             <tr><td><strong>Change Type</strong></td><td>${row.change_type}</td></tr>
             <tr><td><strong>Deploy ID</strong></td><td>${row.deployment_id || "(not specified)"}</td></tr>
             <tr><td><strong>SCOSK-CR Receipt</strong></td><td style="font-size:0.85em">${receiptHash}</td></tr>
             ${(reviewerNote ?? "").trim() ? `<tr><td><strong>Note</strong></td><td>${reviewerNote}</td></tr>` : ""}
           </table>
           <p>Apply the approved patch kit to your deployment. The receipt hash binds this approval.</p>`
        : `<p><strong style="color:#f43f5e">Change Order ${row.co_number} — Not Approved</strong></p>
           <p>Your change order was not approved at this time.</p>
           ${(reviewerNote ?? "").trim() ? `<p><strong>Note:</strong> ${reviewerNote}</p>` : ""}
           <p>Reply to this email to resubmit or request clarification.</p>`,
    }).catch(() => {});

    res.json({ ok: true, status: newStatus, receiptHash });
  } catch (e) {
    console.error("[wlg] change-order-approve:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /wlg/advance-co-stage ───────────────────────────────────────────────
// Super admin: manually advance a CO from approved → patch_issued → verified → archived.
// Records the stage event so partners can track progress in the live timeline.
const VALID_ADVANCE_STAGES = ["patch_issued", "verified", "archived"] as const;
type AdvanceStage = typeof VALID_ADVANCE_STAGES[number];

router.post("/wlg/advance-co-stage", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const { id, stage } = req.body as { id?: number; stage?: string };
    if (!id || !VALID_ADVANCE_STAGES.includes(stage as AdvanceStage)) {
      res.status(400).json({
        ok: false,
        error: `id and stage (${VALID_ADVANCE_STAGES.join("|")}) required`,
      });
      return;
    }

    const existing = await db.execute(sql`
      SELECT id, co_number, partner_email, status, stage_events
      FROM wlg_change_orders WHERE id = ${id}
    `);
    if (existing.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Change Order not found" });
      return;
    }
    const row = existing.rows[0] as {
      co_number: string; partner_email: string; status: string; stage_events: unknown;
      change_type: string; change_title: string; deployment_id: string;
    };

    // Only allow advancing approved COs (not denied/pending)
    if (row.status === "denied" || row.status === "pending") {
      res.status(409).json({
        ok: false,
        error: `Cannot advance a CO with status '${row.status}'. Must be 'approved' or a later stage.`,
      });
      return;
    }

    const updatedEvents = appendStageEvent(row.stage_events, stage as string);

    await db.execute(sql`
      UPDATE wlg_change_orders
      SET stage_events = ${updatedEvents}::jsonb,
          status       = ${stage}
      WHERE id = ${id}
    `);

    // Issue SCOPS-CR receipt for patch_issued stage
    let stageReceipt: string | null = null;
    if (stage === "patch_issued") {
      stageReceipt = createHash("sha256")
        .update(`SCOPS-CR|${row.co_number}|${row.partner_email}|${Date.now()}`)
        .digest("hex");
      await db.execute(sql`
        UPDATE wlg_change_orders SET receipt_hash = ${stageReceipt} WHERE id = ${id}
      `);
    }

    res.json({ ok: true, stage, coNumber: row.co_number, stageReceipt });
  } catch (e) {
    console.error("[wlg] advance-co-stage:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /wlg/change-order-status ─────────────────────────────────────────────
// Scoped to the authenticated user's own email — cannot check other partners.
// Returns each CO with its full stage_events JSONB timeline embedded in the row.
router.get("/wlg/change-order-status", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();

    const scoagReceipt = createHash("sha256")
      .update(`SCOAG-CR|${email}|${AGREEMENT_VERSION}|${AGREEMENT_HASH}|${Date.now()}`)
      .digest("hex");
    const rows = await db.execute(sql`
      SELECT id, co_number, change_type, change_title, deployment_id, status,
             stage_events, receipt_hash, reviewer_note, created_at, reviewed_at
      FROM wlg_change_orders
      WHERE partner_email = ${email}
      ORDER BY created_at DESC LIMIT 50
    `);

    const acks = rows.rows.map((r: any) => ({
      ...r,
      current: r.agreement_version === AGREEMENT_VERSION && r.agreement_hash === AGREEMENT_HASH,
    }));
    res.json({ ok: true, orders: rows.rows });
  } catch (e) {
    console.error("[wlg] change-order-status:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});
export default router;
