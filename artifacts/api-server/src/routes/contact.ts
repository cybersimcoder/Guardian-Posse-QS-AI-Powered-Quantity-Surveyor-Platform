// Contact form submission — public endpoint.
// Accepts name, email, verticals[], and an optional message.
// Sends an internal alert to kojie@guardianposse.com via Resend (dormant-until-configured).
// Also fires a Twilio SMS alert through the existing leadAlert channel.
// Persists the submission as a lead record so it surfaces in the CRM pipeline.

import { Router } from "express";
import { z } from "zod";
import { sendEmail, isEmailConfigured } from "../emailService.js";
import { sendLeadAlert } from "../lib/leadAlert.js";
import { db, leadsTable } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

const CONTACT_TO = "kojie@guardianposse.com";

const contactSchema = z.object({
  name:      z.string().min(1).max(120).trim(),
  email:     z.string().email().max(254).trim(),
  verticals: z.array(z.string().min(1).max(80)).min(1).max(20),
  message:   z.string().max(2000).trim().optional(),
});

// POST /contact
router.post("/contact", async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid form data", details: parsed.error.flatten() });
  }

  const { name, email, verticals, message } = parsed.data;
  const ts = new Date().toLocaleString("en-US", { timeZone: "America/Chicago", hour12: true });

  if (isEmailConfigured()) {
    const verticalList = verticals.map(v => `• ${v}`).join("\n");
    const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><style>
body{margin:0;padding:0;background:#0a0f1c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#e2e8f0;}
.wrap{max-width:560px;margin:0 auto;background:#0d1220;border:1px solid #1e293b;border-radius:12px;overflow:hidden;}
.hdr{padding:28px 32px 20px;background:#0a0f1c;border-bottom:1px solid #1e293b;}
.logo{font-size:18px;font-weight:900;color:#fff;letter-spacing:2px;margin:0;}
.logo span{color:#00e5ff;}
.sub{font-size:11px;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:1px;margin:4px 0 0;}
.body{padding:28px 32px;}
.label{font-size:10px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:0 0 4px;}
.val{font-size:15px;color:#e2e8f0;margin:0 0 20px;}
.vlist{font-size:13px;color:#00e5ff;font-family:monospace;white-space:pre-line;margin:0 0 20px;background:#0a0f1c;border:1px solid #1e293b;border-radius:6px;padding:12px 16px;}
.msg{font-size:13px;color:#94a3b8;line-height:1.6;background:#0a0f1c;border:1px solid #1e293b;border-radius:6px;padding:12px 16px;margin:0 0 20px;white-space:pre-wrap;}
.ftr{padding:16px 32px;border-top:1px solid #1e293b;font-size:11px;color:#334155;text-align:center;}
</style></head>
<body>
<div class="wrap">
  <div class="hdr">
    <p class="logo">GUARDIAN POSSE<span>™</span></p>
    <p class="sub">New contact form submission — VeriGate</p>
  </div>
  <div class="body">
    <p class="label">From</p>
    <p class="val">${escHtml(name)} &lt;${escHtml(email)}&gt;</p>
    <p class="label">Verticals of interest</p>
    <pre class="vlist">${verticals.map(v => `• ${escHtml(v)}`).join("\n")}</pre>
    ${message ? `<p class="label">Message</p><pre class="msg">${escHtml(message)}</pre>` : ""}
    <p class="label">Received</p>
    <p class="val">${escHtml(ts)} CT</p>
  </div>
  <div class="ftr">Guardian Posse, LLC &middot; guardianposse.com &middot; kojie@guardianposse.com</div>
</div>
</body>
</html>`.trim();

    const text = [
      `New contact form — Guardian Posse`,
      ``,
      `From: ${name} <${email}>`,
      ``,
      `Verticals of interest:`,
      verticalList,
      message ? `\nMessage:\n${message}` : "",
      ``,
      `Received: ${ts} CT`,
    ].join("\n");

    sendEmail({
      to:          CONTACT_TO,
      subject:     `New contact: ${name} — ${verticals.slice(0, 2).join(", ")}`,
      html,
      text,
      replyTo:     email,
      fromName:    "Guardian Posse Contact Form",
    }).catch(err => console.error("[contact] email failed (non-fatal):", err));
  } else {
    console.warn("[contact] RESEND_API_KEY not set — email dormant, form submission logged only.");
  }

  // Persist as a lead record so it surfaces in the CRM pipeline — fire-and-forget
  db.insert(leadsTable)
    .values({
      email: email.toLowerCase(),
      name,
      source: "contact-form",
      message: [verticals.join(", "), message].filter(Boolean).join("\n\n").slice(0, 2000),
      followupStage: "new",
    })
    .onConflictDoUpdate({
      target: leadsTable.email,
      set: {
        name,
        source: sql`COALESCE(${leadsTable.source}, 'contact-form')`,
        message: sql`COALESCE(NULLIF(${leadsTable.message}, ''), ${[verticals.join(", "), message].filter(Boolean).join("\n\n").slice(0, 2000)})`,
      },
    })
    .catch(err => console.error("[contact] lead persist failed (non-fatal):", err));

  // SMS alert — fire-and-forget
  sendLeadAlert({
    name,
    email,
    source:          "contact-form",
    magnetDownloaded: verticals.slice(0, 2).join(", "),
  }).catch(() => {});

  return res.status(200).json({ ok: true });
});

function escHtml(s: string): string {
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

export default router;
