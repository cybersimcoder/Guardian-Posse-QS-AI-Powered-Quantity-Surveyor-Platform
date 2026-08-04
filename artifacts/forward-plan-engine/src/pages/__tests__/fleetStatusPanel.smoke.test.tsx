/**
 * Smoke tests — FleetStatusPanel (upgrades.tsx)
 *
 * Guards the three render branches the operator depends on:
 *
 *   1. API unreachable  → "Unable to reach status endpoint" error row
 *   2. No node profiled → "No nodes registered yet" empty-state row
 *   3. Live node        → board name, tier badge, and "Online" label visible
 *
 * useGetPiNodeStatus is stubbed at the module level so no real HTTP calls are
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

// ── Module mock — control useGetPiNodeStatus return value per test ─────────────

const mockUseGetPiNodeStatus = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetPiNodeStatus: () => mockUseGetPiNodeStatus(),
}));

// ── Import component AFTER mocks are set up ───────────────────────────────────

import { FleetStatusPanel } from "../upgrades";

// ── Helpers ───────────────────────────────────────────────────────────────────

function baseHookResult(overrides: Record<string, unknown> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    dataUpdatedAt: 0,
    isFetching: false,
    refetch: vi.fn(),
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("FleetStatusPanel", () => {
  it("shows the API-unreachable error message when the hook reports an error", () => {
    mockUseGetPiNodeStatus.mockReturnValue(
      baseHookResult({ isError: true }),
    );

    render(<FleetStatusPanel />);

    expect(
      screen.getByText(/Unable to reach status endpoint/i),
    ).toBeDefined();
  });

  it("shows 'No nodes registered yet' when hwProfile is false", () => {
    mockUseGetPiNodeStatus.mockReturnValue(
      baseHookResult({
        data: {
          ok: false,
          generatedAt: new Date().toISOString(),
          hardware: {
            tier: null,
            totalRamMb: null,
            boardModel: null,
            cryptoOffload: null,
            profiledAt: null,
          },
          codebook: { tier: null, hash: null, adaptedAt: null },
          patch: {
            currentVersion: null,
            lastPatchTs: null,
            lastPatchStatus: null,
            recencyStatus: "unknown",
          },
          network: { deviceCount: 0 },
          dataQuality: {
            hwProfile: false,
            codebookProfile: false,
            patchState: false,
            sdepReceipt: false,
          },
        },
      }),
    );

    render(<FleetStatusPanel />);

    expect(
      screen.getByText(/No nodes registered yet/i),
    ).toBeDefined();
  });

  it("renders board name, tier badge, and Online label for a live node", () => {
    mockUseGetPiNodeStatus.mockReturnValue(
      baseHookResult({
        dataUpdatedAt: Date.now(),
        data: {
          ok: true,
          generatedAt: new Date().toISOString(),
          hardware: {
            tier: "turbo",
            totalRamMb: 8192,
            boardModel: "HARVEST-Pi Test Node",
            cryptoOffload: true,
            profiledAt: new Date().toISOString(),
          },
          codebook: {
            tier: "turbo",
            hash: "abc123",
            adaptedAt: new Date().toISOString(),
          },
          patch: {
            currentVersion: "1.2.3",
            lastPatchTs: new Date().toISOString(),
            lastPatchStatus: "ok",
            recencyStatus: "green",
          },
          network: { deviceCount: 3 },
          dataQuality: {
            hwProfile: true,
            codebookProfile: true,
            patchState: true,
            sdepReceipt: true,
          },
        },
      }),
    );

    render(<FleetStatusPanel />);

    // Board name visible
    expect(screen.getByText("HARVEST-Pi Test Node")).toBeDefined();
    // Tier badge (rendered as uppercase via CSS but text content is lowercase)
    expect(screen.getByText("turbo")).toBeDefined();
    // Online status label
    expect(screen.getByText("Online")).toBeDefined();
  });
});
