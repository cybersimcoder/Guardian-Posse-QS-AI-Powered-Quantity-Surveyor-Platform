import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CANDIDATE_MAILBOX_EMAIL } from "./candidateMailbox.js";
import { isCandidateGmailConfigured, sendCandidateGmail, sendGmail, verifyCandidateGmailTransport } from "./gmailSend.js";

const mocks = vi.hoisted(() => ({
  sendMail: vi.fn().mockResolvedValue({ messageId: "<synthetic@example.test>", response: "synthetic accepted" }),
  verify: vi.fn().mockResolvedValue(true),
  close: vi.fn(),
  createTransport: vi.fn(),
}));
vi.mock("nodemailer", () => ({
  default: { createTransport: mocks.createTransport },
}));

function dedicated(password = "synthetic-dedicated") {
  vi.stubEnv("TALENT_SCOUT_GMAIL_EMAIL", CANDIDATE_MAILBOX_EMAIL);
  vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", password);
}
const input = { to: "synthetic-recipient@example.test", subject: "Synthetic", text: "Synthetic", html: "<p>Synthetic</p>" };
beforeEach(() => {
  mocks.sendMail.mockResolvedValue({ messageId: "<synthetic@example.test>", response: "synthetic accepted" });
  mocks.verify.mockResolvedValue(true);
  mocks.createTransport.mockImplementation(() => ({
    sendMail: mocks.sendMail, verify: mocks.verify, close: mocks.close,
  }));
});
afterEach(() => vi.unstubAllEnvs());

describe("Gmail transport isolation (no network, no actual sends)", () => {
  it("fails closed before constructing a transport if only shared credentials exist", async () => {
    vi.stubEnv("TALENT_SCOUT_GMAIL_EMAIL", "");
    vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "");
    vi.stubEnv("GMAIL_EMAIL", CANDIDATE_MAILBOX_EMAIL);
    vi.stubEnv("GMAIL_APP_PASSWORD", "synthetic-shared");
    expect(isCandidateGmailConfigured()).toBe(false);
    await expect(sendCandidateGmail(input)).rejects.toThrow("TALENT_SCOUT_GMAIL");
    expect(mocks.createTransport).not.toHaveBeenCalled();
  });
  it("sends candidate mail only through dedicated credentials and preserves the named sender", async () => {
    dedicated();
    vi.stubEnv("GMAIL_EMAIL", "unrelated@example.test");
    vi.stubEnv("GMAIL_APP_PASSWORD", "synthetic-shared");
    expect(isCandidateGmailConfigured()).toBe(true);
    expect(await sendCandidateGmail(input)).toEqual({
      messageId: "synthetic@example.test", response: "synthetic accepted",
    });
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      auth: { user: CANDIDATE_MAILBOX_EMAIL, pass: "synthetic-dedicated" },
    }));
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: CANDIDATE_MAILBOX_EMAIL }));
    expect(mocks.close).toHaveBeenCalledOnce();
  });
  it("leaves existing shared Gmail callers on their shared account", async () => {
    dedicated();
    vi.stubEnv("GMAIL_EMAIL", "unrelated@example.test");
    vi.stubEnv("GMAIL_APP_PASSWORD", "synthetic-shared");
    await sendGmail(input);
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      auth: { user: "unrelated@example.test", pass: "synthetic-shared" },
    }));
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: "unrelated@example.test" }));
  });
  it("uses freshly rotated dedicated credentials even if password length is unchanged", async () => {
    dedicated("synthetic-A");
    await sendCandidateGmail(input);
    dedicated("synthetic-B");
    await sendCandidateGmail(input);
    expect(mocks.createTransport).toHaveBeenNthCalledWith(2, expect.objectContaining({
      auth: { user: CANDIDATE_MAILBOX_EMAIL, pass: "synthetic-B" },
    }));
  });
  it("authenticates without sending and closes the transport on success or failure", async () => {
    dedicated();
    await verifyCandidateGmailTransport();
    expect(mocks.verify).toHaveBeenCalledOnce();
    expect(mocks.sendMail).not.toHaveBeenCalled();
    mocks.verify.mockRejectedValueOnce(new Error("synthetic authentication failed"));
    await expect(verifyCandidateGmailTransport()).rejects.toThrow("synthetic authentication failed");
    expect(mocks.close).toHaveBeenCalledTimes(2);
  });
});
