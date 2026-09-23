// ─────────────────────────────────────────────────────────────────────────────
//  gmailSend.ts — outbound SMTP via Gmail App Password.
//
//  Companion to routes/gmail.ts (which uses IMAP for inbound). Same secret
//  pair: GMAIL_EMAIL + GMAIL_APP_PASSWORD. We deliberately do NOT use OAuth
//  here — the App Password flow is the documented, in-place pattern across
//  this codebase and keeps recruiter outreach independent of the per-user
//  Resend integration.
//
//  Why a dedicated file (vs. reusing emailService.ts): emailService.ts is
//  Resend-backed and used by the rest of the app. Recruiter outreach must
//  go from the recruiter's Gmail (so replies land in their inbox where
//  recruiterMailScheduler.ts can detect them), not from a Resend sender.
// ─────────────────────────────────────────────────────────────────────────────

import nodemailer, { type Transporter } from "nodemailer";

const SMTP_HOST = "smtp.gmail.com";
const SMTP_PORT = 465; // implicit TLS

export function isGmailSendConfigured(): boolean {
  return !!(process.env.GMAIL_EMAIL && process.env.GMAIL_APP_PASSWORD);
}

// Candidate outreach must be sent by the mailbox that receives the replies.
// Never substitute the generic Resend sender or another configured Gmail
// account: doing so misrepresents the sender and breaks IMAP reply tracking.
export const CANDIDATE_MAILBOX_EMAIL = "casey.williams@brownfederalservices.com";
export function isCandidateMailboxReady(email: string | undefined, hasPassword: boolean): boolean {
  return email?.trim().toLowerCase() === CANDIDATE_MAILBOX_EMAIL && hasPassword;
}
export function isCandidateGmailConfigured(): boolean {
  return isCandidateMailboxReady(process.env.GMAIL_EMAIL, !!process.env.GMAIL_APP_PASSWORD);
}

let cachedTransporter: Transporter | null = null;
let cachedCredsKey: string | null = null;

function getTransporter(): Transporter {
  const email = process.env.GMAIL_EMAIL ?? "";
  const password = process.env.GMAIL_APP_PASSWORD ?? "";
  const key = `${email}:${password.length}`;
  if (cachedTransporter && cachedCredsKey === key) return cachedTransporter;
  cachedTransporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: true,
    auth: { user: email, pass: password },
  });
  cachedCredsKey = key;
  return cachedTransporter;
}

export interface GmailSendInput {
  to: string;
  subject: string;
  text: string;
  html: string;
  fromName?: string;
  replyTo?: string;
  /**
   * Extra RFC 5322 headers — used for CAN-SPAM List-Unsubscribe and
   * RFC 8058 List-Unsubscribe-Post (Gmail bulk-sender requirement).
   */
  headers?: Record<string, string>;
}

export interface GmailSendResult {
  /** RFC 2822 Message-ID returned by Gmail (without the angle brackets). */
  messageId: string;
  /** SMTP response string for audit. */
  response: string;
}

/**
 * Sends a single email through Gmail SMTP and returns the canonicalized
 * Message-ID. Nodemailer returns the header form `<...@gmail.com>`; we strip
 * the angle brackets so the value matches what arrives back as `In-Reply-To`
 * in a reply (some clients include brackets, some don't — we store the
 * naked id and compare both forms in the poller).
 */
export async function sendGmail(input: GmailSendInput): Promise<GmailSendResult> {
  if (!isGmailSendConfigured()) {
    throw new Error("Gmail not configured: set GMAIL_EMAIL and GMAIL_APP_PASSWORD");
  }
  const t = getTransporter();
  const from = input.fromName
    ? `"${input.fromName.replace(/"/g, "'")}" <${process.env.GMAIL_EMAIL}>`
    : process.env.GMAIL_EMAIL!;
  const info = await t.sendMail({
    from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    replyTo: input.replyTo,
    headers: input.headers,
  });
  const raw = String(info.messageId ?? "");
  const messageId = raw.replace(/^<|>$/g, "");
  return { messageId, response: String(info.response ?? "") };
}
