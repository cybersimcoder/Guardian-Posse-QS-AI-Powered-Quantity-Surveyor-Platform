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
  it("displays pending local invitations with email, role, and expiry", async () => {
    state.getToken.mockResolvedValue("local-signed-session");
    const expiresAt = "2026-12-14T15:30:00.000Z";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        users: [
          { id: "local-1", name: "Existing owner", email: "local@example.org", role: "admin", active: true },
        ],
        pendingInvites: [
          { id: "inv-1", email: "pending-op@local.hub", role: "operator", expiresAt },
        ],
      }),
    }));
    show();
    expect(await screen.findByText("pending-op@local.hub")).toBeTruthy();
    expect(screen.getByText("operator")).toBeTruthy();
    const expiryTime = screen.getByRole("region", { name: "Pending local invitations" }).querySelector("time");
    expect(expiryTime?.getAttribute("datetime")).toBe(expiresAt);
    expect(screen.getByRole("button", { name: "Revoke invitation for pending-op@local.hub" })).toBeTruthy();
  });
  it("revokes a pending invitation via DELETE /api/platform/invites/:id and refreshes the list", async () => {
    state.getToken.mockResolvedValue("local-signed-session");
    let pendingInvites = [
      { id: "inv-42", email: "pending-op@local.hub", role: "operator", expiresAt: "2026-12-14T15:30:00.000Z" },
    ];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/platform/invites/inv-42" && init?.method === "DELETE") {
        pendingInvites = [];
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return {
        ok: true,
        json: async () => ({
          users: [
            { id: "local-1", name: "Existing owner", email: "local@example.org", role: "admin", active: true },
          ],
          pendingInvites,
        }),
      };
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const revokeBtn = await screen.findByRole("button", { name: "Revoke invitation for pending-op@local.hub" });
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(revokeBtn);
    await waitFor(() => expect(screen.queryByText("pending-op@local.hub")).toBeNull());
    expect(screen.getByText("No pending local invitations.")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Revoked pending invitation for pending-op@local.hub");
    expect(fetcher).toHaveBeenCalledWith("/api/platform/invites/inv-42", expect.objectContaining({
      method: "DELETE",
      credentials: "omit",
      headers: { Authorization: "Bearer local-signed-session" },
    }));
  });
  it("reports revocation failure without hiding the pending invitation", async () => {
    state.getToken.mockResolvedValue("local-signed-session");
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/platform/invites/inv-99" && init?.method === "DELETE") {
        return { ok: false, status: 403, json: async () => ({ error: "admin_required" }) };
      }
      return {
        ok: true,
        json: async () => ({
          users: [
            { id: "local-1", name: "Existing owner", email: "local@example.org", role: "admin", active: true },
          ],
          pendingInvites: [
            { id: "inv-99", email: "still-pending@local.hub", role: "viewer", expiresAt: "2026-12-14T15:30:00.000Z" },
          ],
        }),
      };
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const revokeBtn = await screen.findByRole("button", { name: "Revoke invitation for still-pending@local.hub" });
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(revokeBtn);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("admin_required"));
    expect(screen.getByText("still-pending@local.hub")).toBeTruthy();
  });
  it("updates a local account role via PATCH /api/platform/users/:id and refreshes the list", async () => {
    state.role = "admin";
    state.getToken.mockResolvedValue("local-signed-session");
    let accounts = [
      { id: "local-1", name: "Existing owner", email: "local@example.org", role: "admin", active: true },
      { id: "local-2", name: "Field Operator", email: "operator@local.hub", role: "operator", active: true },
    ];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/platform/users/local-2" && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body));
        accounts = accounts.map(u => (u.id === "local-2" ? { ...u, ...body } : u));
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({ users: accounts, pendingInvites: [] }) };
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const roleSelect = await screen.findByLabelText("Role for operator@local.hub") as HTMLSelectElement;
    expect(roleSelect.value).toBe("operator");
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(roleSelect, { target: { value: "admin" } });
    await waitFor(() => expect((screen.getByLabelText("Role for operator@local.hub") as HTMLSelectElement).value).toBe("admin"));
    expect(screen.getByRole("status").textContent).toContain("Updated role for operator@local.hub to Administrator.");
    expect(fetcher).toHaveBeenCalledWith("/api/platform/users/local-2", expect.objectContaining({
      method: "PATCH",
      credentials: "omit",
      headers: { Authorization: "Bearer local-signed-session", "Content-Type": "application/json" },
      body: JSON.stringify({ role: "admin" }),
    }));
  });
  it("deactivates and reactivates a local account via PATCH /api/platform/users/:id", async () => {
    state.role = "admin";
    state.getToken.mockResolvedValue("local-signed-session");
    let accounts = [
      { id: "local-1", name: "Existing owner", email: "local@example.org", role: "admin", active: true },
      { id: "local-2", name: "Field Operator", email: "operator@local.hub", role: "operator", active: true },
    ];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/platform/users/local-2" && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body));
        accounts = accounts.map(u => (u.id === "local-2" ? { ...u, ...body } : u));
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({ users: accounts, pendingInvites: [] }) };
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const deactivateBtn = await screen.findByRole("button", { name: "Deactivate operator@local.hub" });
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(deactivateBtn);
    const reactivateBtn = await screen.findByRole("button", { name: "Reactivate operator@local.hub" });
    expect(screen.getByText("Inactive")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Deactivated operator@local.hub");
    expect(fetcher).toHaveBeenCalledWith("/api/platform/users/local-2", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ active: false }),
    }));
    fireEvent.click(reactivateBtn);
    await screen.findByRole("button", { name: "Deactivate operator@local.hub" });
    expect(screen.getByRole("status").textContent).toContain("Reactivated operator@local.hub");
    expect(fetcher).toHaveBeenCalledWith("/api/platform/users/local-2", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ active: true }),
    }));
  });
  it("enforces self-deactivation, superAdmin protection, and role-ceiling guards in the UI", async () => {
    state.role = "admin";
    state.getToken.mockResolvedValue("local-signed-session");
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        users: [
          { id: "local-1", name: "Current Admin", email: "local@example.org", role: "admin", active: true },
          { id: "local-super", name: "Hub Owner", email: "owner@local.hub", role: "superAdmin", active: true },
          { id: "local-2", name: "Field Operator", email: "operator@local.hub", role: "operator", active: true },
        ],
        pendingInvites: [],
      }),
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const selfDeactivate = await screen.findByRole("button", { name: "Deactivate local@example.org" }) as HTMLButtonElement;
    expect(selfDeactivate.disabled).toBe(true);
    const superRoleSelect = screen.getByLabelText("Role for owner@local.hub") as HTMLSelectElement;
    expect(superRoleSelect.disabled).toBe(true);
    expect(superRoleSelect.value).toBe("superAdmin");
    const superDeactivate = screen.getByRole("button", { name: "Deactivate owner@local.hub" }) as HTMLButtonElement;
    expect(superDeactivate.disabled).toBe(true);
    const operatorRoleSelect = screen.getByLabelText("Role for operator@local.hub") as HTMLSelectElement;
    expect(operatorRoleSelect.disabled).toBe(false);
    const optionValues = Array.from(operatorRoleSelect.options).map(o => o.value);
    expect(optionValues).toEqual(["viewer", "operator", "admin"]);
    expect(optionValues).not.toContain("superAdmin");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("allows a superAdmin to assign superAdmin role and manage another superAdmin while still preventing self-deactivation", async () => {
    state.role = "superAdmin";
    state.getToken.mockResolvedValue("local-signed-session");
    let accounts = [
      { id: "local-1", name: "Primary Owner", email: "local@example.org", role: "superAdmin", active: true },
      { id: "local-2", name: "Backup Admin", email: "backup@local.hub", role: "admin", active: true },
    ];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/platform/users/local-2" && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body));
        accounts = accounts.map(u => (u.id === "local-2" ? { ...u, ...body } : u));
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: true, json: async () => ({ users: accounts, pendingInvites: [] }) };
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const selfDeactivate = await screen.findByRole("button", { name: "Deactivate local@example.org" }) as HTMLButtonElement;
    expect(selfDeactivate.disabled).toBe(true);
    const backupRoleSelect = screen.getByLabelText("Role for backup@local.hub") as HTMLSelectElement;
    const optionValues = Array.from(backupRoleSelect.options).map(o => o.value);
    expect(optionValues).toContain("superAdmin");
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(backupRoleSelect, { target: { value: "superAdmin" } });
    await waitFor(() => expect((screen.getByLabelText("Role for backup@local.hub") as HTMLSelectElement).value).toBe("superAdmin"));
    expect(screen.getByRole("status").textContent).toContain("Updated role for backup@local.hub to Super administrator.");
  });
  it("surfaces clear error feedback when account update is rejected by the server", async () => {
    state.role = "admin";
    state.getToken.mockResolvedValue("local-signed-session");
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/platform/users/local-2" && init?.method === "PATCH") {
        return { ok: false, status: 403, json: async () => ({ error: "cannot_assign_higher_role" }) };
      }
      return {
        ok: true,
        json: async () => ({
          users: [
            { id: "local-1", name: "Current Admin", email: "local@example.org", role: "admin", active: true },
            { id: "local-2", name: "Field Operator", email: "operator@local.hub", role: "operator", active: true },
          ],
          pendingInvites: [],
        }),
      };
    });
    vi.stubGlobal("fetch", fetcher);
    show();
    const roleSelect = await screen.findByLabelText("Role for operator@local.hub") as HTMLSelectElement;
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(roleSelect, { target: { value: "admin" } });
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("You cannot assign a role higher than your own administrator level."),
    );
    expect((screen.getByLabelText("Role for operator@local.hub") as HTMLSelectElement).value).toBe("operator");
  });
});
