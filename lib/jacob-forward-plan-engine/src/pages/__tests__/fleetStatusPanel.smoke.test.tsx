/**
 * Smoke tests — FleetStatusPanel (upgrades.tsx)
 *
 * Guards the four render branches the operator depends on:
 *
 *   1. API unreachable  → "No nodes registered — API server unreachable." error row
 *   2. No nodes in fleet → "No nodes registered yet" empty-state row
 *   3. Loading skeleton → animated pulse elements present; error + node rows absent
 *   4. Live node        → node name, tier badge, and "Online" label visible
 *
 * useGetPiNodeFleet is stubbed at the module level so no real HTTP calls are
 * made and no QueryClient wrapper is required.
 */

import React from "react";
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// ── jsdom stubs ────────────────────────────────────────────────────────────────

beforeAll(() => {
  // matchMedia is absent in jsdom; some Radix / Tailwind internals query it.
  if (!window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  }

  // ResizeObserver is not implemented in jsdom.
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Module mock — control useGetPiNodeFleet return value per test ─────────────

const mockUseGetPiNodeFleet = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetPiNodeFleet: () => mockUseGetPiNodeFleet(),
}));

// ── Import component AFTER mocks are set up ───────────────────────────────────

import { FleetStatusPanel } from "../upgrades";

// ── Helpers ───────────────────────────────────────────────────────────────────

function baseHookResult(overrides: Record<string, unknown> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("FleetStatusPanel", () => {
  it("shows the API-unreachable error message when the hook reports an error", () => {
    mockUseGetPiNodeFleet.mockReturnValue(
      baseHookResult({ isError: true }),
    );

    render(<FleetStatusPanel />);

    expect(
      screen.getByText(/API server unreachable/i),
    ).toBeDefined();
  });

  it("shows 'No nodes registered yet' when the fleet is empty", () => {
    mockUseGetPiNodeFleet.mockReturnValue(
      baseHookResult({
        data: { nodes: [] },
      }),
    );

    render(<FleetStatusPanel />);

    expect(
      screen.getByText(/No nodes registered yet/i),
    ).toBeDefined();
  });

  it("shows animated pulse skeleton elements while the first API poll is in flight", () => {
    mockUseGetPiNodeFleet.mockReturnValue(
      baseHookResult({ isLoading: true }),
    );

    const { container } = render(<FleetStatusPanel />);

    // Three skeleton rows × three pulse elements each = 9 total; assert ≥ 3.
    const pulseEls = container.querySelectorAll(".animate-pulse");
    expect(pulseEls.length).toBeGreaterThanOrEqual(3);

    // Error message must not appear during loading.
    expect(
      screen.queryByText(/API server unreachable/i),
    ).toBeNull();

    // "No nodes" empty-state must not appear during loading.
    expect(
      screen.queryByText(/No nodes registered yet/i),
    ).toBeNull();
  });

  it("renders node name, tier badge, and Online label for a live node", () => {
    mockUseGetPiNodeFleet.mockReturnValue(
      baseHookResult({
        data: {
          nodes: [
            {
              id: "node-001",
              name: "HARVEST-Pi Test Node",
              tier: "turbo",
              firmwareVersion: "1.2.3",
              lastHeartbeatTs: new Date().toISOString(),
              online: true,
            },
          ],
        },
      }),
    );

    render(<FleetStatusPanel />);

    // Node name visible
    expect(screen.getByText("HARVEST-Pi Test Node")).toBeDefined();
    // Tier badge (rendered as uppercase via CSS but text content is the tier label)
    expect(screen.getByText("turbo")).toBeDefined();
    // Online status label
    expect(screen.getByText("Online")).toBeDefined();
  });
});
