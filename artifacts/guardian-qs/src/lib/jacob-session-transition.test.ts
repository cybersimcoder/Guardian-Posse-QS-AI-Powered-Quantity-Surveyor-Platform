import { describe, expect, it } from "vitest";
import { jacobSessionTransition as transition } from "./jacob-session-transition";

describe("Jacob session reset timing", () => {
  it("does not interrupt the first sign-in", () => {
    expect(transition(undefined, null, "A", "one")).toMatchObject({ reload: false, clearCaches: false });
  });
  it("clears cached data without aborting SDK sign-out", () => {
    const a = transition(undefined, null, "A", "one");
    expect(transition(a.key, a.lastVerified, null, null)).toMatchObject({
      reload: false, clearCaches: true, lastVerified: a.key,
    });
  });
  it("resets dormant credentials when a new actor follows a null transition", () => {
    const a = transition(undefined, null, "A", "one");
    const empty = transition(a.key, a.lastVerified, null, null);
    expect(transition(empty.key, empty.lastVerified, "B", "two").reload).toBe(true);
  });
  it("preserves the same verified session but resets a replacement session", () => {
    const a = transition(undefined, null, "A", "one");
    expect(transition(a.key, a.lastVerified, "A", "one").reload).toBe(false);
    expect(transition(a.key, a.lastVerified, "A", "two").reload).toBe(true);
  });
});
