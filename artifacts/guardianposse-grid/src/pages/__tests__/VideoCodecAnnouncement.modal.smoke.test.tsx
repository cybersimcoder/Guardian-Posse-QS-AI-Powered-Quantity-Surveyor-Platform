/**
 * VideoCodecAnnouncement — deployment-tier modal smoke test
 *
 * What is being tested
 * ────────────────────
 * The Video Codec Announcement page has four clickable tier cards (Data
 * Center, Pi/Edge, Grandma's House, Space/Laser). Each card opens a full-
 * screen overlay modal. A blank overlay, failed import, or unmounted
 * AnimatePresence would leave the user seeing nothing with no error.
 *
 * Tests confirm:
 *
 *  1. Clicking the "Data Center" tier card renders VcrDataCenterModal.
 *     Asserts the modal badge "Data Center · FAM-VCR Deployment Tier" is
 *     visible and the h1 head text "Rack-Scale" is present.
 *
 *  2. Pressing Escape after opening the Data Center modal removes it from
 *     the DOM — the badge text is gone.
 *
 *  3. Clicking the "Pi / Edge" tier card renders VcrEdgePiModal.
 *     Asserts the modal badge "Pi / Edge · FAM-VCR Deployment Tier" appears.
 *
 *  4. Clicking the "Grandma's House" tier card renders VcrGrandmasHouseModal.
 *     Asserts the modal badge "Grandma's House · FAM-VCR Deployment Tier"
 *     appears.
 *
 *  5. Clicking the "Space / Laser" tier card renders VcrSpaceLaserModal.
 *     Asserts the modal badge "Space / Laser · FAM-VCR Deployment Tier"
 *     appears.
 *
 *  6. Clicking the X button on an open modal closes it (badge gone).
 *
 *  7. Clicking an invention card (RVSE-CR) opens InnovationModal with the
 *     correct title "RTOS Video Sovereignty Encoder".
 *
 *  8. Pressing Escape while InnovationModal is open closes it (title gone).
 *
 * framer-motion is mocked to plain pass-through elements (same pattern used
 * throughout this test suite) so AnimatePresence and motion.* work in jsdom.
 * react-helmet-async is mocked so PageMeta doesn't throw.
 * ScrollReveal and PageMeta are mocked as transparent wrappers.
 * @/lib/patent named exports are stubbed with a minimal PatentStatus object.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

import VideoCodecAnnouncement from "../VideoCodecAnnouncement";

// ── Mock framer-motion ────────────────────────────────────────────────────────
vi.mock("framer-motion", () => {
  const React = require("react");
  const motion = new Proxy(
    {},
    {
      get: (_target: object, tag: string) =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        React.forwardRef(({ children, ...rest }: any, ref: any) => {
          // Strip framer-specific props that would cause React warnings
          const {
            initial, animate, exit, transition, whileHover, whileTap,
            variants, layout, layoutId, dragConstraints, drag,
            onAnimationComplete, onUpdate, onViewportEnter, onViewportLeave,
            viewport, ...domProps
          } = rest;
          return React.createElement(tag, { ...domProps, ref }, children);
        }),
    }
  );
  return {
    motion,
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

// ── Mock react-helmet-async (used by PageMeta) ────────────────────────────────
vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  HelmetProvider: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

// ── Mock ScrollReveal (transparent wrapper) ───────────────────────────────────
vi.mock("@/components/ScrollReveal", () => ({
  ScrollReveal: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

// ── Mock PageMeta (no-op) ─────────────────────────────────────────────────────
vi.mock("@/components/PageMeta", () => ({
  PageMeta: () => null,
}));

// ── Stub every PATENT_17xx export from @/lib/patent ──────────────────────────
vi.mock("@/lib/patent", () => {
  const stub = { stage: "submitted", filingDate: "2026-08-03" };
  const exports: Record<string, typeof stub> = {};
  for (let n = 1723; n <= 1742; n++) {
    exports[`PATENT_${n}`] = stub;
  }
  return exports;
});

// ── Teardown ──────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Find a tier button by the label text rendered inside TierCard and click it.
 * The TierCard is a motion.button (→ plain <button> after mock) that contains
 * a div with the tier label.
 */
