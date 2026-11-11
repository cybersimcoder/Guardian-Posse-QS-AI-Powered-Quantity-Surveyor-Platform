import { describe, expect, it } from "vitest";
import { hasNucleusLocalSession } from "./nucleusLocalSession";
const local = { isSignedIn: true, userId: "fixture-device",
  localHub: { loaded: true, user: { id: "fixture-device", name: "Fixture", email: "fixture@local.invalid", role: "operator" }, error: null } };
describe("Nucleus local capture session selection", () => {
  it("accepts the current local provider and verified legacy local provider", () => {
    expect(hasNucleusLocalSession({ ...local, authSource: "platform" }, true)).toBe(true);
    expect(hasNucleusLocalSession(local, true)).toBe(true);
  });
  it("does not turn a cloud identity or hostname into local authority", () => {
    expect(hasNucleusLocalSession({ ...local, authSource: "clerk" }, true)).toBe(false);
    expect(hasNucleusLocalSession(local, false)).toBe(false);
    expect(hasNucleusLocalSession({ isSignedIn: true, userId: "fixture-device" }, true)).toBe(false);
  });
  it("rejects an unverified, mismatched or failed legacy identity", () => {
    expect(hasNucleusLocalSession({ ...local, userId: "other" }, true)).toBe(false);
    expect(hasNucleusLocalSession({ ...local, localHub: { ...local.localHub, loaded: false } }, true)).toBe(false);
    expect(hasNucleusLocalSession({ ...local, localHub: { ...local.localHub, error: "expired" } }, true)).toBe(false);
    expect(hasNucleusLocalSession({ ...local, isSignedIn: false }, true)).toBe(false);
  });
});
