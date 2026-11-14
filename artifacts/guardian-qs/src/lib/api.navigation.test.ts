import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./hub-auth-mode", () => ({ hubAuth: { local: false, error: null } }));
import { logNav, selectHostedApiIdentity, publishHostedApiToken } from "./api";
beforeEach(() => { localStorage.clear(); selectHostedApiIdentity(null); });
afterEach(() => { vi.unstubAllGlobals(); });
describe("authenticated navigation audit", () => {
  it("does not submit anonymously during identity exchange", () => {
    const send = vi.fn(); vi.stubGlobal("fetch", send);
    selectHostedApiIdentity("fixture:session");
    expect(logNav("/siem-bridge")).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
  it("uses the published identity-bound bearer without ambient cookies", () => {
    const send = vi.fn(async () => new Response("{}")); vi.stubGlobal("fetch", send);
    selectHostedApiIdentity("fixture:session");
    publishHostedApiToken("fixture:session", "fixture-token");
    expect(logNav("/siem-bridge")).toBe(true);
    expect(send).toHaveBeenCalledWith(expect.stringContaining("/api/audit/nav"), expect.objectContaining({
      credentials: "omit", headers: { "Content-Type": "application/json", Authorization: "Bearer fixture-token" },
    }));
    selectHostedApiIdentity("different:session"); send.mockClear(); logNav("/siem-bridge");
    expect(send).not.toHaveBeenCalled();
  });
});
