// wlg.ts — White Label Governance (FAM-WLG) Change Order API
// POST /wlg/change-order          — partner submits a CO request
// GET  /wlg/change-orders         — super admin: list all COs
// POST /wlg/change-order-approve  — super admin: approve or deny a CO + generate receipt
// GET  /wlg/change-order-status   — authenticated partner: check own CO status

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "crypto";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { sendMail } from "../lib/mailer.js";

const router = Router();

// ── Bootstrap ────────────────────────────────────────────────────────────────
db.execute(sql`
  CREATE TABLE IF NOT EXISTS wlg_change_orders (
    id                SERIAL PRIMARY KEY,
    co_number         TEXT NOT NULL,
    partner_email     TEXT NOT NULL,
    partner_org       TEXT NOT NULL DEFAULT '',
    deployment_id     TEXT NOT NULL DEFAULT '',
    change_type       TEXT NOT NULL DEFAULT 'patch',
    change_title      TEXT NOT NULL DEFAULT '',
    description       TEXT NOT NULL DEFAULT '',
    affected_components TEXT NOT NULL DEFAULT '',
    priority          TEXT NOT NULL DEFAULT 'standard',
    status            TEXT NOT NULL DEFAULT 'pending',
    receipt_hash      TEXT,
    reviewer_note     TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at       TIMESTAMPTZ
  )
`).then(() => {
  console.log("[DB] table ready: wlg_change_orders");
  return db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS wlg_co_number_unique
    ON wlg_change_orders(co_number)
  `);
}).then(() => {
  console.log("[DB] index ready: wlg_co_number_unique");
  // Partial unique index: one pending/approved CO per deployment per change type
  return db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS wlg_active_co_unique
    ON wlg_change_orders(partner_email, change_type)
    WHERE status = 'pending' OR status = 'approved'
  `);
}).then(() => {
  console.log("[DB] index ready: wlg_active_co_unique");
}).catch((e: unknown) => {
  console.error("[DB] wlg_change_orders setup failed:", e);
});

// Generate a deterministic CO number: WLG-YYYY-NNNNNN
async function nextCoNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const row = await db.execute(sql`
    SELECT COUNT(*) AS cnt FROM wlg_change_orders
    WHERE co_number LIKE ${"WLG-" + year + "-%"}
  `);
  const cnt = Number((row.rows[0] as { cnt: string }).cnt) + 1;
  return `WLG-${year}-${String(cnt).padStart(5, "0")}`;
}

