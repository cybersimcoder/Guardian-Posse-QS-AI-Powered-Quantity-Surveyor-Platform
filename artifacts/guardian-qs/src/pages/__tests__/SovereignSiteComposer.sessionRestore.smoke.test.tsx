/**
 * Smoke tests — SovereignSiteComposer sessionStorage restore at mobile viewports
 *
 * Guards the sessionStorage-backed state initialisation added for
 * QGXGF-CR / FAM-VSF so that both `ssc_activeId` (selected profile)
 * and `ssc_computeTier` (Compute Tier toggle) survive an in-tab reload
 * and render correctly on a 768 px (tablet / mobile-landscape) viewport.
 *
 * Three complementary layers:
 *
 *  1. Cold-mount tests — no pre-existing sessionStorage; profile detail
 *     panel is absent and both keys are absent.
 *
 *  2. Selection-write tests — select a profile card and enable Compute
 *     Tier; confirm both sessionStorage keys are written immediately.
 *
 *  3. Reload-restore tests — pre-populate sessionStorage, mount the
 *     component (simulating a reload), and confirm the profile detail
 *     panel and Compute Tier indicators are visible in the DOM.
 *     All restore tests run with window.innerWidth = 768 px so that
 *     regressions that hide or conditionally omit elements at narrow
 *     widths are caught immediately.
 */

import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

// ── Profile ids and labels drawn from the component source ──────────────────
const PROFILES = [
  { id: "nuclear",   label: "Nuclear Operations" },
  { id: "hospital",  label: "Hospital / Health System" },
  { id: "grid",      label: "Grid / Utility Operator" },
  { id: "maritime",  label: "Port / Maritime Authority" },
  { id: "defense",   label: "Defense / GovCon" },
  { id: "financial", label: "Financial Institution" },
] as const;

type ProfileId = (typeof PROFILES)[number]["id"];

// ── sessionStorage helpers ──────────────────────────────────────────────────

function clearSsc() {
  try {
    sessionStorage.removeItem("ssc_activeId");
    sessionStorage.removeItem("ssc_computeTier");
  } catch { /* ignore */ }
}

function setSsc(activeId: ProfileId | null, computeTier: boolean) {
  try {
    if (activeId) sessionStorage.setItem("ssc_activeId", activeId);
    else sessionStorage.removeItem("ssc_activeId");
    sessionStorage.setItem("ssc_computeTier", computeTier ? "1" : "0");
  } catch { /* ignore */ }
}

// ── Mobile viewport mock ────────────────────────────────────────────────────
// jsdom does not apply CSS media queries, but we can assert the component
// doesn't crash / hide required elements when innerWidth is 768 px.

let originalInnerWidth: PropertyDescriptor | undefined;

function mockMobileViewport(width = 768) {
  originalInnerWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable:     true,
    value:        width,
  });
  // Also trigger a resize event so any width-sensitive effects run.
  window.dispatchEvent(new Event("resize"));
}

function restoreViewport() {
  if (originalInnerWidth) {
    Object.defineProperty(window, "innerWidth", originalInnerWidth);
  } else {
    Object.defineProperty(window, "innerWidth", {
      configurable: true, writable: true, value: 1024,
    });
  }
  window.dispatchEvent(new Event("resize"));
}

// ── Lazy component import ────────────────────────────────────────────────────
// Imported once, after any mocks are in place.
let SovereignSiteComposer: React.ComponentType;

async function getComponent() {
  if (!SovereignSiteComposer) {
    const mod = await import("../SovereignSiteComposer");
    SovereignSiteComposer = mod.default;
  }
  return SovereignSiteComposer;
}

