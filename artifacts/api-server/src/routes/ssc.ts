// ssc.ts — Sovereign Site Composer download-access gate
// POST /ssc/bundle-access-request  — submit a request (public)
// GET  /ssc/bundle-access-check    — check current user's status (auth)
// GET  /ssc/bundle-access-requests — admin: list all requests
// POST /ssc/bundle-access-approve  — admin: approve or deny a request

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth, requireAdmin, requireSuperAdmin } from "../middleware/security.js";
import { sendMail } from "../lib/mailer.js";

const router = Router();

// ── Bootstrap table ──────────────────────────────────────────────────────────
db.execute(sql`
  CREATE TABLE IF NOT EXISTS ssc_bundle_access_requests (
    id          SERIAL PRIMARY KEY,
    email       TEXT NOT NULL,
    org         TEXT NOT NULL DEFAULT '',
    profile_id  TEXT NOT NULL DEFAULT '',
    reason      TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'pending',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ
  )
`).then(() => {
  console.log("[DB] table ready: ssc_bundle_access_requests");
  // Partial unique index: only one active (pending|approved) row per email.
  // Denied rows are excluded so a re-request after denial is allowed.
  return db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS ssc_bar_active_email_unique
    ON ssc_bundle_access_requests(email)
    WHERE status = 'pending' OR status = 'approved'
  `);
}).then(() => {
  console.log("[DB] index ready: ssc_bar_active_email_unique");
}).catch((e: unknown) => {
  console.error("[DB] ssc_bundle_access_requests setup failed:", e);
});

// ── POST /ssc/bundle-access-request ─────────────────────────────────────────
// No auth required — prospects without accounts can also request access.
router.post("/ssc/bundle-access-request", async (req: Request, res: Response) => {
  try {
    const { email, org, profileId, reason } = req.body as {
      email?: string; org?: string; profileId?: string; reason?: string;
    };
    if (!email || !email.includes("@")) {
      res.status(400).json({ ok: false, error: "Valid email required" });
      return;
    }
    const norm = email.toLowerCase().trim();

    // Race-safe insert: the partial unique index (status IN pending|approved)
    // prevents duplicate active rows even under concurrent requests.
    const inserted = await db.execute(sql`
      INSERT INTO ssc_bundle_access_requests (email, org, profile_id, reason)
      VALUES (${norm}, ${(org ?? "").trim()}, ${(profileId ?? "").trim()}, ${(reason ?? "").trim()})
      ON CONFLICT DO NOTHING
      RETURNING id
    `);

    // If nothing was inserted an active row already exists — return its status.
    if (inserted.rows.length === 0) {
      const existing = await db.execute(sql`
        SELECT status FROM ssc_bundle_access_requests
        WHERE email = ${norm}
        ORDER BY created_at DESC LIMIT 1
      `);
      const status = existing.rows.length > 0
        ? (existing.rows[0] as { status: string }).status
        : "none";
      res.json({ ok: true, status });
      return;
    }

    // Fire-and-forget admin alert — never blocks the 200 response.
    const adminEmail = process.env.GMAIL_EMAIL ?? "";
    if (adminEmail) {
      const orgStr       = (org ?? "").trim() || "(not provided)";
      const profileStr   = (profileId ?? "").trim() || "(not provided)";
      const reasonStr    = (reason ?? "").trim() || "(not provided)";
      const approveLink  = `https://gpcybersecurity.com/api/ssc/bundle-access-approve`;

      const text =
        `New bundle access request received.\n\n` +
        `Email:      ${norm}\n` +
        `Org:        ${orgStr}\n` +
        `Profile ID: ${profileStr}\n` +
        `Reason:     ${reasonStr}\n\n` +
        `To approve or deny, POST to:\n${approveLink}\n` +
        `Body: { "id": <request_id>, "action": "approve" | "deny" }\n\n` +
        `Or review all pending requests in the admin UI.`;

      const html =
        `<p><strong>New bundle access request received.</strong></p>` +
        `<table cellpadding="4" style="border-collapse:collapse;font-family:monospace">` +
        `<tr><td><strong>Email</strong></td><td>${norm}</td></tr>` +
        `<tr><td><strong>Org</strong></td><td>${orgStr}</td></tr>` +
        `<tr><td><strong>Profile ID</strong></td><td>${profileStr}</td></tr>` +
        `<tr><td><strong>Reason</strong></td><td>${reasonStr}</td></tr>` +
        `</table>` +
        `<p>Review and action at the admin UI, or POST to <code>${approveLink}</code> ` +
        `with <code>{ "id": &lt;request_id&gt;, "action": "approve" | "deny" }</code>.</p>`;

      sendMail({
        to: adminEmail,
        subject: `[GP] Bundle access request — ${norm}`,
        text,
        html,
      }).catch(() => { /* already logged inside sendMail */ });
    }

    res.json({ ok: true, status: "pending" });
  } catch (e) {
    console.error("[ssc] bundle-access-request:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /ssc/bundle-access-check ────────────────────────────────────────────
router.get("/ssc/bundle-access-check", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    if (!email) { res.json({ ok: true, status: "none" }); return; }

    const rows = await db.execute(sql`
      SELECT status FROM ssc_bundle_access_requests
      WHERE email = ${email}
      ORDER BY created_at DESC LIMIT 1
    `);
    const status = rows.rows.length > 0
      ? (rows.rows[0] as { status: string }).status
      : "none";
    res.json({ ok: true, status });
  } catch (e) {
    console.error("[ssc] bundle-access-check:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /ssc/bundle-access-requests ─────────────────────────────────────────
router.get("/ssc/bundle-access-requests", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT id, email, org, profile_id, reason, status, created_at, reviewed_at
      FROM ssc_bundle_access_requests
      ORDER BY created_at DESC LIMIT 200
    `);
    res.json({ ok: true, requests: rows.rows });
  } catch (e) {
    console.error("[ssc] bundle-access-requests:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /ssc/bundle-access-approve ─────────────────────────────────────────
router.post("/ssc/bundle-access-approve", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const { id, action } = req.body as { id?: number; action?: "approve" | "deny" };
    if (!id || !["approve", "deny"].includes(action ?? "")) {
      res.status(400).json({ ok: false, error: "id and action (approve|deny) required" });
      return;
    }

    // Fetch the request row first — needed for email + idempotency guard.
    const existing = await db.execute(sql`
      SELECT email, org, profile_id, status
      FROM ssc_bundle_access_requests WHERE id = ${id}
    `);
    if (existing.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Request not found" });
      return;
    }
    const row = existing.rows[0] as { email: string; org: string; profile_id: string; status: string };

    // Guard: already in the target state — return early (idempotent, no duplicate emails).
    const newStatus = action === "approve" ? "approved" : "denied";
    if (row.status === newStatus) {
      res.json({ ok: true, status: newStatus, alreadySet: true });
      return;
    }

    await db.execute(sql`
      UPDATE ssc_bundle_access_requests
      SET status = ${newStatus}, reviewed_at = now()
      WHERE id = ${id}
    `);

    // Fire-and-forget requester notification.
    const approvedText =
      `Your Sovereign Site Composer™ bundle access has been approved.\n\n` +
      `You can now generate and download your air-gap bundle at:\n` +
      `https://gpcybersecurity.com/sovereign-site-composer\n\n` +
      `Profile: ${row.profile_id || "(any)"}\n` +
      `— Guardian Posse Team`;
    const deniedText =
      `Your Sovereign Site Composer™ bundle access request has been reviewed ` +
      `and was not approved at this time.\n\n` +
      `If you believe this is an error, reply to this email with additional context.\n\n` +
      `— Guardian Posse Team`;

    const approvedHtml =
      `<p>Your <strong>Sovereign Site Composer™</strong> bundle access has been <strong style="color:#22c55e">approved</strong>.</p>` +
      `<p>You can now <a href="https://gpcybersecurity.com/sovereign-site-composer">generate and download your air-gap bundle</a>.</p>` +
      (row.profile_id ? `<p><strong>Profile:</strong> ${row.profile_id}</p>` : "") +
      `<p style="color:#64748b;font-size:0.85em">— Guardian Posse Team</p>`;
    const deniedHtml =
      `<p>Your <strong>Sovereign Site Composer™</strong> bundle access request has been reviewed ` +
      `and was <strong style="color:#f43f5e">not approved</strong> at this time.</p>` +
      `<p>If you believe this is an error, reply to this email with additional context.</p>` +
      `<p style="color:#64748b;font-size:0.85em">— Guardian Posse Team</p>`;

    sendMail({
      to: row.email,
      subject: newStatus === "approved"
        ? "[GP] Your bundle access has been approved"
        : "[GP] Bundle access request update",
      text:  newStatus === "approved" ? approvedText : deniedText,
      html:  newStatus === "approved" ? approvedHtml : deniedHtml,
    }).catch(() => { /* already logged inside sendMail */ });

    res.json({ ok: true, status: newStatus });
  } catch (e) {
    console.error("[ssc] bundle-access-approve:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

export default router;
