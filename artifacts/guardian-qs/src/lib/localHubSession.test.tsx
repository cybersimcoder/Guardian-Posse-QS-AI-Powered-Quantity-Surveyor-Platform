// @vitest-environment-options {"url":"https://guardian-qs--cnvs-test.picard.replit.dev/"}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useLocalHubSession } from "./localHubSession";

const user = { id: "fixture-user", email: "viewer@example.invalid", name: "Fixture viewer", role: "viewer" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "");
  vi.stubEnv("VITE_GP_SANDBOX_TRANSPORT", "true");
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("local account requests through sandbox ingress", () => {
  it("checks first-account setup through the opted-in transport", async () => {
    const request = vi.fn(async () => json({ setupComplete: false }));
    vi.stubGlobal("fetch", request);
    const { result } = renderHook(() => useLocalHubSession());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.setupComplete).toBe(false);
    expect(result.current.user).toBeNull();
    expect(result.current.error).toBeNull();
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/platform\/setup-status$/),
      expect.objectContaining({ credentials: "same-origin", cache: "no-store" }));
  });

  it("keeps default builds cookieless even on a preview host", async () => {
    vi.stubEnv("VITE_GP_SANDBOX_TRANSPORT", "");
    const request = vi.fn(async () => json({ setupComplete: false }));
    vi.stubGlobal("fetch", request);
    const { result } = renderHook(() => useLocalHubSession());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(request).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ credentials: "omit" }));
  });

  it("rejects a stale bearer session despite available transport cookies", async () => {
    localStorage.setItem("platform_token", "fixture-stale");
    const request = vi.fn(async () => json({}, 401));
    vi.stubGlobal("fetch", request);
    const { result } = renderHook(() => useLocalHubSession());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.user).toBeNull();
    expect(result.current.error).toContain("HTTP 401");
    expect(localStorage.getItem("platform_token")).toBeNull();
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/platform\/me$/), expect.objectContaining({
      credentials: "same-origin", headers: { Authorization: "Bearer fixture-stale" },
    }));
  });

  it.each(["login", "setup"] as const)("verifies %s identity through /me before accepting it", async (mode) => {
    const request = vi.fn(async (url: string) => {
      if (url.endsWith("/setup-status")) return json({ setupComplete: mode !== "setup" });
      if (url.endsWith("/me")) return json({ user });
      return json({ token: "fixture-issued", user: { ...user, role: "superAdmin" } });
    });
    vi.stubGlobal("fetch", request);
    const { result } = renderHook(() => useLocalHubSession());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(() => result.current.authenticate(mode, { email: user.email, password: "fixture-only-password" }));
    expect(result.current.user?.role).toBe("viewer");
    expect(localStorage.getItem("platform_token")).toBe("fixture-issued");
    expect(request).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/platform/${mode}$`)),
      expect.objectContaining({ method: "POST", credentials: "same-origin" }));
    expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/\/platform\/me$/), expect.objectContaining({
      credentials: "same-origin", headers: { Authorization: "Bearer fixture-issued" },
    }));
  });

  it("does not store a new token when server-side identity verification fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/setup-status")) return json({ setupComplete: true });
      if (url.endsWith("/me")) return json({}, 403);
      return json({ token: "fixture-rejected", user });
    }));
    const { result } = renderHook(() => useLocalHubSession());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      await expect(result.current.authenticate("login", { email: user.email, password: "fixture-only-password" }))
        .rejects.toThrow("HTTP 403");
    });
    expect(result.current.user).toBeNull();
    expect(localStorage.getItem("platform_token")).toBeNull();
  });
});
