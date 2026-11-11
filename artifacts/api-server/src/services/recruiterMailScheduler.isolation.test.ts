import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { Readable } from "node:stream";
import { CANDIDATE_MAILBOX_EMAIL, candidateMailboxUidPrefix } from "./candidateMailbox.js";

const mocks = vi.hoisted(() => ({
  execute: vi.fn(), select: vi.fn(), transaction: vi.fn(),
  connect: vi.fn(), close: vi.fn(), search: vi.fn(), download: vi.fn(),
  release: vi.fn(), on: vi.fn(), getMailboxLock: vi.fn(),
  validity: "101", clientOptions: vi.fn(),
}));
vi.mock("@workspace/db", () => ({
  db: { execute: mocks.execute, select: mocks.select, transaction: mocks.transaction },
  recruiterMessagesTable: { resendMessageId: "resend_message_id" },
  recruitingContactsTable: {}, recruitingPipelineStageEventsTable: {},
}));
vi.mock("./scoutPriorities.js", () => ({ ensureScoutPriorityTables: vi.fn() }));
vi.mock("./governedOutcomeEmitter.js", () => ({ emitPersistedOutcome: vi.fn() }));
vi.mock("imapflow", () => ({
  ImapFlow: class {
    constructor(options: unknown) { mocks.clientOptions(options); }
    get mailbox() { return { uidValidity: mocks.validity }; }
    on = mocks.on; connect = mocks.connect; close = mocks.close;
    search = mocks.search; download = mocks.download; getMailboxLock = mocks.getMailboxLock;
  },
}));

