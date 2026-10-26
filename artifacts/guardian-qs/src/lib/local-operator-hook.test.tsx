import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, cleanup } from "@testing-library/react";
import { useLocalHubSession } from "./localHubSession";

const user = { id: "00000000-0000-4000-8000-000000000001", email: "hub-device@local.invalid", name: "Hub computer operator", role: "operator", identityKind: "installation-local-operator" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
beforeEach(() => { localStorage.clear(); vi.stubEnv("VITE_GP_AUTH_MODE", "local"); vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback"); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("QS local hook in login-free mode", () => {
  it("recovers an expired token by renewing, never falling to sign-in", async () => {
    localStorage.setItem("platform_token", "expired");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).endsWith("/local-operator")) return json({ token: "fresh", user, loginFree: true, scope: "hub-computer-only" });
      return (init.headers as Record<string, string>).Authorization === "Bearer fresh" ? json({ user }) : json({}, 401);
    }));
    const { result } = renderHook(() => useLocalHubSession());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.user?.role).toBe("operator");
    expect(result.current.setupComplete).toBe(true);
  });

  it("on renewal failure shows an error with no sign-in/setup state", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 500)));
    const { result } = renderHook(() => useLocalHubSession());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.user).toBeNull();
    expect(result.current.error).toBeTruthy();
    expect(result.current.setupComplete).toBeNull(); // panel renders the form only when non-null
    const calls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(calls.some((u) => u.endsWith("/platform/setup-status"))).toBe(false);
  });
});
