import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { GlobalNav } from "./GlobalNav";
const session = vi.hoisted(() => ({ role: "viewer" }));

vi.mock("@/lib/authContext", () => ({
  isOfflineMode: true,
  useAuth: () => ({
    authSource: "platform", userId: "retained-account", userEmail: "verified@bfs.example",
    signOut: vi.fn(), openBillingPortal: vi.fn(), isLoaded: true, isSignedIn: true, apiSessionStatus: "ready",
    localHub: { loaded: true, error: null, user: { id: "retained-account", role: session.role } },
  }),
}));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => false }));
vi.mock("@/lib/hubToken", () => ({ hubConnected: () => true, exchangeHubToken: vi.fn() }));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: null }) }));
vi.mock("@/components/branding/PcmCellGrid", () => ({ PcmCellGrid: () => null }));
vi.mock("@/lib/hubUrl", () => ({ resolveHubUrl: (p: string) => p, isOfflineHub: () => false }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));

afterEach(() => { cleanup(); session.role = "viewer"; });

describe("GlobalNav header", () => {
  it("exposes Cybersecurity and Laser & Photonics on desktop and in the mobile drawer", () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as never;
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as never;
    const { hook } = memoryLocation({ path: "/" });
    render(<Router hook={hook}><GlobalNav /></Router>);
    expect(screen.getByRole("button", { name: "Cybersecurity" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Laser & Photonics" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cybersecurity" }));
    expect(screen.getByRole("link", { name: /Pen Testing Pi — Hak5 Command Center/ }).getAttribute("href")).toBe("/pentest-pi");
    expect(screen.getByRole("link", { name: /SovereignPi Standalone Demo/ }).getAttribute("href")).toBe("/sovereign-pi-demo");
    fireEvent.click(screen.getByRole("button", { name: "Cybersecurity" }));
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getAllByText("Laser & Photonics").length).toBeGreaterThan(1);
    expect(screen.getByRole("link", { name: /Free-Space Optical Governance Hub/ }).getAttribute("href"))
      .toContain("/kojie-tools/laser-photonics");
    expect(screen.getByRole("link", { name: /Pen Testing Pi — Hak5 Command Center/ }).getAttribute("href")).toBe("/pentest-pi");
  });
  it.each(["admin", "superAdmin", "operator", "viewer"])("keeps Command scoped to the verified installation role: %s", role => {
    session.role = role;
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as never;
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as never;
    const { hook } = memoryLocation({ path: "/" });
    render(<Router hook={hook}><GlobalNav /></Router>);
    const command = screen.queryAllByRole("button", { name: /Command/i });
    expect(command.length > 0).toBe(role === "admin" || role === "superAdmin");
  });
  it("shows GP and supplied BFS logo, email on desktop and mobile, billing and sign-out", () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as never;
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as never;
    const { hook } = memoryLocation({ path: "/" });
    render(<Router hook={hook}><GlobalNav /></Router>);
    expect(screen.getByAltText("Guardian Posse").getAttribute("src")).toMatch(/guardian-posse-logo\.png$/);
    expect(screen.getByAltText("Brown Federal Services").getAttribute("src")).toMatch(/brown-federal-services-logo-gold\.png$/);
    expect(screen.getByTestId("text-user-email").textContent).toBe("verified@bfs.example");
    expect(screen.getByTestId("text-user-email-mobile").textContent).toBe("verified@bfs.example");
    expect(screen.getByTitle("Manage billing")).toBeTruthy();
    expect(screen.getByTitle("Sign out")).toBeTruthy();
    expect(screen.getByTestId("global-nav").classList.contains("gp-navigation")).toBe(true);
  });
});
