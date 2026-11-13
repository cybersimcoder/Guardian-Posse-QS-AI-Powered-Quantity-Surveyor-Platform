import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./hub-auth-mode", () => ({ hubAuth: { local: false, error: null } }));
import { clearHostedApiToken, getStoredToken, publishHostedApiToken, selectHostedApiIdentity } from "./api";
afterEach(() => { selectHostedApiIdentity(null); clearHostedApiToken(); localStorage.clear(); });
describe("hosted bearer custody", () => {
  it("does not read a previous persisted bearer before the selected session publishes it", () => {
    localStorage.setItem("gp_token", "old-fixture");
    selectHostedApiIdentity("session-a");
    expect(getStoredToken()).toBeNull();
    expect(publishHostedApiToken("session-b", "wrong-fixture")).toBe(false);
    expect(publishHostedApiToken("session-a", "current-fixture")).toBe(true);
    expect(getStoredToken()).toBe("current-fixture");
  });
  it("rejects late account and sign-out publications", () => {
    selectHostedApiIdentity("session-a"); publishHostedApiToken("session-a", "fixture-a");
    selectHostedApiIdentity("session-b");
    expect(getStoredToken()).toBeNull();
    expect(publishHostedApiToken("session-a", "late-fixture")).toBe(false);
    publishHostedApiToken("session-b", "fixture-b");
    selectHostedApiIdentity(null); clearHostedApiToken();
    expect(publishHostedApiToken("session-b", "late-after-signout")).toBe(false);
    expect(getStoredToken()).toBeNull();
  });
  it("fails closed when another caller replaces persisted transport", () => {
    selectHostedApiIdentity("session-a"); publishHostedApiToken("session-a", "fixture-a");
    localStorage.setItem("gp_token", "unpublished-fixture");
    expect(getStoredToken()).toBeNull();
  });
});
