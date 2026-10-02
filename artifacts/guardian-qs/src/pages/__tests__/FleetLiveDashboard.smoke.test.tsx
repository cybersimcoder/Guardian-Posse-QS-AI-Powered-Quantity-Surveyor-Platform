import React from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

// ── Module mocks ──────────────────────────────────────────────────────────────

vi.mock("@/lib/api", () => ({
  getApiBase:  () => "http://localhost:8080",
  apiHeaders:  () => ({ "Content-Type": "application/json" }),
  getStoredToken: () => null,
}));

// ── Global stubs ──────────────────────────────────────────────────────────────

beforeAll(() => {
  // EventSource: never fires; open/close are no-ops — keeps useEffect safe
  if (typeof window !== "undefined" && !window.EventSource) {
    (window as any).EventSource = class {
      onopen:    null = null;
      onmessage: null = null;
      onerror:   null = null;
      addEventListener()    {}
      removeEventListener() {}
      close()               {}
    };
  }

  // IntersectionObserver stub for any scroll-reveal children
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    (window as any).IntersectionObserver = class {
      observe()    {}
      unobserve()  {}
      disconnect() {}
    };
  }

  // scrollIntoView guard
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }

  // fetch stub — returns nothing; useEffect calls won't crash render
  if (typeof globalThis.fetch === "undefined") {
    (globalThis as any).fetch = () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) });
  }
});

afterEach(cleanup);

// ── Lazy loader ───────────────────────────────────────────────────────────────

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) {
    const m = await import("../FleetLiveDashboard");
    Cmp = m.default;
  }
  return Cmp;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("FleetLiveDashboard — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });

  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });

  it("shows the 'Fleet Live' heading", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByText("Fleet Live")).toBeTruthy();
  });

  it("shows unknown telemetry rather than inventing an empty healthy fleet", async () => {
    const C = await load();
    render(<C />);
    // EventSource mock never fires — nodes array stays empty; empty state should appear
    const emptyMsg = screen.queryByText(/Fleet telemetry unavailable/i);
    expect(emptyMsg).toBeTruthy();
  });

  it("shows filter tabs for All, Online, Stale, Dead", async () => {
    const C = await load();
    render(<C />);
    // "Online", "Stale", "Dead" appear in both stats strip and filter tabs — use getAllByText
    expect(screen.getAllByText(/All/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Online/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Stale/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Dead/i).length).toBeGreaterThan(0);
  });

  it("shows the FAM-HCC invention register", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByText("HCCA")).toBeTruthy();
    expect(screen.getByText("HCCJ")).toBeTruthy();
  });

  it("shows the live/reconnecting status indicator", async () => {
    const C = await load();
    render(<C />);
    // Either LIVE or RECONNECTING depending on mock EventSource behaviour
    const status = screen.queryByText("LIVE") ?? screen.queryByText("RECONNECTING");
    expect(status).toBeTruthy();
  });
});
