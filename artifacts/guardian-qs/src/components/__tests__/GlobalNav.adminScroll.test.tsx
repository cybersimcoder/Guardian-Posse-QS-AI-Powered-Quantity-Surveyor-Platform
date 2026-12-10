/**
 * GlobalNav — admin nav scroll / visibility at 1024 px viewport
 *
 * What is being tested
 * ────────────────────
 * At 1024 px width (minimum desktop breakpoint) the nav container uses
 * `overflow-x-auto` so every button is reachable by horizontal scroll.
  * This test confirms that all 9 nav entries — "Projects" plus the 8
  * dropdown menus (Nuclear, Edge Control Center,
  * Secure Comms, Apps, Sovereignty, Command) —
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
import { PROJECT_NUCLEAR_TOOLS } from "@/lib/project-nuclear-tools";

let navLocation = "/dashboard";

// ── Mock wouter ───────────────────────────────────────────────────────────────
vi.mock("wouter", () => ({
  useLocation: () => [navLocation, vi.fn()],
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
    apiSessionStatus: "ready",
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
    navLocation = "/dashboard";
    setViewportWidth(1024);
  });

  it("offers every moved radiological tool in Nuclear with the current project preserved", () => {
    navLocation = "/projects/project-1/risk";
    render(<GlobalNav />);
    fireEvent.click(screen.getByRole("button", { name: /^Nuclear$/i }));
    for (const tool of PROJECT_NUCLEAR_TOOLS) {
      expect(screen.getByRole("link", { name: tool.name }).getAttribute("href"))
        .toBe(`/projects/project-1${tool.suffix}`);
    }
    expect(screen.getByRole("link", { name: "PSDAR Builder" })).toBeTruthy();
  });

  it("offers project-picker links for all moved tools outside a project", () => {
    render(<GlobalNav />);
    fireEvent.click(screen.getByRole("button", { name: /^Nuclear$/i }));
    for (const tool of PROJECT_NUCLEAR_TOOLS) {
      expect(screen.getByRole("link", { name: tool.name }).getAttribute("href"))
        .toBe(`/nuclear-project-tools${tool.suffix}`);
    }
  });

  it("includes the moved nuclear links in mobile navigation", () => {
    setViewportWidth(375);
    navLocation = "/projects/mobile-project";
    render(<GlobalNav />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    for (const tool of PROJECT_NUCLEAR_TOOLS) {
      expect(screen.getByRole("link", { name: tool.name }).getAttribute("href"))
        .toBe(`/projects/mobile-project${tool.suffix}`);
    }
    expect(screen.queryByRole("link", { name: "Knowledge Graph" })).toBeNull();
  });

  it("renders the curated desktop nav buttons without the retired menus", () => {
    render(<GlobalNav />);

    // Direct link
    expect(screen.getByRole("link", { name: /Projects/i })).toBeTruthy();

    // Dropdown trigger buttons (all menus including admin-only ones)
    const buttonLabels = [
      /Edge Control Center/i,
      /^Cybersecurity$/i,
      /^Laser & Photonics$/i,
      /Nuclear/i,
      /Secure Comms/i,
      /Apps/i,
      /Sovereignty/i,
      /Command/i,
    ];

    for (const label of buttonLabels) {
      expect(
        screen.getByRole("button", { name: label }),
        `Expected a button matching ${label}`
      ).toBeTruthy();
    }
    for (const removed of [/^Project Management$/i, /^Robot Governance$/i, /^SpiderClaw$/i]) {
      expect(screen.queryByRole("button", { name: removed })).toBeNull();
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

  it("Command menu button has the same clickable surface as Nuclear (no clipping sentinel)", () => {
    render(<GlobalNav />);

    // Both buttons must exist in the same nav scroll container.
    // Absence of either would indicate the button was clipped out of the DOM.
    const productsBtn = screen.getByRole("button", { name: /^Nuclear$/i });
    const commandBtn   = screen.getByRole("button", { name: /Command/i });

    // Both should be descendants of the same nav element
    const navEl = document.querySelector("nav");
    expect(navEl).not.toBeNull();
    expect(navEl!.contains(productsBtn)).toBe(true);
    expect(navEl!.contains(commandBtn)).toBe(true);
  });

  it("keeps Edge Control Center focused on current telemetry and governed installation", () => {
    render(<GlobalNav />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Edge Control Center/i }));
    });

    for (const name of ["Hub & Edge Overview",
      "Pi Fleet Telemetry", "Package Installer", "Customer Installation & Receipts"]) {
      expect(screen.getByRole("link", { name: new RegExp(name) })).toBeTruthy();
    }
    expect(screen.queryByRole("link", { name: /Mac Hub Readiness/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Governance & Compression/i })).toBeNull();
    expect(screen.getByRole("link", { name: /Customer Installation & Receipts/ }).getAttribute("href"))
      .toContain("/sovereign-wl-composer/setup");
    expect(screen.queryByText(/1 · Download Governance SDK/i)).toBeNull();
    expect(screen.queryByText(/2 · Install Encoder \/ Decoder/i)).toBeNull();
    expect(screen.queryByText(/3 · Configure Codebook/i)).toBeNull();
    expect(screen.queryByText(/VeriGate Pi Testbed/i)).toBeNull();
    expect(screen.queryByText(/Gather Installation Logs/i)).toBeNull();
    expect(screen.queryByText(/Post-Install Monitoring/i)).toBeNull();
    expect(screen.queryByText(/Review & Govern/i)).toBeNull();
    for (const removed of [
      /Security Setup — complete in order/i,
      /Verify Pi Identity/i, /Issue Access Tokens/i, /Encrypt Fleet Commands/i,
      /Control Pi Network/i, /Rotate Encryption Keys/i, /Vulnerability Tracking/i,
      /Dogfooding Gate/i, /Threat Monitoring/i, /^Compliance Posture$/i,
      /^Security Operations$/i,
      /Scripts Directory/i, /Initial Hub Setup/i, /Mission Ops Center/i,
      /BFS Automations/i, /Add a New Pi/i, /Offline \/ Air-Gap Ops/i,
    ]) {
      expect(screen.queryByText(removed)).toBeNull();
    }
    expect(screen.getByText(/Hub & Edge Overview/i)).toBeTruthy();
    expect(screen.getByText(/Pi Fleet Telemetry/i)).toBeTruthy();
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

});
