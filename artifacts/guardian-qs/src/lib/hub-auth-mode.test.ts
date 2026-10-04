import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveHubAuth } from "./hub-auth-mode";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); localStorage.clear(); });
describe("explicit native authentication", () => {
  it("keeps local mode even when a Clerk key is retained", () => {
    expect(resolveHubAuth("local", "pk_test_retained")).toEqual({ local: true, error: null });
  });
  it("preserves configured cloud mode and legacy auto selection", () => {
    expect(resolveHubAuth("clerk", "pk_test_configured").local).toBe(false);
    expect(resolveHubAuth(undefined, "pk_test_configured").local).toBe(false);
    expect(resolveHubAuth(undefined, "").local).toBe(true);
  });
  it("does not silently downgrade explicit cloud or invalid configurations", () => {
    expect(resolveHubAuth("clerk", "").error).toBeTruthy();
    expect(resolveHubAuth("unexpected", "").error).toBeTruthy();
  });
  it("never sends a cached cloud token as local identity", async () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "local");
    vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "pk_test_retained");
    vi.resetModules();
    const { getStoredToken } = await import("./api");
    localStorage.setItem("gp_token", "unrelated-cloud-token");
    expect(getStoredToken()).toBeNull();
    localStorage.setItem("platform_token", "local-token");
    expect(getStoredToken()).toBe("local-token");
  });
  it("does not send a local token in cloud mode", async () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "clerk");
    vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "pk_test_configured");
    vi.resetModules();
    const { getStoredToken } = await import("./api");
    localStorage.setItem("platform_token", "local-token");
    expect(getStoredToken()).toBeNull();
  });
});