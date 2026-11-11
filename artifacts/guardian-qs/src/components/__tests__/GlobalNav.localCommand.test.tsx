import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { GlobalNav } from "../layout/GlobalNav";

const identity = vi.hoisted(() => ({ role: "admin", valid: true }));
vi.mock("wouter", () => ({
  useLocation: () => ["/hub-governance", () => {}],
  Link: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement("a", { href, ...rest }, children),
}));
vi.mock("@/lib/authContext", () => ({
  isOfflineMode: true,
  useAuth: () => ({
    authSource: "platform", userId: identity.valid ? "local-1" : undefined,
    userEmail: identity.valid ? "native@example.org" : "",
    isLoaded: true, isSignedIn: identity.valid,
    apiSessionStatus: identity.valid ? "ready" : "error",
    signOut: () => {},
    localHub: {
      loaded: true, error: null,
      user: identity.valid ? { id: "local-1", role: identity.role } : null,
    },
  }),
}));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: null }) }));
vi.mock("@/components/branding/PcmCellGrid", () => ({ PcmCellGrid: () => null }));

beforeEach(() => {
  identity.role = "admin"; identity.valid = true;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ partners: [] }),
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function openMenu() {
  await act(async () => { render(<GlobalNav />); });
  fireEvent.click(screen.getByRole("button", { name: /open menu/i }));
}

describe("native Command menu and local account status", () => {
  it.each(["admin", "superAdmin"])("shows Command for verified local %s without hosted email", async role => {
    identity.role = role;
    await openMenu();
    expect(screen.getAllByText("⌘ Command").length).toBeGreaterThan(0);
    expect(screen.getByTestId("link-local-account-status").textContent).toContain(role);
    expect(screen.getByTestId("link-local-account-status-mobile").getAttribute("href")).toBe("/local-account");
    expect(screen.getByRole("link", { name: "Hub Governance" }).getAttribute("href")).toBe("/hub-governance");
    expect(screen.getByRole("link", { name: "CRTA Certificates" }).getAttribute("href")).toBe("/crta-certificates");
    expect(screen.getByRole("link", { name: "GP Relay Telemetry" }).getAttribute("href")).toBe("/hub-governance");
    expect(screen.getByRole("link", { name: "Live Telemetry" }).getAttribute("href")).toBe("/hub-governance");
    expect(screen.getByRole("link", { name: "PCM & Codebooks" }).getAttribute("href")).toBe("/pcm4-stack");
    expect(screen.getByRole("link", { name: "Fleet Telemetry" }).getAttribute("href")).toBe("/fleet-live");
  });
  it.each(["viewer", "operator"])("shows the verified %s role without Command", async role => {
    identity.role = role;
    await openMenu();
    expect(screen.queryByText("⌘ Command")).toBeNull();
    expect(screen.getByTestId("link-local-account-status").textContent).toContain(role);
  });
  it("offers local sign-in, not an admin menu, when identity is unavailable", async () => {
    identity.valid = false;
    await openMenu();
    expect(screen.queryByText("⌘ Command")).toBeNull();
    expect(screen.getByTestId("link-local-account-status").textContent).toBe("Local sign-in required");
    expect(screen.getByTestId("link-local-account-status-mobile").textContent).toBe("Local sign-in required");
  });
});
