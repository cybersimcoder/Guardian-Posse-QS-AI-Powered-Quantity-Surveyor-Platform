/**
 * SovereignSiteComposer — profile-ID storage regression guard (#673)
 *
 * Confirms that switching from one site profile to another REPLACES the stored
 * profile ID in sessionStorage (key: ssc_activeId), and does NOT accumulate /
 * append previous selections.
 *
 * The implementation uses React state `setActiveId(p.id)` (a plain assignment,
 * not a concat), mirrored to sessionStorage via `sessionStorage.setItem("ssc_activeId", id)`.
 * This test is a regression guard against any refactor that accidentally
 * switches to an append-style pattern.
 */

import React from "react";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import SovereignSiteComposer from "../SovereignSiteComposer";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

beforeEach(() => {
  sessionStorage.clear();
});

/** Click a profile card by partial heading label match. */
function selectProfile(label: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(label, "i") }));
}

// ─────────────────────────────────────────────────────────────────────────────

describe("SovereignSiteComposer — profile ID replacement guard (#673)", () => {
  it("selecting a profile writes its id to ssc_activeId in sessionStorage", () => {
    render(<SovereignSiteComposer />);
    selectProfile("Nuclear Operations");
    const stored = sessionStorage.getItem("ssc_activeId");
    expect(stored).toBeTruthy();
    expect(stored).toBe("nuclear");
  });

  it("switching from one profile to another REPLACES the stored id (not appends)", () => {
    render(<SovereignSiteComposer />);

    // Step 1: select Nuclear
    selectProfile("Nuclear Operations");
    const first = sessionStorage.getItem("ssc_activeId");
    expect(first).toBe("nuclear");

    // Close the detail panel (click again to toggle off)
    selectProfile("Nuclear Operations");
    // Now select Hospital
    selectProfile("Hospital");
    const second = sessionStorage.getItem("ssc_activeId");

    // Must be a single ID — never a comma-separated list
    expect(second).toBe("hospital");
    expect(second).not.toContain("nuclear");
    expect(second).not.toContain(",");
  });

  it("deselecting the active profile removes the id from sessionStorage", () => {
    render(<SovereignSiteComposer />);

    // Select then deselect
    selectProfile("Nuclear Operations");
    expect(sessionStorage.getItem("ssc_activeId")).toBe("nuclear");

    selectProfile("Nuclear Operations"); // toggle off
    // The component calls sessionStorage.removeItem when activeId becomes null
    const after = sessionStorage.getItem("ssc_activeId");
    expect(after).toBeNull();
  });

  it("cycling through three profiles ends with only the last id stored", () => {
    render(<SovereignSiteComposer />);

    selectProfile("Nuclear Operations");
    selectProfile("Nuclear Operations"); // close

    selectProfile("Grid");
    selectProfile("Grid"); // close

    selectProfile("Defense");
    const final = sessionStorage.getItem("ssc_activeId");

    expect(final).toBe("defense");
    // Confirm earlier profile IDs are NOT present
    expect(final).not.toContain("nuclear");
    expect(final).not.toContain("grid");
  });
});