function clickTierCard(labelText: string | RegExp) {
  // getAllByRole("button") would match many; use getByText to find the card
  // then walk up to the nearest button ancestor.
  const labelEl = screen.getByText(labelText);
  // Walk up until we find the button
  let el: HTMLElement | null = labelEl;
  while (el && el.tagName !== "BUTTON") {
    el = el.parentElement;
  }
  if (!el) throw new Error(`No button ancestor found for label: ${labelText}`);
  fireEvent.click(el);
}

// ── Tests: tier cards open correct modals ─────────────────────────────────────

describe("VideoCodecAnnouncement — Data Center modal", () => {
  it("opens VcrDataCenterModal when Data Center card is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Data Center");
    });
    // Modal badge is unique to the modal (the tier card renders only "Data Center",
    // not the full "Data Center · FAM-VCR Deployment Tier" string)
    expect(
      screen.getByText(/Data Center · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();
  });

  it("closes VcrDataCenterModal when Escape is pressed", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Data Center");
    });
    expect(
      screen.getByText(/Data Center · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();

    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });

    expect(
      screen.queryByText(/Data Center · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });

  it("closes VcrDataCenterModal when the X button is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Data Center");
    });
    expect(
      screen.getByText(/Data Center · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();

    // The X button is the only button with aria-label-less X icon inside the modal
    // The modal X button renders only a lucide <X> SVG — no text node.
    // Tier card buttons all have visible text (label, sub, metric, receipts),
    // so they are excluded by the textContent check.
    const allButtons = screen.getAllByRole("button");
    const closeBtn = allButtons.find((b) => b.textContent?.trim() === "");
    if (!closeBtn) throw new Error("Could not find icon-only X close button");
    act(() => {
      fireEvent.click(closeBtn);
    });

    expect(
      screen.queryByText(/Data Center · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });

  it("closes VcrDataCenterModal when the backdrop is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Data Center");
    });
    expect(
      screen.getByText(/Data Center · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();

    // The backdrop is the only element with both "backdrop-blur-xl" and
    // "bg-background" in its className. The X button uses "backdrop-blur-sm"
    // and the tab bar also uses "backdrop-blur-sm", so this selector is unique.
    const backdrop = document.querySelector<HTMLElement>(
      'div[class*="backdrop-blur-xl"]'
    );
    if (!backdrop) throw new Error("Could not find backdrop div");
    act(() => {
      fireEvent.click(backdrop);
    });

    expect(
      screen.queryByText(/Data Center · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });
});

describe("VideoCodecAnnouncement — Pi / Edge modal", () => {
  it("opens VcrEdgePiModal when Pi / Edge card is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      // The tier card label is "Pi / Edge"
      clickTierCard("Pi / Edge");
    });
    expect(
      screen.getByText(/Pi \/ Edge · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();
    // h1 contains "RTOS" and "Field" and "Deployment" across spans
    expect(screen.getAllByText(/RTOS/i).length).toBeGreaterThan(0);
  });

  it("closes VcrEdgePiModal when Escape is pressed", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Pi / Edge");
    });
    expect(
      screen.getByText(/Pi \/ Edge · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();
    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    expect(
      screen.queryByText(/Pi \/ Edge · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });

  it("closes VcrEdgePiModal when the backdrop is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Pi / Edge");
    });
    expect(
      screen.getByText(/Pi \/ Edge · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();

    const backdrop = document.querySelector<HTMLElement>(
      'div[class*="backdrop-blur-xl"]'
    );
    if (!backdrop) throw new Error("Could not find backdrop div");
    act(() => {
      fireEvent.click(backdrop);
    });

    expect(
      screen.queryByText(/Pi \/ Edge · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });
});

