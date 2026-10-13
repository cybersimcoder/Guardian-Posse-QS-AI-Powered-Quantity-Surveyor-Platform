/**
 * Authentication-only preflight. Does NOT send mail, download messages,
 * modify inbox flags, import replies, or connect to the application database.
 */
import { ImapFlow } from "imapflow";
import { candidateMailboxCredentials, candidateMailboxUidPrefix } from "../src/services/candidateMailbox.js";
import { verifyCandidateGmailTransport } from "../src/services/gmailSend.js";

const credentials = candidateMailboxCredentials();
if (!credentials) {
  console.error(JSON.stringify({
    ok: false, stage: "configuration",
    reason: "Dedicated TALENT_SCOUT_GMAIL_* credentials missing or approved mailbox identity mismatched",
  }));
  process.exitCode = 1;
} else {
  let stage = "smtp-authentication";
  let client: ImapFlow | null = null;
  try {
    await verifyCandidateGmailTransport();
    stage = "imap-authentication";
    client = new ImapFlow({
      host: "imap.gmail.com", port: 993, secure: true, logger: false,
      auth: { user: credentials.email, pass: credentials.password },
      connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
    });
    // Socket events must not escape after a failed connection.
    client.on("error", () => {});
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const mailbox = client.mailbox;
      candidateMailboxUidPrefix(credentials.email, mailbox ? String(mailbox.uidValidity ?? "") : "");
    } finally {
      lock.release();
    }
    console.info(JSON.stringify({
      ok: true, smtpAuthenticated: true, imapAuthenticated: true,
      approvedMailbox: true, inboxReadOnly: true,
      messagesSent: 0, messagesDownloaded: 0, databaseWrites: 0,
    }));
  } catch {
    // Never print provider exception text, credential values or inbox contents.
    console.error(JSON.stringify({
      ok: false, stage, reason: "Mailbox authentication or read-only INBOX admission failed",
      messagesSent: 0, databaseWrites: 0,
    }));
    process.exitCode = 1;
  } finally {
    client?.close();
  }
}