beforeEach(() => {
  vi.resetModules();
  mocks.validity = "101";
  mocks.connect.mockResolvedValue(undefined);
  mocks.search.mockResolvedValue([]);
  mocks.execute.mockResolvedValue({ rows: [{ max_uid: null }] });
  mocks.getMailboxLock.mockResolvedValue({ release: mocks.release });
  mocks.select.mockReturnValue({
    from: () => ({ where: () => ({ limit: async () => [] }) }),
  });
  vi.stubEnv("TALENT_SCOUT_GMAIL_EMAIL", CANDIDATE_MAILBOX_EMAIL);
  vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "synthetic-dedicated");
  vi.stubEnv("GMAIL_EMAIL", "unrelated@example.test");
  vi.stubEnv("GMAIL_APP_PASSWORD", "synthetic-shared");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("reply polling isolation (mock mailbox, no live writes)", () => {
  it("does not connect with shared-only credentials", async () => {
    vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "");
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toEqual({ ran: false, reason: "not_configured" });
    expect(mocks.connect).not.toHaveBeenCalled();
  });
  it("rejects a dedicated credential pair for an unapproved mailbox", async () => {
    vi.stubEnv("TALENT_SCOUT_GMAIL_EMAIL", "unapproved@example.test");
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toEqual({ ran: false, reason: "not_configured" });
    expect(mocks.connect).not.toHaveBeenCalled();
  });
  it("uses the dedicated account, a read-only inbox, and an exact namespaced watermark", async () => {
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    mocks.execute.mockResolvedValueOnce({ rows: [{ max_uid: "23" }] });
    expect(await triggerPollOnce()).toMatchObject({ ran: true, lastSeenUid: 23 });
    expect(mocks.clientOptions).toHaveBeenCalledWith(expect.objectContaining({
      logger: false, auth: { user: CANDIDATE_MAILBOX_EMAIL, pass: "synthetic-dedicated" },
    }));
    expect(mocks.getMailboxLock).toHaveBeenCalledWith("INBOX", { readOnly: true });
    expect(mocks.search).toHaveBeenCalledWith({ uid: "24:*" }, { uid: true });
    const query = new PgDialect().sqlToQuery(mocks.execute.mock.calls[0][0]);
    expect(query.sql).toContain("gmail_uid LIKE");
    expect(query.params).toContain(candidateMailboxUidPrefix(CANDIDATE_MAILBOX_EMAIL, "101") + "%");
    expect(mocks.release).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledOnce();
  });
  it("resets the watermark on UIDVALIDITY change rather than skipping the new epoch", async () => {
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    mocks.execute.mockResolvedValueOnce({ rows: [{ max_uid: "999" }] });
    await triggerPollOnce();
    mocks.validity = "102";
    await triggerPollOnce();
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    expect(mocks.search).toHaveBeenNthCalledWith(2, { uid: "1:*" }, { uid: true });
  });
  it("rejects missing UIDVALIDITY before searching or writing", async () => {
    mocks.validity = "";
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toMatchObject({ ran: false, reason: "failed" });
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.close).toHaveBeenCalledOnce();
  });
  it("closes failed authentication sockets and never restores or searches the mailbox", async () => {
    mocks.connect.mockRejectedValueOnce(Object.assign(new Error("synthetic auth failed"), { authenticationFailed: true }));
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toMatchObject({ ran: false, reason: "failed" });
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.close).toHaveBeenCalledOnce();
  });
  it("retries a failed watermark read instead of caching a successful restoration", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("synthetic DB failure"));
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toMatchObject({ ran: false, reason: "failed" });
    expect(mocks.search).not.toHaveBeenCalled();
    expect(await triggerPollOnce()).toMatchObject({ ran: true });
    expect(mocks.execute).toHaveBeenCalledTimes(2);
  });
  it("does not advance the watermark when inbound processing fails", async () => {
    mocks.search.mockResolvedValue([1]);
    mocks.download.mockImplementation(async () => ({ content: Readable.from([
      Buffer.from("In-Reply-To: <synthetic@example.test>\r\nSubject: Reply\r\n\r\nSynthetic reply"),
    ]) }));
    mocks.select.mockImplementationOnce(() => { throw new Error("synthetic insert prerequisite failure"); });
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toMatchObject({ ran: true, lastSeenUid: 0, matched: 0 });
    await triggerPollOnce();
    expect(mocks.search).toHaveBeenNthCalledWith(2, { uid: "1:*" }, { uid: true });
  });
  it("persists matched inbound messages with the full scoped key, not a legacy numeric UID", async () => {
    const outbound = {
      id: 10, sequenceId: 3, contactId: 4, runId: null, status: "sent", approvedBy: null,
      subject: "Synthetic role", bodyMd: "Synthetic outreach",
    };
    const chain = (rows: unknown[]) => ({
      from: () => ({ where: () => ({ limit: async () => rows }) }),
    });
    mocks.select.mockReturnValueOnce(chain([outbound]))
      .mockReturnValueOnce(chain([{ fullName: "Synthetic Candidate" }]));
    mocks.search.mockResolvedValue([1]);
    mocks.download.mockImplementation(async () => ({ content: Readable.from([
      Buffer.from("In-Reply-To: <synthetic@example.test>\r\nSubject: Reply\r\n\r\nSynthetic reply"),
    ]) }));
    const values = vi.fn().mockReturnValue({ returning: async () => [{ id: 500 }] });
    const tx = {
      insert: () => ({ values }),
      update: () => ({ set: () => ({ where: async () => [] }) }),
      select: () => chain([{ ownerEmail: "synthetic-owner@example.test" }]),
      execute: vi.fn().mockResolvedValue({ rows: [] }),
    };
    mocks.transaction.mockImplementationOnce(async (callback: (tx: unknown) => Promise<void>) => callback(tx));
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toMatchObject({ ran: true, lastSeenUid: 1, matched: 1 });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      gmailUid: candidateMailboxUidPrefix(CANDIDATE_MAILBOX_EMAIL, "101") + "1",
      status: "inbound",
    }));
  });
  it("treats a scoped unique-key conflict as a duplicate without importing another row", async () => {
    mocks.search.mockResolvedValue([1]);
    mocks.download.mockImplementation(async () => ({ content: Readable.from([
      Buffer.from("In-Reply-To: <synthetic@example.test>\r\n\r\nSynthetic reply"),
    ]) }));
    mocks.select.mockReturnValueOnce({
      from: () => ({ where: () => ({ limit: async () => [{
        id: 10, sequenceId: 3, contactId: 4, runId: null, status: "sent",
      }] }) }),
    });
    mocks.transaction.mockRejectedValueOnce(new Error("duplicate key: gmail_uid_unique"));
    const { triggerPollOnce } = await import("./recruiterMailScheduler.js");
    expect(await triggerPollOnce()).toMatchObject({ ran: true, lastSeenUid: 1, matched: 0 });
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });
  it("cancels the first delayed poll as well as recurring polls on shutdown", async () => {
    vi.useFakeTimers();
    const { startRecruiterMailScheduler, stopRecruiterMailScheduler } = await import("./recruiterMailScheduler.js");
    startRecruiterMailScheduler();
    stopRecruiterMailScheduler();
    await vi.advanceTimersByTimeAsync(6 * 60 * 1000);
    expect(mocks.connect).not.toHaveBeenCalled();
  });
});
