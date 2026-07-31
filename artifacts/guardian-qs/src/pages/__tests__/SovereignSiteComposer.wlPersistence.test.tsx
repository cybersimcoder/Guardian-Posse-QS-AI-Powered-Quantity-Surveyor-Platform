/**
 * White-label field persistence across navigation
 *
 * Guards the sessionStorage round-trip for ssc_wlOrg / ssc_wlDomain so that
 * a buyer who types their org name, navigates away, and comes back still sees
 * their input pre-populated in the form fields.
 *
 * Strategy:
 *  1. Render <SovereignSiteComposer />, fire change events on both inputs.
 *  2. The useEffect hooks write the new values to sessionStorage.
 *  3. Unmount the component (simulates navigating away).
 *  4. Re-mount the component (simulates navigating back) — the lazy initialisers
 *     read from sessionStorage, so the inputs should reflect the earlier values.
 */

import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

// ── Silence framer-motion (needs browser animation APIs absent in jsdom) ──────
vi.mock("framer-motion", () => {
  const React = require("react");
  const proxy = new Proxy(
    {},
    {
      get: (_t, prop) =>
        React.forwardRef(
          ({ children, ...rest }: React.HTMLAttributes<HTMLElement>, ref: React.Ref<HTMLElement>) =>
            React.createElement(String(prop), { ...rest, ref }, children),
        ),
    },
  );
  return {
    motion: proxy,
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    useAnimation: () => ({ start: vi.fn() }),
    useInView: () => true,
  };
});

// ── Silence wouter (not needed for this render test) ─────────────────────────
vi.mock("wouter", () => ({
  useLocation: () => ["/sovereign-site-composer", vi.fn()],
  Link: ({ children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement("a", rest, children),
}));

// ── Silence Clerk (auth hooks not needed) ────────────────────────────────────
vi.mock("@clerk/react", () => ({
  useUser: () => ({ isSignedIn: false, user: null }),
  useAuth: () => ({ isSignedIn: false }),
  SignedIn: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  SignedOut: () => null,
  UserButton: () => null,
}));

import SovereignSiteComposer from "../SovereignSiteComposer";

// ─────────────────────────────────────────────────────────────────────────────

/** Find the "Organisation name" input (placeholder = "Guardian Posse"). */
function getOrgInput() {
  return screen.getByPlaceholderText("Guardian Posse") as HTMLInputElement;
}

/** Find the "Primary domain" input (placeholder = "yourorg.com"). */
function getDomainInput() {
  return screen.getByPlaceholderText("yourorg.com") as HTMLInputElement;
}

// ─────────────────────────────────────────────────────────────────────────────

describe("SovereignSiteComposer — white-label field persistence", () => {
  beforeEach(() => {
    // Start each test with a clean sessionStorage so tests don't bleed into
    // each other.
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
  });

  it("persists wlOrg to sessionStorage as the user types", async () => {
    render(<SovereignSiteComposer />);

    await act(async () => {
      fireEvent.change(getOrgInput(), { target: { value: "Acme Corp" } });
    });

    expect(sessionStorage.getItem("ssc_wlOrg")).toBe("Acme Corp");
  });

  it("persists wlDomain to sessionStorage as the user types", async () => {
    render(<SovereignSiteComposer />);

    await act(async () => {
      fireEvent.change(getDomainInput(), { target: { value: "acme.io" } });
    });

    expect(sessionStorage.getItem("ssc_wlDomain")).toBe("acme.io");
  });

  it("restores wlOrg from sessionStorage when the component remounts", async () => {
    // First mount — user types their org name.
    const { unmount } = render(<SovereignSiteComposer />);

    await act(async () => {
      fireEvent.change(getOrgInput(), { target: { value: "Pinnacle Systems" } });
    });

    // Confirm sessionStorage was written before unmount.
    expect(sessionStorage.getItem("ssc_wlOrg")).toBe("Pinnacle Systems");

    // Navigate away.
    unmount();

    // Navigate back — fresh mount reads sessionStorage via lazy initialiser.
    render(<SovereignSiteComposer />);
    expect(getOrgInput().value).toBe("Pinnacle Systems");
  });

  it("restores wlDomain from sessionStorage when the component remounts", async () => {
    // First mount — user types their domain.
    const { unmount } = render(<SovereignSiteComposer />);

    await act(async () => {
      fireEvent.change(getDomainInput(), { target: { value: "pinnacle.io" } });
    });

    expect(sessionStorage.getItem("ssc_wlDomain")).toBe("pinnacle.io");

    // Navigate away then back.
    unmount();
    render(<SovereignSiteComposer />);
    expect(getDomainInput().value).toBe("pinnacle.io");
  });

  it("restores both wlOrg and wlDomain together after remount", async () => {
    const { unmount } = render(<SovereignSiteComposer />);

    await act(async () => {
      fireEvent.change(getOrgInput(),    { target: { value: "Global Cyber" } });
      fireEvent.change(getDomainInput(), { target: { value: "globalcyber.com" } });
    });

    unmount();

    render(<SovereignSiteComposer />);
    expect(getOrgInput().value).toBe("Global Cyber");
    expect(getDomainInput().value).toBe("globalcyber.com");
  });

  it("shows default placeholders when sessionStorage is empty (fresh visit)", () => {
    // sessionStorage is clear (beforeEach cleared it).
    render(<SovereignSiteComposer />);

    // Defaults: "Guardian Posse" and "yourorg.com".
    expect(getOrgInput().value).toBe("Guardian Posse");
    expect(getDomainInput().value).toBe("yourorg.com");
  });
});