// ── POST /wlg/change-order ───────────────────────────────────────────────────
router.post("/wlg/change-order", async (req: Request, res: Response) => {
  try {
    const {
      partnerEmail, partnerOrg, deploymentId,
      changeType, changeTitle, description,
      affectedComponents, priority,
    } = req.body as {
      partnerEmail?: string; partnerOrg?: string; deploymentId?: string;
      changeType?: string;   changeTitle?: string; description?: string;
      affectedComponents?: string; priority?: string;
    };

    if (!partnerEmail?.includes("@")) {
      res.status(400).json({ ok: false, error: "Valid partner email required" });
      return;
    }
    const norm = partnerEmail.toLowerCase().trim();
    const type = (changeType ?? "patch").trim();

    // Race-safe: partial unique index on (partner_email, change_type) WHERE pending|approved
    const coNumber = await nextCoNumber();
    const inserted = await db.execute(sql`
      INSERT INTO wlg_change_orders
        (co_number, partner_email, partner_org, deployment_id, change_type,
         change_title, description, affected_components, priority)
      VALUES (
        ${coNumber}, ${norm},
        ${(partnerOrg ?? "").trim()},
        ${(deploymentId ?? "").trim()},
        ${type},
        ${(changeTitle ?? "").trim()},
        ${(description ?? "").trim()},
        ${(affectedComponents ?? "").trim()},
        ${["critical","high","standard","low"].includes(priority ?? "") ? priority : "standard"}
      )
      ON CONFLICT DO NOTHING
      RETURNING id, co_number
    `);

    if (inserted.rows.length === 0) {
      // An active CO already exists for this partner+type
      const existing = await db.execute(sql`
        SELECT co_number, status FROM wlg_change_orders
        WHERE partner_email = ${norm} AND change_type = ${type}
          AND (status = 'pending' OR status = 'approved')
        ORDER BY created_at DESC LIMIT 1
      `);
      const row = existing.rows[0] as { co_number: string; status: string } | undefined;
      res.json({ ok: true, status: row?.status ?? "pending", coNumber: row?.co_number });
      return;
    }

    const newRow = inserted.rows[0] as { id: number; co_number: string };

    // Fire-and-forget admin alert
    const adminEmail = process.env.GMAIL_EMAIL ?? "";
    if (adminEmail) {
      const lines = [
        `Change Order: ${coNumber}`,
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

    res.json({ ok: true, status: "pending", coNumber, id: newRow.id });
  } catch (e) {
    console.error("[wlg] change-order:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /wlg/change-orders ───────────────────────────────────────────────────
router.get("/wlg/change-orders", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT id, co_number, partner_email, partner_org, deployment_id,
             change_type, change_title, description, affected_components,
             priority, status, receipt_hash, reviewer_note, created_at, reviewed_at
      FROM wlg_change_orders ORDER BY created_at DESC LIMIT 300
    `);
    res.json({ ok: true, orders: rows.rows });
  } catch (e) {
    console.error("[wlg] change-orders:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /wlg/change-order-approve ──────────────────────────────────────────
router.post("/wlg/change-order-approve", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const { id, action, reviewerNote } = req.body as {
      id?: number; action?: "approve" | "deny"; reviewerNote?: string;
    };
    if (!id || !["approve", "deny"].includes(action ?? "")) {
      res.status(400).json({ ok: false, error: "id and action (approve|deny) required" });
      return;
    }

    // Fetch row for idempotency + email notification
    const existing = await db.execute(sql`
      SELECT co_number, partner_email, partner_org, change_type, change_title,
             deployment_id, status
      FROM wlg_change_orders WHERE id = ${id}
    `);
    if (existing.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Change Order not found" });
      return;
    }
    const row = existing.rows[0] as {
      co_number: string; partner_email: string; partner_org: string;
      change_type: string; change_title: string; deployment_id: string; status: string;
    };

    const newStatus = action === "approve" ? "approved" : "denied";
    if (row.status === newStatus) {
      res.json({ ok: true, status: newStatus, alreadySet: true });
      return;
    }

    // On approval: derive a cryptographic receipt hash (WLGCO-CR)
    let receiptHash: string | null = null;
    if (action === "approve") {
      receiptHash = createHash("sha256")
        .update(`WLGCO-CR|${row.co_number}|${row.partner_email}|${row.deployment_id}|${Date.now()}`)
        .digest("hex");
    }

    await db.execute(sql`
      UPDATE wlg_change_orders
      SET status = ${newStatus},
          reviewed_at = now(),
          receipt_hash = ${receiptHash},
          reviewer_note = ${(reviewerNote ?? "").trim() || null}
      WHERE id = ${id}
    `);

    // Notify the partner
    const approvedText = [
      `Change Order ${row.co_number} — Approved`,
      ``,
      `Your change order has been reviewed and approved by Guardian Posse.`,
      ``,
      `Change Type: ${row.change_type}`,
      `Title:       ${row.change_title || "(not specified)"}`,
      `Deploy ID:   ${row.deployment_id || "(not specified)"}`,
      `WLGCO-CR Receipt: ${receiptHash}`,
      ``,
      (reviewerNote ?? "").trim() ? `Reviewer note: ${reviewerNote}` : "",
      ``,
      `You may now apply the approved patch kit to your deployment.`,
      `The receipt hash above cryptographically binds this approval to your baseline.`,
      ``,
      `— Guardian Posse Team`,
    ].filter(l => l !== undefined).join("\n");

    const deniedText = [
      `Change Order ${row.co_number} — Not Approved`,
      ``,
      `Your change order has been reviewed and was not approved at this time.`,
      ``,
      `Change Type: ${row.change_type}`,
      `Title:       ${row.change_title || "(not specified)"}`,
      ``,
      (reviewerNote ?? "").trim() ? `Reviewer note: ${reviewerNote}` : "",
      ``,
      `If you believe this is an error or need to resubmit, reply to this email.`,
      ``,
      `— Guardian Posse Team`,
    ].filter(l => l !== undefined).join("\n");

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
             <tr><td><strong>WLGCO-CR Receipt</strong></td><td style="font-size:0.85em">${receiptHash}</td></tr>
             ${(reviewerNote ?? "").trim() ? `<tr><td><strong>Note</strong></td><td>${reviewerNote}</td></tr>` : ""}
           </table>
           <p>You may now apply the approved patch kit. The receipt hash binds this approval to your deployment baseline.</p>`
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

// ── GET /wlg/change-order-status ─────────────────────────────────────────────
// Scoped to the authenticated user's own email — cannot check other partners.
router.get("/wlg/change-order-status", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    if (!email) { res.json({ ok: true, orders: [] }); return; }

    const rows = await db.execute(sql`
      SELECT id, co_number, change_type, change_title, status,
             receipt_hash, reviewer_note, created_at, reviewed_at
      FROM wlg_change_orders
      WHERE partner_email = ${email}
      ORDER BY created_at DESC LIMIT 50
    `);
    res.json({ ok: true, orders: rows.rows });
  } catch (e) {
    console.error("[wlg] change-order-status:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

export default router;
