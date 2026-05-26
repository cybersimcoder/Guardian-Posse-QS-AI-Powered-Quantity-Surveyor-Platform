// ─────────────────────────────────────────────────────────────────────────────
//  unsubscribe.ts — public, no-auth CAN-SPAM unsubscribe endpoint.
//
//  GET  /api/unsubscribe?t=<token>  → minimal HTML confirmation w/ POST form.
//  POST /api/unsubscribe            → writes suppression, renders confirmation.
//  POST /api/unsubscribe (RFC 8058) → same handler, supports One-Click (Gmail
//                                     bulk-sender requirement May 2024+).
//
//  CRITICAL: this router is mounted BEFORE `requireAuth` so the unsubscribe
//  flow works for cold outreach recipients who don't have a kojie.works
//  account. The token itself is the auth: an HMAC over (contactId, messageId,
//  iat) signed with SESSION_SECRET, verified in emailFooter.ts.
// ─────────────────────────────────────────────────────────────────────────────

import { Router, type Request, type Response } from "express";
import { db, recruitingContactsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { verifyUnsubscribeToken } from "../services/emailFooter.js";
import { suppress } from "../services/suppressions.js";

const router = Router();

function renderPage(opts: { title: string; body: string }): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${opts.title}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f8fafc;color:#0f1316;margin:0;padding:40px 16px;display:flex;justify-content:center}
  .card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:28px 32px;max-width:520px;width:100%;box-shadow:0 1px 3px rgba(0,0,0,.04)}
  h1{font-size:20px;margin:0 0 12px}
  p{margin:8px 0;line-height:1.55;font-size:15px;color:#374151}
  button{background:#111827;color:#fff;border:none;border-radius:8px;padding:10px 16px;font-size:14px;cursor:pointer;margin-top:16px}
  button:hover{background:#374151}
  .ok{color:#047857}
  .err{color:#b91c1c}
</style>
</head><body><div class="card">${opts.body}</div></body></html>`;
}

router.get("/unsubscribe", async (req: Request, res: Response): Promise<void> => {
  const token = String(req.query.t ?? "");
  const payload = verifyUnsubscribeToken(token);
  if (!payload) {
    res.status(400).type("html").send(renderPage({
      title: "Unsubscribe — invalid link",
      body: `<h1>Unsubscribe link expired or invalid</h1>
        <p class="err">This unsubscribe link couldn't be verified. It may have been copied incorrectly. If you continue to receive messages, reply STOP and we'll add you manually.</p>`,
    }));
    return;
  }
  // Render confirmation page with a POST form. We do NOT auto-suppress on
  // GET because some corporate scanners pre-fetch every URL in inbound
  // mail — that would unsubscribe everyone before they ever read the
  // message. Gmail's RFC 8058 one-click POST is handled separately below.
  res.type("html").send(renderPage({
    title: "Unsubscribe from Kojie Talent Scout",
    body: `<h1>Confirm unsubscribe</h1>
      <p>Click below to stop receiving recruiting outreach from Kojie AI. This takes effect immediately and applies to all future emails.</p>
      <form method="POST" action="/api/unsubscribe">
        <input type="hidden" name="t" value="${token.replace(/"/g, "&quot;")}"/>
        <button type="submit">Unsubscribe me</button>
      </form>`,
  }));
});

router.post("/unsubscribe", async (req: Request, res: Response): Promise<void> => {
  // Accept token from either form body (GET-then-POST flow) or query
  // string (RFC 8058 one-click: mail clients POST to the URL in the
  // List-Unsubscribe-Post header).
  const token = String((req.body && req.body.t) || req.query.t || "");
  const payload = verifyUnsubscribeToken(token);
  if (!payload) {
    res.status(400).type("html").send(renderPage({
      title: "Unsubscribe — invalid link",
      body: `<h1>Invalid link</h1><p class="err">We couldn't verify this unsubscribe link.</p>`,
    }));
    return;
  }
  try {
    const [contact] = await db.select({
      email: recruitingContactsTable.email,
    }).from(recruitingContactsTable).where(eq(recruitingContactsTable.id, payload.contactId)).limit(1);
    const email = contact?.email ?? null;
    if (email) {
      await suppress({
        email,
        channel: "email",
        reason: "unsubscribe",
        source: "unsubscribe-link",
        notes: `messageId=${payload.messageId ?? "n/a"} iat=${payload.iat}`,
      });
    }
    console.info(JSON.stringify({
      ts: new Date().toISOString(), type: "AUDIT", action: "unsubscribe.applied",
      contactId: payload.contactId, messageId: payload.messageId, hadEmail: !!email,
    }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(JSON.stringify({ ts: new Date().toISOString(), type: "ERROR", action: "unsubscribe.failed", error: msg, contactId: payload.contactId }));
    res.status(500).type("html").send(renderPage({
      title: "Unsubscribe — error",
      body: `<h1>Something went wrong</h1><p class="err">We couldn't record your request. Please reply STOP to the email and we'll handle it manually.</p>`,
    }));
    return;
  }
  res.type("html").send(renderPage({
    title: "Unsubscribed",
    body: `<h1 class="ok">You're unsubscribed</h1>
      <p>You won't receive further recruiting emails from Kojie AI. It can take a few minutes for messages already in flight to clear the queue.</p>`,
  }));
});

export default router;
