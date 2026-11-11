import { describe, expect, it } from "vitest";
import {
  candidateMailboxCredentials, candidateMailboxUidKey, candidateMailboxUidPrefix,
  CANDIDATE_MAILBOX_EMAIL,
} from "./candidateMailbox.js";

describe("dedicated candidate mailbox custody", () => {
  it("never uses shared Gmail, even when shared Gmail is the approved identity", () => {
    expect(candidateMailboxCredentials({
      GMAIL_EMAIL: CANDIDATE_MAILBOX_EMAIL, GMAIL_APP_PASSWORD: "synthetic-shared",
    })).toBeNull();
  });
  it("requires both dedicated credentials and the approved identity", () => {
    expect(candidateMailboxCredentials({ TALENT_SCOUT_GMAIL_EMAIL: CANDIDATE_MAILBOX_EMAIL })).toBeNull();
    expect(candidateMailboxCredentials({ TALENT_SCOUT_GMAIL_APP_PASSWORD: "synthetic" })).toBeNull();
    expect(candidateMailboxCredentials({
      TALENT_SCOUT_GMAIL_EMAIL: "wrong@example.test", TALENT_SCOUT_GMAIL_APP_PASSWORD: "synthetic",
    })).toBeNull();
    expect(candidateMailboxCredentials({
      TALENT_SCOUT_GMAIL_EMAIL: CANDIDATE_MAILBOX_EMAIL, TALENT_SCOUT_GMAIL_APP_PASSWORD: "   ",
    })).toBeNull();
  });
  it("normalizes the approved dedicated address and preserves the credential bytes", () => {
    expect(candidateMailboxCredentials({
      TALENT_SCOUT_GMAIL_EMAIL: ` ${CANDIDATE_MAILBOX_EMAIL.toUpperCase()} `,
      TALENT_SCOUT_GMAIL_APP_PASSWORD: "synthetic credential",
      GMAIL_EMAIL: "unrelated@example.test", GMAIL_APP_PASSWORD: "unrelated",
    })).toEqual({ email: CANDIDATE_MAILBOX_EMAIL, password: "synthetic credential" });
  });
  it("separates epochs and never produces an unscoped legacy UID or raw mailbox address", () => {
    const first = candidateMailboxUidPrefix(CANDIDATE_MAILBOX_EMAIL, "101");
    expect(first).toBe(candidateMailboxUidPrefix(CANDIDATE_MAILBOX_EMAIL.toUpperCase(), "101"));
    expect(first).not.toBe(candidateMailboxUidPrefix(CANDIDATE_MAILBOX_EMAIL, "102"));
    expect(candidateMailboxUidKey(first, 23)).toMatch(/^talent-mail:v1:[a-f0-9]{64}:101:23$/);
    expect(first).not.toContain(CANDIDATE_MAILBOX_EMAIL);
  });
  it.each(["", "0", "-1", "undefined", "1:*", "101x"])("rejects invalid UIDVALIDITY %j", value => {
    expect(() => candidateMailboxUidPrefix(CANDIDATE_MAILBOX_EMAIL, value)).toThrow();
  });
  it.each([0, -1, 1.2, Number.MAX_SAFE_INTEGER + 1, NaN])("rejects unsafe UID %j", value => {
    expect(() => candidateMailboxUidKey("synthetic:", value)).toThrow();
  });
});
