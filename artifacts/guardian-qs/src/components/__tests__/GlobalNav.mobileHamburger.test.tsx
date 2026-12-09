/**
 * GlobalNav — mobile hamburger menu at 375 px viewport, admin user
 *
 * What is being tested
 * ────────────────────
 * At 375 px width (typical phone) the desktop nav is hidden and the
  * hamburger button is shown instead. When an admin user opens the drawer,
  * every retained top-level section, including Sovereignty and Command, is
  * present in
 * the DOM.
 *
 * jsdom does not apply CSS, so `md:hidden` / `hidden md:flex` have no
 * effect — both desktop and mobile markup are always in the DOM tree.
 * The mobile drawer is conditionally rendered via React state
 * (`mobileOpen && …`), so its unique content ("All Projects" link text
 * and the section-header labels inside the drawer) only appear after the
 * hamburger is clicked.  The desktop nav renders the same labels as button
 * text, so we use `getAllByText` (returns ≥1 match) for shared labels and
 * the drawer-only "All Projects" text as the open-state sentinel.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { GlobalNav } from "../layout/GlobalNav";
vi.mock("@/components/GovernorApprovalAttention", () => ({ GovernorApprovalAttention: () => null }));

// ── Mock wouter ───────────────────────────────────────────────────────────────
vi.mock("wouter", () => ({
  useLocation: () => ["/dashboard", vi.fn()],
  Link: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement("a", { href, ...rest }, children),
}));

// ── Mock auth context — signed-in admin ───────────────────────────────────────
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    userEmail: "admin@guardianposse.com",
    signOut: vi.fn(),
    openBillingPortal: undefined,
    isLoaded: true,
    isSignedIn: true,
    authSource: "clerk",
    apiSessionStatus: "ready",
  }),
  isOfflineMode: false,
  AuthContext: {
    Provider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  },
}));

// ── Mock admin-emails — treat the test email as admin ─────────────────────────
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => email === "admin@guardianposse.com",
}));

// ── Mock Clerk — GlobalNav reads the optional Hub connection identity ─────────
vi.mock("@clerk/react", () => ({
  useUser: () => ({ user: { id: "test-admin" } }),
}));

// ── Mock PcmCellGrid (canvas / heavy dependency) ──────────────────────────────
vi.mock("@/components/branding/PcmCellGrid", () => ({
  PcmCellGrid: () => React.createElement("div", { "data-testid": "pcm-cell-grid" }),
}));

// ── Shim import.meta.env (Vite replaces this at build time) ──────────────────
Object.defineProperty(globalThis, "import", {
  value: { meta: { env: { BASE_URL: "/", VITE_CLERK_PUBLISHABLE_KEY: "pk_test_fake" } } },
  writable: true,
  configurable: true,
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Simulate a phone-width viewport by setting innerWidth and firing resize. */
function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    value: width,
    writable: true,
    configurable: true,
  });
  window.dispatchEvent(new Event("resize"));
}

/**
 * "All Projects" is rendered only inside the mobile drawer (the desktop
 * nav renders "Projects").  Use its presence as a reliable open-state
 * sentinel that does not depend on CSS being applied.
 */
function drawerIsOpen(): boolean {
  return screen.queryByText(/^All Projects$/i) !== null;
}

// ── Teardown ──────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("GlobalNav — 375 px viewport (mobile), admin user", () => {
  beforeEach(() => {
    setViewportWidth(375);
  });

  it("hamburger button is present in the DOM at 375 px", () => {
    render(<GlobalNav />);
    expect(screen.getByRole("button", { name: /open menu/i })).toBeTruthy();
  });

  it("mobile drawer is closed before the hamburger is clicked", () => {
    render(<GlobalNav />);
    // "All Projects" only appears inside the mobile drawer; its absence
    // proves the drawer has not yet been opened.
    expect(drawerIsOpen()).toBe(false);
  });

  it("clicking the hamburger opens the mobile drawer", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /open menu/i }));
    });

    expect(drawerIsOpen()).toBe(true);
  });

  it("mobile drawer shows the retained menu section labels for an admin user", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /open menu/i }));
    });

    // The desktop nav renders the same label text as button spans, so
    // getAllByText (≥1 match) is the right query — we just need each label
    // to be present somewhere in the DOM after opening the drawer.
    const expectedLabels: RegExp[] = [
      /^Edge Control Center$/i,
      /^Nuclear$/i,
      /^Secure Comms$/i,
      /^Apps$/i,
      /^Sovereignty$/i,
      /Command/i, // full label is "⌘ Command" — partial match
    ];

    for (const label of expectedLabels) {
      expect(
        screen.getAllByText(label).length,
        `Expected at least one element matching ${label} after opening the mobile drawer`
      ).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/^Project Management$/i)).toBeNull();
  });

  it("retains Sovereignty and Command but removes the retired top-level menus", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /open menu/i }));
    });

    expect(screen.queryByText(/^SpiderClaw$/i)).toBeNull();
    expect(screen.getAllByText(/^Cybersecurity$/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Laser & Photonics$/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Robot Governance$/i)).toBeNull();
    expect(screen.getAllByText(/^Sovereignty$/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Command/i).length).toBeGreaterThan(0);
  });

  it("keeps one named close control in the sticky, opaque drawer header", () => {
    render(<GlobalNav />);

    // Open
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /open menu/i }));
    });
    expect(drawerIsOpen()).toBe(true);

    const drawer = screen.getByTestId("global-nav-mobile-drawer");
    const close = screen.getByRole("button", { name: /close menu/i });
    expect(drawer.contains(close)).toBe(true);
    expect(close.parentElement?.className).toContain("sticky top-0");
    expect(close.parentElement?.className).toContain("bg-[#050c10]");
    expect(drawer.className).toContain("bg-[#050c10]");
    expect(drawer.className).not.toMatch(/bg-\[#050c10\]\//);
    act(() => {
      fireEvent.click(close);
    });
    expect(drawerIsOpen()).toBe(false);
  });
});
