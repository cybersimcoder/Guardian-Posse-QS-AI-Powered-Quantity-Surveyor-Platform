import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { CANDIDATE_MAILBOX_EMAIL } from "./candidateMailbox.js";
import previewScouts from "../lib/recruiterPreviewArchivePlan.json";
import jobs from "../lib/recruiterPartnerJobClosurePlan.json";

const mocks = vi.hoisted(() => ({ execute: vi.fn(), insert: vi.fn(), values: vi.fn(), verify: vi.fn() }));
vi.mock("@workspace/db", () => ({
  db: { execute: mocks.execute, insert: mocks.insert }, auditLogsTable: {},
}));
vi.mock("./candidateMailboxVerification.js", () => ({ verifyCandidateMailboxAccess: mocks.verify }));
import {
  mailboxAuthenticationStatus, readinessCredentialBinding, readinessScope, summarizeRetirement,
  getRecruiterReadiness, checkRecruiterMailboxAccess,
} from "./recruiterReadiness.js";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("REPLIT_DEV_DOMAIN", "synthetic-preview.example.test");
  vi.stubEnv("TALENT_SCOUT_GMAIL_EMAIL", "");
  vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "");
  vi.stubEnv("SESSION_SECRET", "synthetic-binding-key");
  mocks.insert.mockReturnValue({ values: mocks.values });
  mocks.values.mockResolvedValue(undefined);
  mocks.verify.mockResolvedValue(undefined);
  mocks.execute.mockImplementation(async query => {
    const text = new PgDialect().sqlToQuery(query).sql;
    if (text.includes("count(*)")) return { rows: [{ total: 3 }] };
    if (text.includes("recruiter_sequences")) return { rows: previewScouts.map(row => ({ id: row.id, status: "archived" })) };
    if (text.includes("recruiting_jobs")) return { rows: jobs.development.map(row => ({ id: row.id, status: "closed" })) };
    return { rows: [] };
  });
});
afterEach(() => vi.unstubAllEnvs());
function configure() {
  vi.stubEnv("TALENT_SCOUT_GMAIL_EMAIL", CANDIDATE_MAILBOX_EMAIL);
  vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "synthetic-password");
}

describe("readiness evidence predicates", () => {
  it("separates preview, published and excluded native runtimes", () => {
    expect(readinessScope({ NODE_ENV: "production", REPLIT_DEPLOYMENT: "1" })).toBe("published");
    expect(readinessScope({ NODE_ENV: "development", REPLIT_DEV_DOMAIN: "synthetic" })).toBe("preview");
    expect(readinessScope({ NODE_ENV: "production" })).toBe("native");
  });
  it("does not promote credential presence into authentication", () => {
    expect(mailboxAuthenticationStatus(true, "binding", null).authenticationStatus).toBe("not_verified");
    expect(mailboxAuthenticationStatus(false, "binding", null).authenticationStatus).toBe("not_configured");
  });
  it("rejects changed, malformed, future and expired observations", () => {
    const now = Date.now();
    const observation = { version: 1, binding: "same", verified: true, checkedAt: new Date(now - 1000).toISOString() };
    expect(mailboxAuthenticationStatus(true, "same", observation, now).authenticationStatus).toBe("verified");
    expect(mailboxAuthenticationStatus(true, "changed", observation, now).authenticationStatus).toBe("not_verified");
    expect(mailboxAuthenticationStatus(true, null, observation, now).authenticationStatus).toBe("not_verified");
    expect(mailboxAuthenticationStatus(true, "same", { ...observation, version: 9 }, now).authenticationStatus).toBe("not_verified");
    expect(mailboxAuthenticationStatus(true, "same", { ...observation, checkedAt: "bad" }, now).authenticationStatus).toBe("not_verified");
    expect(mailboxAuthenticationStatus(true, "same", { ...observation, checkedAt: new Date(now + 1).toISOString() }, now).authenticationStatus).toBe("not_verified");
    expect(mailboxAuthenticationStatus(true, "same", observation, now + 25 * 3600 * 1000).authenticationStatus).toBe("stale");
    expect(mailboxAuthenticationStatus(true, "same", { ...observation, verified: false }, now).authenticationStatus).toBe("failed");
  });
  it("invalidates observations after password or binding-key rotation", () => {
    configure();
    const first = readinessCredentialBinding();
    vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "another-synthetic-password");
    expect(readinessCredentialBinding()).not.toBe(first);
    vi.stubEnv("SESSION_SECRET", "");
    expect(readinessCredentialBinding()).toBeNull();
  });
  it("does not count missing or changed reviewed records as retired", () => {
    expect(summarizeRetirement([1, 2, 3], [{ id: 1, status: "archived" }, { id: 2, status: "active" }, { id: 999, status: "archived" }], "archived"))
      .toEqual({ approved: 3, retired: 1, missing: 1, remaining: 1 });
  });
});

