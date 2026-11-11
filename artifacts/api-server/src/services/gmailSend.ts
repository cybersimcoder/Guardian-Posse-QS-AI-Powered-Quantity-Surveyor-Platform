// ─────────────────────────────────────────────────────────────────────────────
//  gmailSend.ts — outbound SMTP via Gmail App Password.
//
//  Shared workflows retain GMAIL_EMAIL + GMAIL_APP_PASSWORD. Candidate
//  outreach uses a separate TALENT_SCOUT_GMAIL_* credential pair and never
//  falls back to the shared account. Both use native SMTP App Passwords.
//
//  Why a dedicated file (vs. reusing emailService.ts): emailService.ts is
//  Resend-backed and used by the rest of the app. Candidate outreach must
//  go from its approved dedicated inbox where recruiterMailScheduler.ts
//  detects replies, not from a Resend sender or the shared Gmail account.
// ─────────────────────────────────────────────────────────────────────────────

import nodemailer, { type Transporter } from "nodemailer";
import { candidateMailboxCredentials } from "./candidateMailbox.js";
export { CANDIDATE_MAILBOX_EMAIL, isCandidateMailboxReady } from "./candidateMailbox.js";

const SMTP_HOST = "smtp.gmail.com";
const SMTP_PORT = 465; // implicit TLS

export function isGmailSendConfigured(): boolean {
  return !!(process.env.GMAIL_EMAIL && process.env.GMAIL_APP_PASSWORD);
}

// Candidate outreach must be sent by the mailbox that receives the replies.
// Never substitute the generic Resend sender or another configured Gmail
// account: doing so misrepresents the sender and breaks IMAP reply tracking.
export function isCandidateGmailConfigured(): boolean {
  return candidateMailboxCredentials() !== null;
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
  return sendWithTransport(input, getTransporter(), process.env.GMAIL_EMAIL!);
}

function candidateTransport(): { transporter: Transporter; email: string } {
  const creds = candidateMailboxCredentials();
  if (!creds) {
    throw new Error("Candidate Gmail not configured: set TALENT_SCOUT_GMAIL_EMAIL and TALENT_SCOUT_GMAIL_APP_PASSWORD for the approved recruiting mailbox");
  }
  // Fresh credentials for each operation; rotation never reuses an old transport.
  return {
    email: creds.email,
    transporter: nodemailer.createTransport({
      host: SMTP_HOST, port: SMTP_PORT, secure: true,
      auth: { user: creds.email, pass: creds.password },
      connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
    }),
  };
}

/** Candidate outreach only; deliberately independent of shared Gmail workflows. */
export async function sendCandidateGmail(input: GmailSendInput): Promise<GmailSendResult> {
  const { transporter, email } = candidateTransport();
  try {
    return await sendWithTransport(input, transporter, email);
  } finally {
    transporter.close();
  }
}

/** Authenticate SMTP without delivering any message. */
export async function verifyCandidateGmailTransport(): Promise<void> {
  const { transporter } = candidateTransport();
  try {
    await transporter.verify();
  } finally {
    transporter.close();
  }
}

async function sendWithTransport(input: GmailSendInput, t: Transporter, email: string): Promise<GmailSendResult> {
  const from = input.fromName
    ? `"${input.fromName.replace(/"/g, "'")}" <${email}>`
    : email;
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
