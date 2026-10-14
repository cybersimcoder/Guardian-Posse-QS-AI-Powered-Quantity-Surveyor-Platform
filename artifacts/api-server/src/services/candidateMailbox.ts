import { createHash } from "node:crypto";

// Dedicated recruiting identity. Shared Gmail is intentionally never a fallback.
export const CANDIDATE_MAILBOX_EMAIL = "casey.williams@brownfederalservices.com";
export const CANDIDATE_MAILBOX_SECRET_KEYS = [
  "TALENT_SCOUT_GMAIL_EMAIL", "TALENT_SCOUT_GMAIL_APP_PASSWORD",
] as const;

export function isCandidateMailboxReady(email: string | undefined, hasPassword: boolean): boolean {
  return email?.trim().toLowerCase() === CANDIDATE_MAILBOX_EMAIL && hasPassword;
}

export function candidateMailboxCredentials(env: NodeJS.ProcessEnv = process.env): {
  email: string; password: string;
} | null {
  const email = env.TALENT_SCOUT_GMAIL_EMAIL?.trim().toLowerCase();
  const password = env.TALENT_SCOUT_GMAIL_APP_PASSWORD;
  if (!isCandidateMailboxReady(email, Boolean(password?.trim()))) return null;
  return { email: email!, password: password! };
}

/** Namespace IMAP positions by authenticated inbox AND UIDVALIDITY, never by UID alone. */
export function candidateMailboxUidPrefix(email: string, uidValidity: string): string {
  if (!isCandidateMailboxReady(email, true)) throw new Error("candidate_mailbox_identity_mismatch");
  if (!/^[1-9]\d*$/.test(uidValidity)) throw new Error("candidate_mailbox_uidvalidity_missing");
  const digest = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  return `talent-mail:v1:${digest}:${uidValidity}:`;
}

export function candidateMailboxUidKey(prefix: string, uid: number): string {
  if (!Number.isSafeInteger(uid) || uid < 1) throw new Error("candidate_mailbox_uid_invalid");
  return `${prefix}${uid}`;
}
