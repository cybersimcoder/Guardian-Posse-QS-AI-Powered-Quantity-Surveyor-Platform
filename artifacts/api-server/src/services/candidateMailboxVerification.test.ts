import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CANDIDATE_MAILBOX_EMAIL } from "./candidateMailbox.js";
const mocked = vi.hoisted(() => ({
  smtp: vi.fn(), construct: vi.fn(), connect: vi.fn(), lock: vi.fn(), release: vi.fn(),
  close: vi.fn(), on: vi.fn(), mailbox: { readOnly: true, uidValidity: 42 },
}));
vi.mock("./gmailSend.js", () => ({ verifyCandidateGmailTransport: mocked.smtp }));
vi.mock("imapflow", () => ({
  ImapFlow: class {
    constructor(options: unknown) { mocked.construct(options); }
    on = mocked.on; connect = mocked.connect; getMailboxLock = mocked.lock; close = mocked.close;
    get mailbox() { return mocked.mailbox; }
  },
}));
import { verifyCandidateMailboxAccess } from "./candidateMailboxVerification.js";

beforeEach(() => {
  vi.stubEnv("TALENT_SCOUT_GMAIL_EMAIL", CANDIDATE_MAILBOX_EMAIL);
  vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "synthetic-only-password");
  mocked.smtp.mockResolvedValue(undefined);
  mocked.connect.mockResolvedValue(undefined);
  mocked.lock.mockResolvedValue({ release: mocked.release });
  mocked.mailbox.readOnly = true;
  mocked.mailbox.uidValidity = 42;
});
afterEach(() => vi.unstubAllEnvs());
it("uses only dedicated authentication, opens read-only, validates UIDVALIDITY and always releases/closes", async () => {
  await verifyCandidateMailboxAccess();
  expect(mocked.smtp).toHaveBeenCalledOnce();
  expect(mocked.construct).toHaveBeenCalledWith(expect.objectContaining({
    auth: { user: CANDIDATE_MAILBOX_EMAIL, pass: "synthetic-only-password" },
    logger: false, connectionTimeout: 15000, socketTimeout: 30000,
  }));
  expect(mocked.lock).toHaveBeenCalledWith("INBOX", { readOnly: true });
  expect(mocked.release).toHaveBeenCalledOnce();
  expect(mocked.close).toHaveBeenCalledOnce();
});
it("does not contact any provider without dedicated credentials", async () => {
  vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "");
  await expect(verifyCandidateMailboxAccess()).rejects.toThrow("not_configured");
  expect(mocked.smtp).not.toHaveBeenCalled();
  expect(mocked.construct).not.toHaveBeenCalled();
});
it("does not contact IMAP if SMTP authentication fails", async () => {
  mocked.smtp.mockRejectedValueOnce(new Error("synthetic SMTP failure"));
  await expect(verifyCandidateMailboxAccess()).rejects.toThrow("synthetic SMTP failure");
  expect(mocked.construct).not.toHaveBeenCalled();
});
it("closes failed IMAP sockets without opening or downloading the inbox", async () => {
  mocked.connect.mockRejectedValueOnce(new Error("synthetic IMAP failure"));
  await expect(verifyCandidateMailboxAccess()).rejects.toThrow("synthetic IMAP failure");
  expect(mocked.lock).not.toHaveBeenCalled();
  expect(mocked.close).toHaveBeenCalledOnce();
});
it("rejects a writable mailbox and a missing UIDVALIDITY", async () => {
  mocked.mailbox.readOnly = false;
  await expect(verifyCandidateMailboxAccess()).rejects.toThrow("read_only_inbox_admission_failed");
  mocked.mailbox.readOnly = true;
  mocked.mailbox.uidValidity = 0;
  await expect(verifyCandidateMailboxAccess()).rejects.toThrow("uidvalidity_missing");
  expect(mocked.release).toHaveBeenCalledTimes(2);
  expect(mocked.close).toHaveBeenCalledTimes(2);
});