// ════════════════════════════════════════════════════════════════════════════
// Layer 1 — Cold-mount (no sessionStorage data)
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — cold mount (no saved session)", () => {
  beforeEach(() => { clearSsc(); });
  afterEach(() => { cleanup(); clearSsc(); });

  it("renders the site-profile selector section", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    // The profile section heading text is always present.
    expect(screen.getByText(/Select your site profile/i)).toBeTruthy();
  });

  it("renders all 6 profile cards", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    for (const p of PROFILES) {
      expect(screen.getByText(p.label)).toBeTruthy();
    }
  });

  it("does NOT show the profile detail panel when no profile is saved", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    // The detail panel header text only appears once a profile is selected.
    expect(screen.queryByText(/Active Governance Stack/i)).toBeNull();
  });

  it("does NOT write ssc_activeId to sessionStorage on cold mount", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(sessionStorage.getItem("ssc_activeId")).toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 2 — Selection writes to sessionStorage immediately
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — profile selection writes sessionStorage", () => {
  beforeEach(() => { clearSsc(); });
  afterEach(() => { cleanup(); clearSsc(); });

  it("writes ssc_activeId when the nuclear profile card is clicked", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    fireEvent.click(screen.getByText("Nuclear Operations"));
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");
  });

  it("writes ssc_activeId when the defense profile card is clicked", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    fireEvent.click(screen.getByText("Defense / GovCon"));
    expect(sessionStorage.getItem("ssc_activeId")).toBe("defense");
  });

  it("clears ssc_activeId when the same profile is clicked again (deselect)", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    fireEvent.click(screen.getByText("Nuclear Operations"));
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");
    fireEvent.click(screen.getByText("Nuclear Operations"));
    expect(sessionStorage.getItem("ssc_activeId")).toBeNull();
  });

  it("REPLACES (not appends) ssc_activeId when switching from one profile to another", async () => {
    // Task #673: switching profile A → B must store "B", never "A,B" or "A B".
    const Cmp = await getComponent();
    render(<Cmp />);
    fireEvent.click(screen.getByText("Nuclear Operations"));
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");
    fireEvent.click(screen.getByText("Defense / GovCon"));
    const stored = sessionStorage.getItem("ssc_activeId");
    // Must be exactly the new profile ID, not an accumulated list.
    expect(stored).toBe("defense");
    expect(stored).not.toContain("nuclear");
    expect(stored).not.toContain(",");
    expect(stored).not.toContain(" ");
  });

  it("writes ssc_computeTier=1 when Compute Tier is enabled", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    // Select a profile first so the Compute Tier button is visible.
    fireEvent.click(screen.getByText("Grid / Utility Operator"));
    const toggleBtn = screen.getByTitle(/remembered for your current browser session/i);
    fireEvent.click(toggleBtn);
    expect(sessionStorage.getItem("ssc_computeTier")).toBe("1");
  });

  it("writes ssc_computeTier=0 when Compute Tier is disabled again", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    fireEvent.click(screen.getByText("Grid / Utility Operator"));
    const toggleBtn = screen.getByTitle(/remembered for your current browser session/i);
    fireEvent.click(toggleBtn); // enable
    fireEvent.click(toggleBtn); // disable
    expect(sessionStorage.getItem("ssc_computeTier")).toBe("0");
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 3 — Reload restore at 768 px mobile viewport
//
// Each test:
//   a) Pre-sets sessionStorage (simulating a prior session),
//   b) Mocks window.innerWidth = 768 px,
//   c) Mounts SovereignSiteComposer fresh (simulating a page reload),
//   d) Asserts the restored state is present in the DOM.
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — reload restore at 768 px viewport", () => {
  beforeEach(() => {
    clearSsc();
    mockMobileViewport(768);
  });
  afterEach(() => {
    cleanup();
    clearSsc();
    restoreViewport();
  });

  it("restores the nuclear profile and shows the detail panel header", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    // The detail panel header always contains "Active Governance Stack"
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
  });

  it("shows the correct profile label in the restored detail panel", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    // The header bar reads "Nuclear Operations — Active Governance Stack"
    // and the profile card button also carries the label — use getAllByText.
    expect(screen.getAllByText(/Nuclear Operations/i).length).toBeGreaterThan(0);
  });

  it("restores the hospital profile and shows its label in the detail panel", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Hospital \/ Health System/i).length).toBeGreaterThan(0);
  });

  it("restores the grid profile and shows its label in the detail panel", async () => {
    setSsc("grid", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Grid \/ Utility Operator/i).length).toBeGreaterThan(0);
  });

  it("restores the defense profile and shows its label in the detail panel", async () => {
    setSsc("defense", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Defense \/ GovCon/i).length).toBeGreaterThan(0);
  });

  it("restores the maritime profile and shows its label in the detail panel", async () => {
    setSsc("maritime", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Port \/ Maritime Authority/i).length).toBeGreaterThan(0);
  });

  it("restores the financial profile and shows its label in the detail panel", async () => {
    setSsc("financial", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Financial Institution/i).length).toBeGreaterThan(0);
  });

  it("shows chain activation cards when profile is restored", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    // Chain cards use "ALL LIVE" badge in the detail panel.
    expect(screen.getByText(/ALL LIVE/i)).toBeTruthy();
  });

  it("shows regulatory coverage bars section when profile is restored", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Regulatory Coverage/i)).toBeTruthy();
  });

  it("shows the air-gap bundle manifest when profile is restored", async () => {
    setSsc("defense", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/VSFBP-CR Signed Manifest/i)).toBeTruthy();
  });

  it("shows the VSFSD-CR receipt in the chain strip when profile is restored", async () => {
    setSsc("grid", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    // Receipt chain strip always ends with VSFSD-CR
    const receipts = screen.getAllByText("VSFSD-CR");
    expect(receipts.length).toBeGreaterThan(0);
  });

  // ── Compute Tier restore ────────────────────────────────────────────────

  it("restores Compute Tier active state alongside the profile at 768 px", async () => {
    setSsc("nuclear", true);
    const Cmp = await getComponent();
    render(<Cmp />);
    // When Compute Tier is active the button reads "QGXGF-CR ACTIVE"
    expect(screen.getByText(/QGXGF-CR ACTIVE/i)).toBeTruthy();
  });

  it("shows QGXGF-CR in the receipt chain strip when Compute Tier is restored active", async () => {
    setSsc("nuclear", true);
    const Cmp = await getComponent();
    render(<Cmp />);
    // QGXGF-CR appears in multiple places when Compute Tier is active.
    const nodes = screen.getAllByText("QGXGF-CR");
    expect(nodes.length).toBeGreaterThan(0);
  });

  it("shows the QGXGF-CR compute firmware bundle item when Compute Tier is restored active", async () => {
    setSsc("defense", true);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/QGXGF-CR compute firmware/i)).toBeTruthy();
  });

  it("does NOT show QGXGF-CR ACTIVE badge when ssc_computeTier is 0 after restore", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.queryByText(/QGXGF-CR ACTIVE/i)).toBeNull();
  });

  it("shows 'Enable QGXGF-CR' button text when Compute Tier is restored as inactive", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Enable QGXGF-CR/i)).toBeTruthy();
  });

  // ── No crash / all 6 profile cards still present at 768 px ───────────

  it("still renders all 6 profile selector cards after restore at 768 px", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    for (const p of PROFILES) {
      expect(screen.getAllByText(p.label).length).toBeGreaterThan(0);
    }
  });

  it("selected profile card shows the CheckCircle indicator (selected state) at 768 px", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    // The profile detail panel header is the clearest selected-state signal.
    // Combined with the "ALL LIVE" badge this confirms selected rendering.
    expect(screen.getByText(/ALL LIVE/i)).toBeTruthy();
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 3b — Verify correct profile is restored (not a wrong one)
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — correct profile identity restored at 768 px", () => {
  beforeEach(() => {
    clearSsc();
    mockMobileViewport(768);
  });
  afterEach(() => {
    cleanup();
    clearSsc();
    restoreViewport();
  });

  it("restoring 'defense' does NOT show 'Nuclear Operations' in the detail panel header", async () => {
    setSsc("defense", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    // The detail panel header format is "<Profile Label> — Active Governance Stack".
    // We confirm the header contains the right profile label by checking the
    // heading element, not just any occurrence of the label text.
    const heading = screen.getByText(/Active Governance Stack/i);
    // The heading's parentElement should contain "Defense / GovCon", not "Nuclear Operations"
    expect(heading.textContent).not.toMatch(/Nuclear Operations/);
    expect(heading.textContent).toMatch(/Defense \/ GovCon/);
  });

  it("restoring 'financial' shows FFIEC CAT in the regulatory coverage section", async () => {
    setSsc("financial", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    // FFIEC CAT appears in the financial profile's reg bars
    expect(screen.getAllByText(/FFIEC CAT/i).length).toBeGreaterThan(0);
  });

  it("restoring 'hospital' shows HIPAA Security Rule in the regulatory coverage section", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/HIPAA Security Rule/i)).toBeTruthy();
  });

  it("restoring 'nuclear' shows NRC 10 CFR 50 in the regulatory coverage section", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/NRC 10 CFR 50/i)).toBeTruthy();
  });

  it("restoring 'grid' shows NERC CIP v7 in the regulatory coverage section", async () => {
    setSsc("grid", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/NERC CIP v7/i)).toBeTruthy();
  });

  it("restoring 'maritime' shows MTSA 33 CFR 105 in the regulatory coverage section", async () => {
    setSsc("maritime", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/MTSA 33 CFR 105/i)).toBeTruthy();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 4 — Stale / unknown profile ID in sessionStorage
//
// Verifies that a stored ssc_activeId that no longer matches any current
// profile (e.g., after a rename or removal) does NOT crash the component.
// The detail panel must be absent; all 6 selector cards must still render.
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — stale / unknown profile ID in sessionStorage", () => {
  beforeEach(() => { clearSsc(); });
  afterEach(() => { cleanup(); clearSsc(); });

  it("renders without throwing when ssc_activeId is an unknown value", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("does NOT show the profile detail panel when ssc_activeId is unknown", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.queryByText(/Active Governance Stack/i)).toBeNull();
  });

  it("still renders all 6 profile selector cards when ssc_activeId is unknown", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    const Cmp = await getComponent();
    render(<Cmp />);
    for (const p of PROFILES) {
      expect(screen.getAllByText(p.label).length).toBeGreaterThan(0);
    }
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 4b — Stale white-label fields alongside unknown profile ID
//
// Guards the silent-inconsistency scenario: ssc_wlOrg / ssc_wlDomain are
// stored from a prior session but ssc_activeId no longer matches any profile.
//
// Product decision: the white-label inputs are always rendered (section 03 is
// not gated on an active profile), so stored values survive and are shown as-is.
// The component must not crash, and the detail panel must remain absent.
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — stale white-label fields with unknown profile ID", () => {
  beforeEach(() => {
    clearSsc();
    try {
      sessionStorage.removeItem("ssc_wlOrg");
      sessionStorage.removeItem("ssc_wlDomain");
    } catch { /* ignore */ }
  });
  afterEach(() => {
    cleanup();
    clearSsc();
    try {
      sessionStorage.removeItem("ssc_wlOrg");
      sessionStorage.removeItem("ssc_wlDomain");
    } catch { /* ignore */ }
  });

  it("renders without throwing when ssc_wlOrg and ssc_wlDomain are set alongside an unknown ssc_activeId", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlOrg",    "Orphaned Org LLC");
    sessionStorage.setItem("ssc_wlDomain", "orphaned.example.com");
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("does NOT show the profile detail panel when ssc_activeId is unknown (even with wlOrg/wlDomain set)", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlOrg",    "Orphaned Org LLC");
    sessionStorage.setItem("ssc_wlDomain", "orphaned.example.com");
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.queryByText(/Active Governance Stack/i)).toBeNull();
  });

  it("still renders all 6 profile selector cards when wlOrg/wlDomain are orphaned", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlOrg",    "Orphaned Org LLC");
    sessionStorage.setItem("ssc_wlDomain", "orphaned.example.com");
    const Cmp = await getComponent();
    render(<Cmp />);
    for (const p of PROFILES) {
      expect(screen.getAllByText(p.label).length).toBeGreaterThan(0);
    }
  });

  it("renders the Organisation name input with the stored orphaned value", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlOrg",    "Orphaned Org LLC");
    sessionStorage.setItem("ssc_wlDomain", "orphaned.example.com");
    const Cmp = await getComponent();
    render(<Cmp />);
    // The white-label section (03) renders regardless of active profile.
    const orgInput = screen.getByDisplayValue("Orphaned Org LLC");
    expect(orgInput).toBeTruthy();
  });

  it("renders the Primary domain input with the stored orphaned value", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlOrg",    "Orphaned Org LLC");
    sessionStorage.setItem("ssc_wlDomain", "orphaned.example.com");
    const Cmp = await getComponent();
    render(<Cmp />);
    const domainInput = screen.getByDisplayValue("orphaned.example.com");
    expect(domainInput).toBeTruthy();
  });

  it("renders without throwing when only ssc_wlOrg is set (no ssc_wlDomain) and profile is unknown", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlOrg",    "Solo Org");
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("renders without throwing when only ssc_wlDomain is set (no ssc_wlOrg) and profile is unknown", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlDomain", "solo-domain.example.com");
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("renders the White-Label Configuration section heading regardless of stale profile", async () => {
    sessionStorage.setItem("ssc_activeId", "unknown-site");
    sessionStorage.setItem("ssc_wlOrg",    "Orphaned Org LLC");
    sessionStorage.setItem("ssc_wlDomain", "orphaned.example.com");
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/White-Label Configuration/i)).toBeTruthy();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 5 — sessionStorage completely blocked (getItem / setItem always throw)
//
// Browsers in strict private mode or locked-down enterprise environments can
// throw on ANY sessionStorage access.  The try/catch blocks in
// SovereignSiteComposer must keep the component fully functional with safe
// defaults when storage is unavailable.
//
// Test A: getItem always throws → component mounts showing cold state
//         (no profile selected, no detail panel, all 6 profile cards visible).
//
// Test B: setItem always throws → selecting a profile causes no unhandled
//         error and the detail panel still renders correctly.
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — sessionStorage completely blocked", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    clearSsc();
  });

  it("mounts without error when sessionStorage.getItem always throws", async () => {
    // Stub getItem to throw before the component reads its initial state.
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("SecurityError: storage is blocked", "SecurityError");
    });

    const Cmp = await getComponent();

    // The component must not throw during mount.
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the cold (no-profile-selected) state when getItem always throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("SecurityError: storage is blocked", "SecurityError");
    });

    const Cmp = await getComponent();
    render(<Cmp />);

    // Cold state: the profile-selector heading must be present …
    expect(screen.getByText(/Select your site profile/i)).toBeTruthy();
    // … and the detail panel must NOT be shown.
    expect(screen.queryByText(/Active Governance Stack/i)).toBeNull();
  });

  it("renders all 6 profile selector cards when getItem always throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("SecurityError: storage is blocked", "SecurityError");
    });

    const Cmp = await getComponent();
    render(<Cmp />);

    for (const p of PROFILES) {
      expect(screen.getAllByText(p.label).length).toBeGreaterThan(0);
    }
  });

  it("does not surface an unhandled error when setItem always throws and a profile is selected", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("SecurityError: storage is blocked", "SecurityError");
    });

    const Cmp = await getComponent();
    render(<Cmp />);

    // Selecting a profile triggers the useEffect that calls setItem.
    // The try/catch must absorb the throw without crashing the component.
    expect(() => {
      fireEvent.click(screen.getByText("Nuclear Operations"));
    }).not.toThrow();
  });

  it("shows the profile detail panel after selection even when setItem always throws", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("SecurityError: storage is blocked", "SecurityError");
    });

    const Cmp = await getComponent();
    render(<Cmp />);

    fireEvent.click(screen.getByText("Nuclear Operations"));

    // The detail panel must be visible — storage failure must not prevent
    // in-memory state from updating.
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 6 — Reload restore at 375 px portrait-phone viewport
//
// Mirrors every Layer 3 assertion at window.innerWidth = 375 px — narrower
// than the Tailwind `sm:` breakpoint (640 px) — to catch regressions that
// conditionally hide or omit elements at the smallest common phone width.
//
// Each test:
//   a) Pre-sets sessionStorage (simulating a prior session),
//   b) Mocks window.innerWidth = 375 px,
//   c) Mounts SovereignSiteComposer fresh (simulating a page reload),
//   d) Asserts the restored state is present in the DOM.
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — reload restore at 375 px portrait-phone viewport", () => {
  beforeEach(() => {
    clearSsc();
    mockMobileViewport(375);
  });
  afterEach(() => {
    cleanup();
    clearSsc();
    restoreViewport();
  });

  it("restores the nuclear profile and shows the detail panel header", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
  });

  it("shows the correct profile label in the restored detail panel", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getAllByText(/Nuclear Operations/i).length).toBeGreaterThan(0);
  });

  it("restores the hospital profile and shows its label in the detail panel", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Hospital \/ Health System/i).length).toBeGreaterThan(0);
  });

  it("restores the grid profile and shows its label in the detail panel", async () => {
    setSsc("grid", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Grid \/ Utility Operator/i).length).toBeGreaterThan(0);
  });

  it("restores the defense profile and shows its label in the detail panel", async () => {
    setSsc("defense", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Defense \/ GovCon/i).length).toBeGreaterThan(0);
  });

  it("restores the maritime profile and shows its label in the detail panel", async () => {
    setSsc("maritime", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Port \/ Maritime Authority/i).length).toBeGreaterThan(0);
  });

  it("restores the financial profile and shows its label in the detail panel", async () => {
    setSsc("financial", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
    expect(screen.getAllByText(/Financial Institution/i).length).toBeGreaterThan(0);
  });

  it("shows chain activation cards (ALL LIVE badge) when profile is restored", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/ALL LIVE/i)).toBeTruthy();
  });

  it("shows regulatory coverage bars section when profile is restored", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Regulatory Coverage/i)).toBeTruthy();
  });

  it("shows the air-gap bundle manifest when profile is restored", async () => {
    setSsc("defense", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/VSFBP-CR Signed Manifest/i)).toBeTruthy();
  });

  it("shows the VSFSD-CR receipt in the chain strip when profile is restored", async () => {
    setSsc("grid", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    const receipts = screen.getAllByText("VSFSD-CR");
    expect(receipts.length).toBeGreaterThan(0);
  });

  // ── Compute Tier restore at 375 px ─────────────────────────────────────

  it("restores Compute Tier active state alongside the profile at 375 px", async () => {
    setSsc("nuclear", true);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/QGXGF-CR ACTIVE/i)).toBeTruthy();
  });

  it("shows QGXGF-CR in the receipt chain strip when Compute Tier is restored active", async () => {
    setSsc("nuclear", true);
    const Cmp = await getComponent();
    render(<Cmp />);
    const nodes = screen.getAllByText("QGXGF-CR");
    expect(nodes.length).toBeGreaterThan(0);
  });

  it("shows the QGXGF-CR compute firmware bundle item when Compute Tier is restored active", async () => {
    setSsc("defense", true);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/QGXGF-CR compute firmware/i)).toBeTruthy();
  });

  it("does NOT show QGXGF-CR ACTIVE badge when ssc_computeTier is 0 after restore", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.queryByText(/QGXGF-CR ACTIVE/i)).toBeNull();
  });

  it("shows 'Enable QGXGF-CR' button text when Compute Tier is restored as inactive", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Enable QGXGF-CR/i)).toBeTruthy();
  });

  // ── No crash / all 6 profile cards still present at 375 px ───────────

  it("still renders all 6 profile selector cards after restore at 375 px", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    for (const p of PROFILES) {
      expect(screen.getAllByText(p.label).length).toBeGreaterThan(0);
    }
  });

  it("selected profile card shows the ALL LIVE indicator (selected state) at 375 px", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/ALL LIVE/i)).toBeTruthy();
    expect(screen.getByText(/Active Governance Stack/i)).toBeTruthy();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Layer 6b — Verify correct profile identity restored at 375 px
