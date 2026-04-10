/**
 * Gmail → Intelligence Notebook
 * Syncs emails from a Gmail/Google Workspace inbox into Intel Notes.
 *
 * Uses IMAP with an App Password (no full OAuth required).
 * Required secrets: GMAIL_EMAIL, GMAIL_APP_PASSWORD
 * Optional:         GMAIL_LABEL (default: "Notebook") — the Gmail label whose emails to import
 *
 * Setup (for the user):
 *  1. Enable 2-Step Verification on your Google account (myaccount.google.com)
 *  2. Go to myaccount.google.com → Security → App Passwords
 *  3. Create an App Password for "Mail" / "Other device" — copy the 16-character code
 *  4. Add GMAIL_EMAIL and GMAIL_APP_PASSWORD as Replit secrets
 *  5. In Gmail, create a label called "Notebook" and apply it to emails you want captured
 *
 * GET  /gmail/status          — check credentials + setup guide
 * POST /gmail/sync            — { projectId } — sync new emails to intel notes
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { intelNotesTable } from "@workspace/db";
import { eq, and, like } from "drizzle-orm";

const router = Router();

const IMAP_HOST = "imap.gmail.com";
const IMAP_PORT = 993;

function creds() {
  return {
    email:    process.env.GMAIL_EMAIL        ?? "",
    password: process.env.GMAIL_APP_PASSWORD ?? "",
    label:    process.env.GMAIL_LABEL        ?? "Notebook",
  };
}

function isConfigured() {
  const c = creds();
  return Boolean(c.email && c.password);
}

// ── GET /gmail/status ──────────────────────────────────────────────────────

router.get("/gmail/status", (_req, res) => {
  const c = creds();
  const configured = isConfigured();
  res.json({
    configured,
    email: configured ? c.email : null,
    label: c.label,
    setupSteps: configured ? null : [
      "Enable 2-Step Verification on your Google account (myaccount.google.com → Security)",
      "Go to myaccount.google.com → Security → App Passwords",
      "Create an App Password for 'Mail' on 'Other device' — copy the 16-char code",
      "Add GMAIL_EMAIL (e.g. racollins@nls.solutions) as a Replit secret",
      "Add GMAIL_APP_PASSWORD (the 16-char code) as a Replit secret",
      "In Gmail, create a label called 'Notebook' and apply it to emails you want captured",
    ],
  });
});

// ── POST /gmail/sync ───────────────────────────────────────────────────────

router.post("/gmail/sync", async (req, res) => {
  if (!isConfigured()) {
    return res.status(400).json({
      configured: false,
      error: "Gmail not configured. Add GMAIL_EMAIL and GMAIL_APP_PASSWORD secrets.",
    });
  }

  const { projectId } = req.body;
  if (!projectId) return res.status(400).json({ error: "projectId required" });

  const c = creds();

  let ImapFlow: any;
  try {
    const mod = await import("imapflow");
    ImapFlow = mod.ImapFlow;
  } catch {
    return res.status(500).json({ error: "IMAP module unavailable — restart the API server." });
  }

  const client = new ImapFlow({
    host:   IMAP_HOST,
    port:   IMAP_PORT,
    secure: true,
    auth:   { user: c.email, pass: c.password },
    logger: false,
  });

  try {
    await client.connect();

    // Try to open the Gmail label folder (IMAP folder), fall back to INBOX
    let folder = c.label;
    try {
      await client.mailboxOpen(c.label);
    } catch {
      folder = "INBOX";
      await client.mailboxOpen("INBOX");
    }

    // Get message UIDs from the last 60 days
    const since = new Date();
    since.setDate(since.getDate() - 60);
    const uids: number[] = await client.search({ since });

    // Find already-synced message IDs (stored as "gmail:<messageId>" in dataSource)
    const existingRows = await db
      .select({ dataSource: intelNotesTable.dataSource })
      .from(intelNotesTable)
      .where(and(
        eq(intelNotesTable.projectId, Number(projectId)),
        like(intelNotesTable.dataSource, "gmail:%"),
      ));
    const syncedIds = new Set(existingRows.map(r => r.dataSource ?? ""));

    let created = 0;
    let skipped = 0;

    for (const uid of uids.slice(0, 50)) {
      let fetchData: any;
      try {
        fetchData = await client.fetchOne(String(uid), {
          envelope: true,
          bodyStructure: true,
        }, { uid: true });
      } catch { continue; }

      if (!fetchData) continue;

      const envelope  = fetchData.envelope;
      const msgId     = envelope?.messageId ?? `uid:${uid}@${c.email}`;
      const dataSource = `gmail:${msgId}`;

      if (syncedIds.has(dataSource)) { skipped++; continue; }

      const fromEntry = envelope?.from?.[0];
      const from = fromEntry
        ? `${fromEntry.name ? fromEntry.name + " " : ""}<${fromEntry.address ?? ""}>`
        : "Unknown sender";
      const subject  = (envelope?.subject ?? "(no subject)").slice(0, 200);
      const dateRaw  = envelope?.date;
      const dateStr  = dateRaw
        ? new Date(dateRaw).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
        : "Unknown date";

      // Fetch body text separately (keeps envelope fetch fast)
      let bodyText = "";
      try {
        const bodyData = await client.fetchOne(String(uid), { bodyParts: ["1", "text"] }, { uid: true });
        const part = bodyData?.bodyParts?.get("1") ?? bodyData?.bodyParts?.get("text");
        if (part) {
          bodyText = decodeQuotedPrintable(part.toString("utf-8")).slice(0, 5000);
        }
      } catch { /* body unavailable, use metadata only */ }

      const noteBody = [
        `From: ${from}`,
        `Date: ${dateStr}`,
        `Subject: ${subject}`,
        "",
        bodyText || "(email body not available — check Gmail for full content)",
      ].join("\n");

      const isAction = /\b(action required|urgent|deadline|due date|please action|for your action|FYI action|critical|ASAP)\b/i.test(subject);
      const noteType = isAction ? "action" : "observation";

      await db.insert(intelNotesTable).values({
        projectId:     Number(projectId),
        title:         subject,
        body:          noteBody,
        noteType,
        industry:      "nuclear-dd",
        tags:          ["email", "gmail", "auto-generated"],
        dataSource,
        rationale:     `Email from ${from} received ${dateStr}`,
        confidence:    "medium",
        linkedVendors: [],
        linkedDocs:    [],
        isPrivate:     false,
      });

      created++;
      syncedIds.add(dataSource);
    }

    await client.logout();
    res.json({ created, skipped, total: uids.length, folder });

  } catch (err: any) {
    try { await client.logout(); } catch {}
    const msg = String(err?.message ?? err);
    if (/AUTHENTICATIONFAILED|Invalid credentials|authentication failed/i.test(msg)) {
      return res.status(401).json({
        error: "Gmail authentication failed. Verify your App Password and that IMAP is enabled in Gmail settings (Settings → See all settings → Forwarding and POP/IMAP).",
      });
    }
    res.status(500).json({ error: msg });
  }
});

// ── Helpers ────────────────────────────────────────────────────────────────

function decodeQuotedPrintable(raw: string): string {
  return raw
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\r\n/g, "\n")
    .trim();
}

export default router;