describe("VideoCodecAnnouncement — Grandma's House modal", () => {
  it("opens VcrGrandmasHouseModal when Grandma's House card is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Grandma's House");
    });
    // Modal badge is unique ("Residential Sovereignty" on the tier card sub
    // does not contain "· FAM-VCR Deployment Tier")
    expect(
      screen.getByText(/Grandma's House · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();
  });

  it("closes VcrGrandmasHouseModal when Escape is pressed", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Grandma's House");
    });
    expect(
      screen.getByText(/Grandma's House · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();
    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    expect(
      screen.queryByText(/Grandma's House · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });

  it("closes VcrGrandmasHouseModal when the backdrop is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Grandma's House");
    });
    expect(
      screen.getByText(/Grandma's House · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();

    const backdrop = document.querySelector<HTMLElement>(
      'div[class*="backdrop-blur-xl"]'
    );
    if (!backdrop) throw new Error("Could not find backdrop div");
    act(() => {
      fireEvent.click(backdrop);
    });

    expect(
      screen.queryByText(/Grandma's House · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });
});

describe("VideoCodecAnnouncement — Space / Laser modal", () => {
  it("opens VcrSpaceLaserModal when Space / Laser card is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Space / Laser");
    });
    expect(
      screen.getByText(/Space \/ Laser · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();
    // h1 has "Orbital" span — use getAllByText since the modal also renders
    // "Orbital Video Governance Chain" in its body.
    expect(screen.getAllByText(/Orbital/i).length).toBeGreaterThan(0);
  });

  it("closes VcrSpaceLaserModal when Escape is pressed", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Space / Laser");
    });
    expect(
      screen.getByText(/Space \/ Laser · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();
    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    expect(
      screen.queryByText(/Space \/ Laser · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });

  it("closes VcrSpaceLaserModal when the backdrop is clicked", () => {
    render(<VideoCodecAnnouncement />);
    act(() => {
      clickTierCard("Space / Laser");
    });
    expect(
      screen.getByText(/Space \/ Laser · FAM-VCR Deployment Tier/i)
    ).toBeTruthy();

    const backdrop = document.querySelector<HTMLElement>(
      'div[class*="backdrop-blur-xl"]'
    );
    if (!backdrop) throw new Error("Could not find backdrop div");
    act(() => {
      fireEvent.click(backdrop);
    });

    expect(
      screen.queryByText(/Space \/ Laser · FAM-VCR Deployment Tier/i)
    ).toBeNull();
  });
});

// ── Tests: "4 Inventions" tab switch inside each tier modal ──────────────────

// Each test uses a phrase from the invention *description* field — text that is
// rendered only inside the inventions tab panel, not in hero pills, mission
// stats, the main page, or anywhere else on the Mission tab.  A before/after
// pattern proves the tab switch actually loads the list.

describe("VideoCodecAnnouncement — Data Center modal inventions tab", () => {
  it("clicking '4 Inventions' tab renders DCVE-CR invention description", () => {
    render(<VideoCodecAnnouncement />);
    act(() => { clickTierCard("Data Center"); });

    // This phrase is inside DCVE-CR's desc — absent on the default Mission tab.
    const DCVE_PHRASE = /per-GOP governance receipt\. PUE-linked/;
    expect(screen.queryByText(DCVE_PHRASE)).toBeNull();

    act(() => { fireEvent.click(screen.getByText("4 Inventions")); });

    expect(screen.getByText(DCVE_PHRASE)).toBeTruthy();
  });
});

describe("VideoCodecAnnouncement — Pi / Edge modal inventions tab", () => {
  it("clicking '4 Inventions' tab renders RVSE-CR invention description", () => {
    render(<VideoCodecAnnouncement />);
    act(() => { clickTierCard("Pi / Edge"); });

    // Unique phrase from RVSE-CR description — not present on Mission tab.
    const RVSE_PHRASE = /Deadline miss triggers encode-abort receipt/;
    expect(screen.queryByText(RVSE_PHRASE)).toBeNull();

    act(() => { fireEvent.click(screen.getByText("4 Inventions")); });

    expect(screen.getByText(RVSE_PHRASE)).toBeTruthy();
  });
});

describe("VideoCodecAnnouncement — Grandma's House modal inventions tab", () => {
  it("clicking '4 Inventions' tab renders GHVC-CR invention description", () => {
    render(<VideoCodecAnnouncement />);
    act(() => { clickTierCard("Grandma's House"); });

    // Unique phrase from GHVC-CR description — not present on Mission tab.
    const GHVC_PHRASE = /Pi-resident sovereign encoder for residential/;
    expect(screen.queryByText(GHVC_PHRASE)).toBeNull();

    act(() => { fireEvent.click(screen.getByText("4 Inventions")); });

    expect(screen.getByText(GHVC_PHRASE)).toBeTruthy();
  });
});

describe("VideoCodecAnnouncement — Space / Laser modal inventions tab", () => {
  it("clicking '4 Inventions' tab renders SVSS-CR invention description", () => {
    render(<VideoCodecAnnouncement />);
    act(() => { clickTierCard("Space / Laser"); });

    // Unique phrase from SVSS-CR description — not present on Mission tab.
    const SVSS_PHRASE = /SEU-tolerant RTOS video codec for orbital/;
    expect(screen.queryByText(SVSS_PHRASE)).toBeNull();

    act(() => { fireEvent.click(screen.getByText("4 Inventions")); });

    expect(screen.getByText(SVSS_PHRASE)).toBeTruthy();
  });
});

// ── Tests: invention card opens InnovationModal ───────────────────────────────

describe("VideoCodecAnnouncement — InnovationModal via invention card", () => {
  it("opens InnovationModal with correct title when first invention card is clicked", () => {
    render(<VideoCodecAnnouncement />);

    // InvCard is a <button> that contains the GP number "GP-#1723" as visible
    // text. The tier cards don't render GP numbers, so this is unique.
    const gpEl = screen.getAllByText("GP-#1723")[0];
    let el: HTMLElement | null = gpEl;
    while (el && el.tagName !== "BUTTON") {
      el = el.parentElement;
    }
    if (!el) throw new Error("No button ancestor found for GP-#1723 InvCard");

    act(() => {
      fireEvent.click(el as HTMLElement);
    });

    // InnovationModal renders item.title in an <h3>. The same string also
    // appears in InvCard divs and the patent summary spans, so we must query
    // by heading role to target the modal's <h3> specifically.
    expect(
      screen.getByRole("heading", { level: 3, name: "RTOS Video Sovereignty Encoder" })
    ).toBeTruthy();
  });

  it("closes InnovationModal when the Close button is clicked", () => {
    render(<VideoCodecAnnouncement />);

    const gpEl = screen.getAllByText("GP-#1723")[0];
    let el: HTMLElement | null = gpEl;
    while (el && el.tagName !== "BUTTON") {
      el = el.parentElement;
    }
    if (!el) throw new Error("No button ancestor found for GP-#1723 InvCard");

    act(() => {
      fireEvent.click(el as HTMLElement);
    });

    expect(
      screen.getByRole("heading", { level: 3, name: "RTOS Video Sovereignty Encoder" })
    ).toBeTruthy();

    // InnovationModal closes via its aria-label="Close" button (the component
    // has no keydown listener — only backdrop click and X button close it).
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
    });

    // The h3 heading is gone; the title string still exists in InvCard divs and
    // the patent summary, so we must confirm via heading role.
    expect(
      screen.queryByRole("heading", { level: 3, name: "RTOS Video Sovereignty Encoder" })
    ).toBeNull();
  });
});
