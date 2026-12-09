import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GlobalNav } from "../layout/GlobalNav";

vi.mock("wouter", () => ({
  useLocation: () => ["/dashboard", vi.fn()],
  Link: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...rest }, children),
}));

// This is an ordinary signed-in subscriber, not an administrator. The protected
// app router has already verified entitlement before it renders GlobalNav.
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    userEmail: "operator@example.com",
    signOut: vi.fn(),
    openBillingPortal: undefined,
    isLoaded: true,
    isSignedIn: true,
    apiSessionStatus: "ready",
  }),
  isOfflineMode: false,
}));

vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => false,
}));

vi.mock("@clerk/react", () => ({
  useUser: () => ({ user: { id: "paid-operator" } }),
}));

vi.mock("@/components/branding/PcmCellGrid", () => ({
  PcmCellGrid: () => React.createElement("div"),
}));

afterEach(() => {
  cleanup();
});

describe("GlobalNav — paid operator sovereignty access", () => {
  it("shows the operational Sovereignty menu without exposing admin-only menus", () => {
    render(<GlobalNav />);

    expect(screen.getByRole("button", { name: /Sovereignty/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Cybersecurity$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Laser & Photonics$/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^SpiderClaw$/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Command/i })).toBeNull();
  });

  it("contains only unique, action-driven destinations and no medical navigation", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Sovereignty/i }));
    });

    expect(screen.getByText(/Connect & Enroll/i)).toBeTruthy();
    expect(screen.getByText(/Protect Local Sessions/i)).toBeTruthy();
    expect(screen.getByText(/Route & Verify/i)).toBeTruthy();
    // Desktop menus are portalled outside the nav: both surfaces must opt into
    // the shared hover/focus styling without changing destinations or access.
    expect(screen.getByTestId("global-nav").hasAttribute("data-governance-navigation")).toBe(true);
    expect(screen.getByRole("button", { name: /Sovereignty/i }).hasAttribute("data-nav-trigger")).toBe(true);

    const expectedLinks = [
      ["Sovereign Platform Network", "/sovereign-platform-network"],
      ["Encrypt Codeword Session", "/codeword-encryption"],
      ["Network → Nucleus Data Path", "/network-nucleus"],
      ["AI Intelligence Router", "/sovereign-ai-router"],
      ["MINT Receipt Verification", "/mint-networking"],
      ["Evidence Collection Center", "/evidence-collection-center"],
      ["SIEM Receipt Bridge", "/siem-bridge"],
    ] as const;

    const sovereignPaths = expectedLinks.map(([name, path]) => {
      const link = screen.getByRole("link", { name });
      expect(link.getAttribute("href")).toBe(path);
      expect(link.closest("[data-governance-navigation]")).not.toBeNull();
      return link.getAttribute("href");
    });
    expect(new Set(sovereignPaths).size).toBe(sovereignPaths.length);

    for (const forbidden of [
      "Home Network Deployment",
      "Medical",
      "Medical Breakthroughs",
      "Sensor Fusion Chain",
      "Psychology Chain",
      "CIED Chain",
      "CGM Chain",
      "BCI Chain",
      "EHR Chain",
      "Rx Chain",
    ]) {
      expect(screen.queryByText(forbidden, { exact: true })).toBeNull();
    }
  });

  it("keeps retained Sovereignty routes behind the hosted entitlement gate", () => {
    const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");

    expect(appSource).toContain("return <ClerkGate>{content}</ClerkGate>;");
    for (const route of [
      "/sovereign-platform-network",
      "/home-network-sovereignty",
      "/codeword-encryption",
      "/sovereign-ai-router",
      "/mint-networking",
    ]) {
      expect(appSource).toContain(`path="${route}"`);
    }
  });
});