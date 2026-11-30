import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ subject: "user-alpha", cloud: true, gpReady: true }));
vi.mock("./gp-auth", () => ({
  getGpAuthState: () => ({ subject: state.subject }),
  isClerkAuthEnabled: () => state.cloud,
  getGpSessionToken: () => state.gpReady ? "exchanged-gp-token" : null,
}));
import { getSecureCommsCloudToken } from "./secure-comms-auth";
const getToken = vi.fn();
beforeEach(() => {
  state.subject = "user-alpha"; state.cloud = true; state.gpReady = true;
  getToken.mockReset().mockResolvedValue("verified-clerk-token");
  vi.stubGlobal("Clerk", { user: { id: "user-alpha" }, session: { getToken } });
});
afterEach(() => vi.unstubAllGlobals());
describe("separate cloud enrollment identity", () => {
  it("uses the matching Clerk session, never the exchanged GP token", async () => {
    expect(await getSecureCommsCloudToken()).toBe("verified-clerk-token");
  });
  it("refuses a local platform identity or an unfinished CRM identity bridge", async () => {
    state.cloud = false;
    expect(await getSecureCommsCloudToken()).toBeNull();
    state.cloud = true; state.gpReady = false;
    expect(await getSecureCommsCloudToken()).toBeNull();
    expect(getToken).not.toHaveBeenCalled();
  });
  it("refuses a mismatched cloud account", async () => {
    state.subject = "user-beta";
    expect(await getSecureCommsCloudToken()).toBeNull();
    expect(getToken).not.toHaveBeenCalled();
  });
  it("drops a token if the account changes during token refresh", async () => {
    getToken.mockImplementation(async () => { state.subject = "user-beta"; return "old-clerk-token"; });
    expect(await getSecureCommsCloudToken()).toBeNull();
  });
});
