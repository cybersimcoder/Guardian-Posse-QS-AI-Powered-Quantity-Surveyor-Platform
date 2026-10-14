import { ImapFlow } from "imapflow";
import { candidateMailboxCredentials, candidateMailboxUidPrefix } from "./candidateMailbox.js";
import { verifyCandidateGmailTransport } from "./gmailSend.js";

/** No sends, message downloads, inbox writes, or database access. */
export async function verifyCandidateMailboxAccess(): Promise<void> {
  const credentials = candidateMailboxCredentials();
  if (!credentials) throw new Error("candidate_mailbox_not_configured");
  await verifyCandidateGmailTransport();
  const client = new ImapFlow({
    host: "imap.gmail.com", port: 993, secure: true, logger: false,
    auth: { user: credentials.email, pass: credentials.password },
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const mailbox = client.mailbox;
      if (!mailbox || mailbox.readOnly !== true) throw new Error("read_only_inbox_admission_failed");
      candidateMailboxUidPrefix(credentials.email, mailbox ? String(mailbox.uidValidity ?? "") : "");
    } finally {
      lock.release();
    }
  } finally {
    client.close();
  }
}
