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
}).catch((e: unknown) => {
  console.error("[DB] ssc_bundle_access_requests create failed:", e);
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

    // If a non-denied request already exists for this email, don't duplicate.
    const existing = await db.execute(sql`
      SELECT status FROM ssc_bundle_access_requests
      WHERE email = ${norm}
      ORDER BY created_at DESC LIMIT 1
    `);
    if (existing.rows.length > 0) {
      const row = existing.rows[0] as { status: string };
      if (row.status === "approved" || row.status === "pending") {
        res.json({ ok: true, status: row.status });
        return;
      }
    }

    await db.execute(sql`
      INSERT INTO ssc_bundle_access_requests (email, org, profile_id, reason)
      VALUES (${norm}, ${(org ?? "").trim()}, ${(profileId ?? "").trim()}, ${(reason ?? "").trim()})
    `);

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
    const status = action === "approve" ? "approved" : "denied";
    await db.execute(sql`
      UPDATE ssc_bundle_access_requests
      SET status = ${status}, reviewed_at = now()
      WHERE id = ${id}
    `);
    res.json({ ok: true, status });
  } catch (e) {
    console.error("[ssc] bundle-access-approve:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

export default router;
