import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { LocalHubAdministration } from "./LocalHubAdministration";

const state = vi.hoisted(() => ({
  role: "admin", status: "ready", refresh: vi.fn(), getToken: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    authSource: "platform", userId: "local-1", userEmail: "local@example.org",
    isLoaded: true, isSignedIn: true, apiSessionStatus: state.status,
    getApiToken: state.getToken,
    localHub: { loaded: true, error: null, refresh: state.refresh,
      user: { id: "local-1", email: "local@example.org", role: state.role } },
  }),
}));
const show = () => render(<QueryClientProvider client={new QueryClient({
  defaultOptions: { queries: { retry: false } },
})}><Router><LocalHubAdministration /></Router></QueryClientProvider>);
afterEach(() => {
  cleanup(); vi.unstubAllGlobals(); state.role = "admin"; state.status = "ready";
  state.getToken.mockReset();
});
describe("Local administration authority and custody", () => {
  it.each(["admin", "superAdmin"])("shows %s controls and reads only local account data", async role => {
    state.role = role; state.getToken.mockResolvedValue("local-signed-session");
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ users: [
      { id: "local-1", name: "Existing owner", email: "local@example.org", role, active: true },
    ] }) });
    vi.stubGlobal("fetch", fetcher); show();
    expect(await screen.findByText("Existing owner")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Local administration" })).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("/api/platform/users", expect.objectContaining({
      credentials: "omit", headers: { Authorization: "Bearer local-signed-session" },
    }));
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("/admin/"))).toBe(false);
  });
  it.each(["operator", "viewer"])("does not promote a %s or issue privileged requests", role => {
    state.role = role;
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher); show();
    expect(screen.getByText("Local administrator access required")).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not trust an unverified or failed session", () => {
    state.status = "error"; vi.stubGlobal("fetch", vi.fn()); show();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("reports revoked access instead of displaying cached accounts", async () => {
    state.getToken.mockResolvedValue("expired");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    show();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("refused (403)"));
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("lets a verified local administrator create a one-time offline user invite", async () => {
    state.role = "superAdmin";
    state.getToken.mockResolvedValue("local-signed-session");
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/api/platform/invite")) {
        return { ok: true, json: async () => ({
          ok: true,
          inviteToken: "one-time-local-invite-token",
          email: "new-operator@local.hub",
          role: "operator",
          expiresAt: "2026-12-14T00:00:00.000Z",
        }) };
      }
      return { ok: true, json: async () => ({ users: [
        { id: "local-1", name: "Existing owner", email: "local@example.org", role: "superAdmin", active: true },
      ] }) };
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const emailInput = await screen.findByPlaceholderText("operator@local.hub");
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(emailInput, { target: { value: "new-operator@local.hub" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create local invite" }).closest("form")!);
    expect(await screen.findByText("one-time-local-invite-token")).toBeTruthy();
    expect(fetcher).toHaveBeenCalledWith("/api/platform/invite", expect.objectContaining({
      method: "POST",
      credentials: "omit",
      headers: expect.objectContaining({ Authorization: "Bearer local-signed-session" }),
    }));
  });
});
