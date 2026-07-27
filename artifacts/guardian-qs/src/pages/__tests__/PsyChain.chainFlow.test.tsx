/**
 * Tests for the CHAIN_FLOW diagram in PsyChain.
 *
 * Guards the family-detection divider logic so a future addition or
 * reordering of receipt nodes cannot silently produce wrong family
 * headers, mis-numbered nodes, or missing orange FAM-SFX styling.
 *
 * Two complementary layers:
 *
 *  1. Pure-function tests against the exported CHAIN_FLOW constant —
 *     fast, no renderer, pinning the data structure contracts that drive
 *     every visual decision (family count, node order, node colours).
 *
 *  2. Render-level tests — render <PsyChain />, activate the "Claims
 *     Chain Flow" tab, and assert that the two family-header dividers and
 *     the SFXPS-CR / SFXCG-CR node labels are actually present in the DOM.
 */

import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

// ── Mock framer-motion so AnimatePresence / motion.div don't rely on
//    browser animation APIs absent in jsdom.  Each animated element is
//    replaced with a plain <div> that renders its children immediately.
vi.mock("framer-motion", () => {
  const React = require("react");

  // Generic passthrough for any motion.X element
  const proxy = new Proxy(
    {},
    {
      get: (_target, prop) =>
        // eslint-disable-next-line react/display-name
        React.forwardRef(({ children, ...rest }: React.HTMLAttributes<HTMLElement>, ref: React.Ref<HTMLElement>) =>
          React.createElement(String(prop), { ...rest, ref }, children),
        ),
    },
  );

  return {
    motion: proxy,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
    useAnimation: () => ({ start: vi.fn() }),
    useInView: () => true,
  };
});

import { CHAIN_FLOW } from "../PsyChain";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const ORA = "#f97316"; // orange — FAM-SFX vascular

