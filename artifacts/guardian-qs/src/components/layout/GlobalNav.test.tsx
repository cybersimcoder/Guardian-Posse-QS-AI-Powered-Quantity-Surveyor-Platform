import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { GlobalNav } from "./GlobalNav";

vi.mock("@/lib/authContext", () => ({
  isOfflineMode: true,
  useAuth: () => ({ userEmail: "verified@bfs.example", signOut: vi.fn(), openBillingPortal: vi.fn(), isSignedIn: true }),
}));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => false }));
vi.mock("@/lib/hubToken", () => ({ hubConnected: () => true, exchangeHubToken: vi.fn() }));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: null }) }));
vi.mock("@/components/branding/PcmCellGrid", () => ({ PcmCellGrid: () => null }));
vi.mock("@/lib/hubUrl", () => ({ resolveHubUrl: (p: string) => p, isOfflineHub: () => false }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));

afterEach(() => cleanup());

describe("GlobalNav header", () => {
  it("shows GP and supplied BFS logo, email on desktop and mobile, billing and sign-out", () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as never;
    globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as never;
    const { hook } = memoryLocation({ path: "/" });
    render(<Router hook={hook}><GlobalNav /></Router>);
    expect(screen.getByAltText("Guardian Posse").getAttribute("src")).toMatch(/guardian-posse-logo\.png$/);
    expect(screen.getByAltText("Brown Federal Services").getAttribute("src")).toMatch(/brown-federal-services-logo\.png$/);
    expect(screen.getByTestId("text-user-email").textContent).toBe("verified@bfs.example");
    expect(screen.getByTestId("text-user-email-mobile").textContent).toBe("verified@bfs.example");
    expect(screen.getByTitle("Manage billing")).toBeTruthy();
    expect(screen.getByTitle("Sign out")).toBeTruthy();
  });
});