// ════════════════════════════════════════════════════════════════════════════

describe("SovereignSiteComposer — correct profile identity restored at 375 px", () => {
  beforeEach(() => {
    clearSsc();
    mockMobileViewport(375);
  });
  afterEach(() => {
    cleanup();
    clearSsc();
    restoreViewport();
  });

  it("restoring 'defense' does NOT show 'Nuclear Operations' in the detail panel header", async () => {
    setSsc("defense", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    const heading = screen.getByText(/Active Governance Stack/i);
    expect(heading.textContent).not.toMatch(/Nuclear Operations/);
    expect(heading.textContent).toMatch(/Defense \/ GovCon/);
  });

  it("restoring 'financial' shows FFIEC CAT in the regulatory coverage section", async () => {
    setSsc("financial", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getAllByText(/FFIEC CAT/i).length).toBeGreaterThan(0);
  });

  it("restoring 'hospital' shows HIPAA Security Rule in the regulatory coverage section", async () => {
    setSsc("hospital", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/HIPAA Security Rule/i)).toBeTruthy();
  });

  it("restoring 'nuclear' shows NRC 10 CFR 50 in the regulatory coverage section", async () => {
    setSsc("nuclear", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/NRC 10 CFR 50/i)).toBeTruthy();
  });

  it("restoring 'grid' shows NERC CIP v7 in the regulatory coverage section", async () => {
    setSsc("grid", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/NERC CIP v7/i)).toBeTruthy();
  });

  it("restoring 'maritime' shows MTSA 33 CFR 105 in the regulatory coverage section", async () => {
    setSsc("maritime", false);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/MTSA 33 CFR 105/i)).toBeTruthy();
  });
});