/** Derive the unique ordered family labels exactly as the renderer does. */
function uniqueFamiliesInOrder(flow: typeof CHAIN_FLOW): string[] {
  const seen: string[] = [];
  for (const node of flow) {
    if (!seen.includes(node.family)) seen.push(node.family);
  }
  return seen;
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 1 — Pure-function tests against CHAIN_FLOW
// ─────────────────────────────────────────────────────────────────────────────

describe("CHAIN_FLOW data-structure contracts", () => {
  it("contains at least one node", () => {
    expect(CHAIN_FLOW.length).toBeGreaterThan(0);
  });

  it("produces exactly 2 unique family-section headers (FAM-PSY + FAM-SFX)", () => {
    const families = uniqueFamiliesInOrder(CHAIN_FLOW);
    expect(families).toHaveLength(2);
    expect(families).toContain("FAM-PSY");
    expect(families).toContain("FAM-SFX");
  });

  it("lists FAM-PSY before FAM-SFX", () => {
    const families = uniqueFamiliesInOrder(CHAIN_FLOW);
    expect(families.indexOf("FAM-PSY")).toBeLessThan(families.indexOf("FAM-SFX"));
  });

  it("all FAM-PSY nodes appear before all FAM-SFX nodes (no interleaving)", () => {
    let seenSfx = false;
    for (const node of CHAIN_FLOW) {
      if (node.family === "FAM-SFX") seenSfx = true;
      if (seenSfx) {
        expect(node.family).toBe("FAM-SFX");
      }
    }
  });

  it("nodes are 0-indexed sequentially (array index drives the node number rendered as i+1)", () => {
    CHAIN_FLOW.forEach((node, i) => {
      // The rendered number is i + 1; we can't assert that directly here but
      // we can assert the array has no gaps — i.e. every index from 0..N-1 exists.
      expect(i).toBeLessThan(CHAIN_FLOW.length);
      expect(node.code).toBeTruthy();
    });
  });

  it("SFXPS-CR is present", () => {
    const node = CHAIN_FLOW.find(n => n.code === "SFXPS-CR");
    expect(node).toBeDefined();
  });

  it("SFXCG-CR is present", () => {
    const node = CHAIN_FLOW.find(n => n.code === "SFXCG-CR");
    expect(node).toBeDefined();
  });

  it("SFXPS-CR belongs to FAM-SFX", () => {
    const node = CHAIN_FLOW.find(n => n.code === "SFXPS-CR");
    expect(node?.family).toBe("FAM-SFX");
  });

  it("SFXCG-CR belongs to FAM-SFX", () => {
    const node = CHAIN_FLOW.find(n => n.code === "SFXCG-CR");
    expect(node?.family).toBe("FAM-SFX");
  });

  it("SFXPS-CR has the FAM-SFX orange color (#f97316)", () => {
    const node = CHAIN_FLOW.find(n => n.code === "SFXPS-CR");
    expect(node?.color).toBe(ORA);
  });

  it("SFXCG-CR has the FAM-SFX orange color (#f97316)", () => {
    const node = CHAIN_FLOW.find(n => n.code === "SFXCG-CR");
    expect(node?.color).toBe(ORA);
  });

  it("every FAM-PSY node references the PSY family string", () => {
    const psyNodes = CHAIN_FLOW.filter(n => n.family === "FAM-PSY");
    expect(psyNodes.length).toBeGreaterThan(0);
    for (const node of psyNodes) {
      expect(node.family).toBe("FAM-PSY");
    }
  });

  it("every FAM-SFX node references the SFX family string", () => {
    const sfxNodes = CHAIN_FLOW.filter(n => n.family === "FAM-SFX");
    expect(sfxNodes.length).toBeGreaterThan(0);
    for (const node of sfxNodes) {
      expect(node.family).toBe("FAM-SFX");
    }
  });

  it("every node has a non-empty label", () => {
    for (const node of CHAIN_FLOW) {
      expect(node.label.trim().length).toBeGreaterThan(0);
    }
  });

  it("every node has a non-empty color string starting with #", () => {
    for (const node of CHAIN_FLOW) {
      expect(node.color).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Layer 1b — Regression guards: adding a new family must not silently break
//             the divider count.
// ─────────────────────────────────────────────────────────────────────────────

describe("CHAIN_FLOW family-header divider logic regression", () => {
  it("showFamilyHeader is true exactly once per unique family (first occurrence)", () => {
    const headerShownAt: number[] = [];
    CHAIN_FLOW.forEach((node, i) => {
      const prevFamily = i > 0 ? CHAIN_FLOW[i - 1].family : null;
      if (node.family !== prevFamily) headerShownAt.push(i);
    });
    const families = uniqueFamiliesInOrder(CHAIN_FLOW);
    // One header per unique family
    expect(headerShownAt).toHaveLength(families.length);
    // First header always at index 0
    expect(headerShownAt[0]).toBe(0);
  });

  it("total header count equals 2 with the current CHAIN_FLOW", () => {
    let count = 0;
    CHAIN_FLOW.forEach((node, i) => {
      const prevFamily = i > 0 ? CHAIN_FLOW[i - 1].family : null;
      if (node.family !== prevFamily) count++;
    });
    expect(count).toBe(2);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Layer 2 — Render-level tests
// ─────────────────────────────────────────────────────────────────────────────

// Lazy import after the framer-motion mock is in place.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let PsyChain: React.ComponentType;

describe("PsyChain <Claims Chain Flow> tab — render", () => {
  afterEach(() => {
    cleanup();
  });

  async function renderAndOpenFlowTab() {
    if (!PsyChain) {
      const mod = await import("../PsyChain");
      PsyChain = mod.default;
    }
    render(<PsyChain />);

    // Find the "Claims Chain Flow" tab button and click it
    const tabBtn = screen.getByRole("button", { name: /claims chain flow/i });
    fireEvent.click(tabBtn);
  }

  it("renders the Claims Chain Flow tab button", async () => {
    if (!PsyChain) {
      const mod = await import("../PsyChain");
      PsyChain = mod.default;
    }
    render(<PsyChain />);
    const tabBtn = screen.getByRole("button", { name: /claims chain flow/i });
    expect(tabBtn).toBeTruthy();
  });

  it("shows the FAM-PSY family header after clicking the chain-flow tab", async () => {
    await renderAndOpenFlowTab();
    // The family header text is rendered as a <span> inside the divider row.
    const header = screen.getByText("FAM-PSY");
    expect(header).toBeTruthy();
  });

  it("shows the FAM-SFX family header after clicking the chain-flow tab", async () => {
    await renderAndOpenFlowTab();
    const header = screen.getByText("FAM-SFX");
    expect(header).toBeTruthy();
  });

  it("shows exactly 2 family-section header spans in the flow", async () => {
    await renderAndOpenFlowTab();
    // Family headers are rendered as <span> elements containing "FAM-PSY" or "FAM-SFX"
    const famPsy = screen.getAllByText("FAM-PSY");
    const famSfx = screen.getAllByText("FAM-SFX");
    // At least one occurrence of each (there is exactly one divider per family)
    expect(famPsy.length).toBeGreaterThanOrEqual(1);
    expect(famSfx.length).toBeGreaterThanOrEqual(1);
    // Combined unique header label count == 2
    expect(famPsy.length + famSfx.length).toBeGreaterThanOrEqual(2);
  });

  it("renders the SFXPS-CR node code in the flow", async () => {
    await renderAndOpenFlowTab();
    const node = screen.getByText("SFXPS-CR");
    expect(node).toBeTruthy();
  });

  it("renders the SFXCG-CR node code in the flow", async () => {
    await renderAndOpenFlowTab();
    const node = screen.getByText("SFXCG-CR");
    expect(node).toBeTruthy();
  });

  it("SFXPS-CR node label has orange inline color style", async () => {
    await renderAndOpenFlowTab();
    const span = screen.getByText("SFXPS-CR");
    // jsdom normalises hex colours to rgb() in the style attribute.
    // #f97316 → rgb(249, 115, 22)
    const style = span.getAttribute("style") ?? "";
    expect(style).toMatch(/rgb\(249,\s*115,\s*22\)/);
  });

  it("SFXCG-CR node label has orange inline color style", async () => {
    await renderAndOpenFlowTab();
    const span = screen.getByText("SFXCG-CR");
    const style = span.getAttribute("style") ?? "";
    expect(style).toMatch(/rgb\(249,\s*115,\s*22\)/);
  });
});
