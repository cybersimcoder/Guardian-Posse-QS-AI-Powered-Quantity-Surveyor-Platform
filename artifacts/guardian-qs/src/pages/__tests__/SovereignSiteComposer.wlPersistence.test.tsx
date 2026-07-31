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

/** Find the compute-tier toggle button. */
function getComputeTierToggle() {
  return screen.getByTestId("compute-tier-toggle") as HTMLButtonElement;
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

// ─────────────────────────────────────────────────────────────────────────────
// Compute-tier toggle persistence (ssc_computeTier)
// ─────────────────────────────────────────────────────────────────────────────

describe("SovereignSiteComposer — compute-tier toggle persistence", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
  });

  /**
   * Select the first profile card so the profile detail panel (which contains
   * the compute-tier toggle) becomes visible.
   */
  async function selectFirstProfile() {
    // The profile cards are plain <button> elements whose accessible name
    // starts with the profile label.  "Nuclear Operations" is first in PROFILES.
    const profileBtn = screen.getByRole("button", { name: /Nuclear Operations/i });
    await act(async () => {
      fireEvent.click(profileBtn);
    });
  }

  it("writes ssc_computeTier='1' to sessionStorage when the toggle is activated", async () => {
    render(<SovereignSiteComposer />);

    // The toggle lives inside the profile-detail panel; select a profile first.
    await selectFirstProfile();

    // Default: inactive → ssc_computeTier should be "0" or absent.
    expect(sessionStorage.getItem("ssc_computeTier")).not.toBe("1");

    await act(async () => {
      fireEvent.click(getComputeTierToggle());
    });

    expect(sessionStorage.getItem("ssc_computeTier")).toBe("1");
  });

  it("restores the activated compute-tier toggle after an unmount/remount cycle", async () => {
    // ── First mount: select a profile, then activate the compute tier ─────
    const { unmount } = render(<SovereignSiteComposer />);

    await selectFirstProfile();

    await act(async () => {
      fireEvent.click(getComputeTierToggle());
    });

    // Confirm both values were written before we navigate away.
    expect(sessionStorage.getItem("ssc_computeTier")).toBe("1");
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");

    // ── Navigate away ─────────────────────────────────────────────────────
    unmount();

    // ── Navigate back ─────────────────────────────────────────────────────
    // sessionStorage already holds ssc_activeId="nuclear" and
    // ssc_computeTier="1", so both lazy initialisers restore them.
    render(<SovereignSiteComposer />);

    // The profile detail panel is visible again (activeId restored) and the
    // toggle must reflect the activated state.
    expect(getComputeTierToggle().textContent).toContain("QGXGF-CR ACTIVE");
  });

  it("keeps the compute-tier toggle inactive when sessionStorage is empty (fresh visit)", async () => {
    // sessionStorage is clear (beforeEach cleared it).
    render(<SovereignSiteComposer />);

    // Select a profile so the toggle is rendered.
    await selectFirstProfile();

    // Default inactive state shows the enable label.
    expect(getComputeTierToggle().textContent).toContain("Enable QGXGF-CR");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Active profile-ID persistence (ssc_activeId)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * When a buyer clicks a profile card the component stores the profile ID in
 * sessionStorage under "ssc_activeId".  On remount the lazy initialiser reads
 * that value back, so the same profile card appears selected and the detail
 * panel is visible — exactly matching a real navigate-away-and-back round-trip.
 */
describe("SovereignSiteComposer — active profile persistence across navigation", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
  });

  /** Click the profile card whose visible label matches `label`. */
  function clickProfile(label: string) {
    const btn = screen.getByRole("button", { name: new RegExp(label, "i") });
    fireEvent.click(btn);
  }

  /**
   * The detail panel header rendered when a profile is selected:
   *   "<ProfileLabel> — Active Governance Stack"
   * Asserting this text is present confirms the profile is active.
   */
  function activeStackHeading(label: string) {
    return screen.getByText(new RegExp(`${label}.*Active Governance Stack`, "i"));
  }

  it("writes ssc_activeId to sessionStorage when a profile card is clicked", async () => {
    render(<SovereignSiteComposer />);

    await act(async () => {
      clickProfile("Nuclear Operations");
    });

    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");
  });

  it("shows the detail panel for the clicked profile before unmount", async () => {
    render(<SovereignSiteComposer />);

    await act(async () => {
      clickProfile("Nuclear Operations");
    });

    // The detail panel header should be visible.
    expect(activeStackHeading("Nuclear Operations")).toBeTruthy();
  });

  it("restores the active profile on remount after navigating away and back", async () => {
    // ── First mount: user selects "Nuclear Operations" ──────────────────────
    const { unmount } = render(<SovereignSiteComposer />);

    await act(async () => {
      clickProfile("Nuclear Operations");
    });

    // Sanity-check: sessionStorage was written.
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");

    // Navigate away.
    unmount();

    // ── Second mount: simulates navigating back ──────────────────────────────
    render(<SovereignSiteComposer />);

    // The detail panel must be shown for the previously-selected profile.
    expect(activeStackHeading("Nuclear Operations")).toBeTruthy();
    // sessionStorage key must still hold the restored value.
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");
  });

  it("restores a non-default profile (Hospital) on remount", async () => {
    const { unmount } = render(<SovereignSiteComposer />);

    await act(async () => {
      clickProfile("Hospital");
    });

    expect(sessionStorage.getItem("ssc_activeId")).toBe("hospital");

    unmount();

    render(<SovereignSiteComposer />);
    expect(activeStackHeading("Hospital")).toBeTruthy();
  });

  it("does not show any detail panel on a fresh visit (no sessionStorage entry)", () => {
    // sessionStorage is empty — no profile should appear active.
    render(<SovereignSiteComposer />);

    expect(screen.queryByText(/Active Governance Stack/i)).toBeNull();
    expect(sessionStorage.getItem("ssc_activeId")).toBeNull();
  });

  it("clears the active profile when the same card is clicked again (toggle off)", async () => {
    render(<SovereignSiteComposer />);

    // Activate.
    await act(async () => {
      clickProfile("Nuclear Operations");
    });
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");

    // Deactivate — clicking the already-selected card toggles it off.
    await act(async () => {
      clickProfile("Nuclear Operations");
    });

    expect(sessionStorage.getItem("ssc_activeId")).toBeNull();
    expect(screen.queryByText(/Active Governance Stack/i)).toBeNull();
  });
});