describe("readiness reads and explicit mailbox verification", () => {
  it("returns real scoped cleanup counts, blocked credentials and no secret/binding values", async () => {
    const snapshot = await getRecruiterReadiness();
    expect(snapshot.scope).toBe("preview");
    expect(snapshot.summaryState).toBe("blocked");
    expect(snapshot.cleanup).toMatchObject({ approvedScouts: 39, archivedScouts: 39, activeOperatorScouts: 3 });
    expect(snapshot.mailbox.authenticationStatus).toBe("not_configured");
    expect(snapshot.checks.find(check => check.id === "runtime")?.status).toBe("pending");
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(JSON.stringify(snapshot)).not.toContain("synthetic-binding-key");
    const query = new PgDialect().sqlToQuery(mocks.execute.mock.calls[0][0]);
    expect(query.params[0]).toBe(JSON.stringify(previewScouts.map(row => row.id)));
  });
  it("fails explicitly if a read source is unavailable rather than returning a passing fallback", async () => {
    mocks.execute.mockRejectedValueOnce(new Error("synthetic DB outage"));
    await expect(getRecruiterReadiness()).rejects.toThrow("synthetic DB outage");
  });
  it("does not contact the mailbox when dedicated credentials are missing", async () => {
    await expect(checkRecruiterMailboxAccess("synthetic-missing@example.test")).rejects.toMatchObject({ statusCode: 503 });
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });
  it("persists an authentication-only observation without returning the binding", async () => {
    configure();
    const snapshot = await checkRecruiterMailboxAccess("synthetic-success@example.test");
    expect(mocks.verify).toHaveBeenCalledOnce();
    expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "TALENT_MAIL_AUTH_OBSERVATION",
      metadata: expect.objectContaining({ version: 1, scope: "preview", verified: true, binding: readinessCredentialBinding() }),
    }));
    expect(JSON.stringify(snapshot)).not.toContain(readinessCredentialBinding());
    await expect(checkRecruiterMailboxAccess("synthetic-success@example.test")).rejects.toMatchObject({ statusCode: 429 });
  });
  it("persists a masked failure and returns non-success, never provider details", async () => {
    configure();
    mocks.verify.mockRejectedValueOnce(new Error("synthetic password/private provider detail"));
    await expect(checkRecruiterMailboxAccess("synthetic-failure@example.test")).rejects.toMatchObject({
      statusCode: 503, message: "Mailbox access failed. The masked failure was recorded; no email was sent.",
    });
    expect(mocks.values).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({ verified: false }),
    }));
    expect(JSON.stringify(mocks.values.mock.calls)).not.toContain("private provider detail");
  });
  it("does not accept an unpersisted observation or credentials changed during a check", async () => {
    configure();
    mocks.values.mockRejectedValueOnce(new Error("synthetic persistence failure"));
    await expect(checkRecruiterMailboxAccess("synthetic-store-failure@example.test")).rejects.toThrow("synthetic persistence failure");
    mocks.verify.mockImplementationOnce(async () => { vi.stubEnv("TALENT_SCOUT_GMAIL_APP_PASSWORD", "rotated-during-check"); });
    mocks.values.mockClear();
    await expect(checkRecruiterMailboxAccess("synthetic-rotated@example.test")).rejects.toMatchObject({ statusCode: 503 });
    expect(mocks.values).not.toHaveBeenCalled();
  });
});
