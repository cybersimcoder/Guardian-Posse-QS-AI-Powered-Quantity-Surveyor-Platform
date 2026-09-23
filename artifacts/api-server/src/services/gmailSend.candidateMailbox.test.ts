import { describe, expect, it } from "vitest";
import { isCandidateMailboxReady } from "./gmailSend.js";

describe("candidate mailbox sender and reply identity", () => {
  it("only permits the designated mailbox when it has credentials", () => {
    expect(isCandidateMailboxReady("casey.williams@brownfederalservices.com", true)).toBe(true);
    expect(isCandidateMailboxReady("  CASEY.WILLIAMS@BROWNFEDERALSERVICES.COM ", true)).toBe(true);
    expect(isCandidateMailboxReady("casey.williams@brownfederalservices.com", false)).toBe(false);
    expect(isCandidateMailboxReady("someone-else@brownfederalservices.com", true)).toBe(false);
    expect(isCandidateMailboxReady(undefined, true)).toBe(false);
  });
});