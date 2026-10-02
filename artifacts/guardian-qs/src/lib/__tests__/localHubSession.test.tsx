import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useLocalHubSession } from "../localHubSession";
vi.mock("../api", () => ({ getApiBase: () => "" }));
const user = { id: "local-user", email: "operator@example.test", name: "Operator", role: "admin" };
const response = (data: unknown, status = 200) => ({ ok: status === 200, status, json: async () => data });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("local session authority", () => {
  it("does not trust a cached user without a server-verified token", async () => {
    localStorage.setItem("platform_user", JSON.stringify(user));
    const fetchMock = vi.fn().mockResolvedValue(response({ setupComplete: false }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(useLocalHubSession);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.user).toBeNull();
    expect(result.current.setupComplete).toBe(false);
    expect(fetchMock.mock.calls.every(([, init]) => !init?.method)).toBe(true);
  });
  it("restores the verified account and sends a bearer header without exposing the token", async () => {
    localStorage.setItem("platform_token", "test-platform-session");
    const fetchMock = vi.fn().mockResolvedValue(response({ user }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(useLocalHubSession);
    await waitFor(() => expect(result.current.user?.id).toBe(user.id));
    expect(fetchMock).toHaveBeenCalledWith("/api/platform/me", expect.objectContaining({
      headers: { Authorization: "Bearer test-platform-session" },
    }));
    act(() => result.current.signOut());
    expect(result.current.user).toBeNull();
    expect(localStorage.getItem("platform_token")).toBeNull();
  });
  it("rejects expired sessions and leaves independent legacy credentials alone", async () => {
    localStorage.setItem("platform_token", "expired-test-session");
    localStorage.setItem("gp_token", "independent-test-session");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({}, 401)));
    const { result } = renderHook(useLocalHubSession);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.user).toBeNull();
    expect(result.current.error).toContain("401");
    expect(localStorage.getItem("platform_token")).toBeNull();
    expect(localStorage.getItem("gp_token")).toBe("independent-test-session");
  });
  it("does not turn a setup database failure into permission for first-user setup", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({}, 500)));
    const { result } = renderHook(useLocalHubSession);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.setupComplete).toBeNull();
    expect(result.current.error).toContain("500");
  });
  it("login only becomes signed in after /me verifies the new session", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ setupComplete: true }))
      .mockResolvedValueOnce(response({ token: "test-new-session", user: { ...user, role: "superAdmin" } }))
      .mockResolvedValueOnce(response({ user }));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(useLocalHubSession);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => { await result.current.authenticate("login", { email: user.email, password: "test-only-password" }); });
    expect(result.current.user?.role).toBe("admin");
    expect(localStorage.getItem("platform_token")).toBe("test-new-session");
  });
  it("does not restore a delayed identity after logout", async () => {
    localStorage.setItem("platform_token", "test-session");
    let resolve!: (value: unknown) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise(done => { resolve = done; })));
    const { result } = renderHook(useLocalHubSession);
    act(() => result.current.signOut());
    await act(async () => { resolve(response({ user })); });
    expect(result.current.user).toBeNull();
  });
});