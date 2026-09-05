/**
 * GlobalNav — admin nav scroll / visibility at 1024 px viewport
 *
 * What is being tested
 * ────────────────────
 * At 1024 px width (minimum desktop breakpoint) the nav container uses
 * `overflow-x-auto` so every button is reachable by horizontal scroll.
 * This test confirms that all 11 nav buttons — "Projects" plus the 10
 * dropdown menus (Project Management, Cluster Control Center, Nuclear, Robot Governance,
 * Secure Comms, Apps, SpiderClaw, Cybersecurity, Sovereignty, Command) —
 * are rendered in the DOM and
 * that the last button ("⌘ Command", admin-only) is focusable and
 * triggers the open-state change when clicked.
 *
 * jsdom does not apply CSS, so visibility here means "present in the DOM
 * and not disabled", which is what matters for an overflow-scroll check:
 * a button that is missing from the DOM cannot be scrolled to.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { GlobalNav } from "../layout/GlobalNav";

// ── Mock wouter ───────────────────────────────────────────────────────────────
vi.mock("wouter", () => ({
  useLocation: () => ["/dashboard", vi.fn()],
  Link: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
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
  }),
  isOfflineMode: false,
  AuthContext: { Provider: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children) },
}));

// ── Mock admin-emails — treat the test email as admin ─────────────────────────
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => email === "admin@guardianposse.com",
}));

// ── Mock Clerk — GlobalNav reads the optional Hub connection identity ─────────
vi.mock("@clerk/react", () => ({
  useUser: () => ({ user: { id: "test-admin" } }),
}));

// ── Mock PcmCellGrid (canvas/heavy dependency) ────────────────────────────────
vi.mock("@/components/branding/PcmCellGrid", () => ({
  PcmCellGrid: () => React.createElement("div", { "data-testid": "pcm-cell-grid" }),
}));

// ── Mock import.meta.env ──────────────────────────────────────────────────────
// Vite replaces import.meta.env at build time; in jsdom we need a shim.
Object.defineProperty(globalThis, "import", {
  value: { meta: { env: { BASE_URL: "/", VITE_CLERK_PUBLISHABLE_KEY: "pk_test_fake" } } },
  writable: true,
  configurable: true,
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Simulate window width by setting innerWidth and firing a resize event. */
function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { value: width, writable: true, configurable: true });
  window.dispatchEvent(new Event("resize"));
}

// ── Teardown ──────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("GlobalNav — 1024 px viewport, admin user", () => {
  beforeEach(() => {
    setViewportWidth(1024);
  });

  it("renders all 11 desktop nav buttons (Projects + 10 dropdown menus)", () => {
    render(<GlobalNav />);

    // Direct link
    expect(screen.getByRole("link", { name: /Projects/i })).toBeTruthy();

    // Dropdown trigger buttons (all menus including admin-only ones)
    const buttonLabels = [
      /Project Management/i,
      /Cluster Control Center/i,
      /Nuclear/i,
      /Robot Governance/i,
      /Secure Comms/i,
      /Apps/i,
      /SpiderClaw/i,
      /Cybersecurity/i,
      /Sovereignty/i,
      /Command/i,
    ];

    for (const label of buttonLabels) {
      expect(
        screen.getByRole("button", { name: label }),
        `Expected a button matching ${label}`
      ).toBeTruthy();
    }
  });

  it("Command menu button is not disabled", () => {
    render(<GlobalNav />);
    const commandBtn = screen.getByRole("button", { name: /Command/i });
    expect((commandBtn as HTMLButtonElement).disabled).toBe(false);
  });

  it("clicking Command button opens the dropdown (aria/DOM state changes)", () => {
    render(<GlobalNav />);

    const commandBtn = screen.getByRole("button", { name: /Command/i });

    // Before click — dropdown content should not be visible
    expect(screen.queryByText(/Site Command Center/i)).toBeNull();

    // Click opens the dropdown
    act(() => {
      fireEvent.click(commandBtn);
    });

    // After click — at least one Command dropdown item should appear
    expect(screen.getByText(/Site Command Center/i)).toBeTruthy();
  });

  it("clicking Command button a second time closes the dropdown", () => {
    render(<GlobalNav />);

    const commandBtn = screen.getByRole("button", { name: /Command/i });

    act(() => { fireEvent.click(commandBtn); });
    expect(screen.getByText(/Site Command Center/i)).toBeTruthy();

    act(() => { fireEvent.click(commandBtn); });
    expect(screen.queryByText(/Site Command Center/i)).toBeNull();
  });

  it("Command menu button has the same clickable surface as Schedules (no clipping sentinel)", () => {
    render(<GlobalNav />);

    // Both buttons must exist in the same nav scroll container.
    // Absence of either would indicate the button was clipped out of the DOM.
    const schedulesBtn = screen.getByRole("button", { name: /Project Management/i });
    const commandBtn   = screen.getByRole("button", { name: /Command/i });

    // Both should be descendants of the same nav element
    const navEl = document.querySelector("nav");
    expect(navEl).not.toBeNull();
    expect(navEl!.contains(schedulesBtn)).toBe(true);
    expect(navEl!.contains(commandBtn)).toBe(true);
  });

  it("groups the robot deployment process from SDK install through monitoring", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Robot Governance/i }));
    });

    expect(screen.getByText(/1 · Download Governance SDK/i)).toBeTruthy();
    expect(screen.getByText(/2 · Install Encoder \/ Decoder/i)).toBeTruthy();
    expect(screen.getByText(/3 · Configure Codebook/i)).toBeTruthy();
    expect(screen.queryByText(/VeriGate Pi Testbed/i)).toBeNull();
    expect(screen.getByText(/Gather Installation Logs/i)).toBeTruthy();
    expect(screen.getByText(/Post-Install Monitoring/i)).toBeTruthy();
  });

  it("provides a direct secure video-call link", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Secure Comms/i }));
    });

    const startCallLink = screen.getByRole("link", { name: /Start Secure Video Call/i });
    expect(startCallLink.getAttribute("href")).toMatch(/\/secure-meet\/start$/);
    expect(screen.getByText(/Configure PQC Posture/i)).toBeTruthy();
    expect(screen.getByText(/PQC Inventory Scanner/i)).toBeTruthy();
  });

  it("groups cybersecurity work by the operator process", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /^Cybersecurity/i }));
    });

    expect(screen.getByText(/Discover & Triage/i)).toBeTruthy();
    expect(screen.getByText(/Assess & Scope/i)).toBeTruthy();
    expect(screen.getByText(/Harden & Govern/i)).toBeTruthy();
    expect(screen.getByText(/Prove & Audit/i)).toBeTruthy();
    expect(screen.getByText(/Monitor & Respond/i)).toBeTruthy();
    expect(screen.getByText(/Field & Edge Security/i)).toBeTruthy();
    expect(screen.getByText(/^PCAP Analyzer$/i)).toBeTruthy();
    expect(screen.getByText(/^NIST CSF 2.0 Assessor$/i)).toBeTruthy();
    expect(screen.getByText(/^Evidence Collection$/i)).toBeTruthy();
    expect(screen.getByText(/^Watchdog Governance$/i)).toBeTruthy();
    expect(screen.getByText(/^Pi Installer Enclave$/i)).toBeTruthy();
  });
});
