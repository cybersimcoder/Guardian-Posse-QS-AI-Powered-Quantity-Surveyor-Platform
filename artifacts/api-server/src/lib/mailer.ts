/**
 * mailer.ts — thin nodemailer wrapper for outbound Gmail SMTP alerts.
 *
 * Requires the same secrets already used by the Gmail IMAP integration:
 *   GMAIL_EMAIL        — the sending/admin address (e.g. admin@gpcybersecurity.com)
 *   GMAIL_APP_PASSWORD — a Google App Password (16-char code)
 *
 * All sends are best-effort: callers should fire-and-forget and never await
 * in a way that blocks a client response.
 */

import nodemailer from "nodemailer";

function getTransporter() {
  const user = process.env.GMAIL_EMAIL ?? "";
  const pass = process.env.GMAIL_APP_PASSWORD ?? "";
  if (!user || !pass) return null;

  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
  });
}

export interface MailAttachment {
  filename: string;
  content:  Buffer | string;
  contentType?: string;
}

export interface MailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: MailAttachment[];
}

/**
 * Send an email. Returns true on success, false on failure.
 * Never throws — all errors are logged and swallowed.
 */
export async function sendMail(opts: MailOptions): Promise<boolean> {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn("[mailer] GMAIL_EMAIL / GMAIL_APP_PASSWORD not set — email skipped.");
    return false;
  }
  const from = process.env.GMAIL_EMAIL!;
  try {
    const { replyTo, ...rest } = opts;
    await transporter.sendMail({ from, replyTo, ...rest });
    console.log(`[mailer] sent → ${opts.to} | ${opts.subject}`);
    return true;
  } catch (err) {
    console.error("[mailer] send failed (non-fatal):", (err as Error).message);
    return false;
  }
}
