/**
 * Smoke tests — PiNodeStatusCard (hub.tsx)
 *
 * Guards the crash that occurred when the Pi is offline and the API returns a
 * partial object: accessing `data.hardware.tier` (and similar nested fields)
 * without optional chaining threw a TypeError that blanked the entire homepage.
 *
 * Three cases are exercised:
 *
 *   1. Loading  — fetch hangs (never resolves); the component must mount and
 *                 render the "Polling Pi node…" spinner without throwing.
 *
 *   2. Full     — fetch resolves with a fully-shaped PiNodeStatusData payload;
 *                 hardware, codebook, patch, and network sections all render.
 *
 *   3. Partial  — fetch resolves with an empty object `{}` (simulates the Pi
 *                 offline / 401 response that triggered the original crash);
 *                 the component must not throw even with every nested field
 *                 missing.
 */

import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";
import { PiNodeStatusCard } from "../hub";

// ── framer-motion stub ───────────────────────────────────────────────────────
// Avoids animation-engine overhead in jsdom.
vi.mock("framer-motion", () => {
  const React = require("react");
  const motion: Record<string, React.ComponentType<React.HTMLAttributes<HTMLElement> & { className?: string; style?: React.CSSProperties; children?: React.ReactNode }>> = new Proxy(
    {},
    {
      get: (_t, tag: string) =>
        ({ children, ...rest }: React.HTMLAttributes<HTMLElement> & { children?: React.ReactNode }) =>
          React.createElement(tag, rest, children),
    },
  );
  return {
    motion,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
    useMotionValue: () => ({ get: () => 0, set: vi.fn() }),
  };
});

// ── @workspace/* stubs ───────────────────────────────────────────────────────
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => false }));

// ── Auth context stub ────────────────────────────────────────────────────────
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ user: null, isSignedIn: false }),
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

/** A fully-shaped Pi node status response. */
const FULL_RESPONSE = {
  ok: true,
  generatedAt: "2026-08-03T12:00:00Z",
  hardware: {
    tier: "standard",
    totalRamMb: 4096,
    boardModel: "Raspberry Pi 4 Model B Rev 1.4",
    cryptoOffload: true,
    profiledAt: "2026-08-03T11:50:00Z",
  },
  codebook: {
    tier: "standard",
    hash: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
    adaptedAt: "2026-08-03T10:00:00Z",
  },
  patch: {
    currentVersion: "1.4.2",
    lastPatchTs: "2026-08-01T08:00:00Z",
    lastPatchStatus: "success",
    recencyStatus: "green" as const,
  },
  network: { deviceCount: 3 },
  dataQuality: { cbadReceipt: true, patchReceipt: true, sdepReceipt: true },
};

/** Stub fetch to return a resolved JSON response. */
function mockFetchResolves(body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(body),
    }),
  );
}

/** Stub fetch to never resolve (simulates in-flight / loading). */
function mockFetchPending() {
  vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
}

/** Stub fetch to reject (simulates network error / offline). */
function mockFetchRejects() {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network Error")));
}

// ════════════════════════════════════════════════════════════════════════════
// Case 1 — Loading (fetch hangs)
// ════════════════════════════════════════════════════════════════════════════

describe("PiNodeStatusCard — loading state", () => {
  beforeEach(() => { mockFetchPending(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("renders without throwing while fetch is pending", () => {
    expect(() => render(<PiNodeStatusCard />)).not.toThrow();
  });

  it("shows the 'Polling Pi node…' spinner", () => {
    render(<PiNodeStatusCard />);
    expect(screen.getByText(/Polling Pi node/i)).toBeTruthy();
  });

  it("does NOT show offline banner while loading", () => {
    render(<PiNodeStatusCard />);
    expect(screen.queryByText(/Pi node offline/i)).toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Case 2 — Fully-shaped response
// ════════════════════════════════════════════════════════════════════════════

describe("PiNodeStatusCard — fully-shaped response", () => {
  beforeEach(() => { mockFetchResolves(FULL_RESPONSE); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("renders without throwing with a full response", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    // No assertion needed beyond not throwing; the act() flushes state updates.
  });

  it("shows the hardware tier label", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText("STANDARD")).toBeTruthy();
  });

  it("shows the RAM size", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText(/4096 MB RAM/i)).toBeTruthy();
  });

  it("shows the board model", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText(/Raspberry Pi 4 Model B/i)).toBeTruthy();
  });

  it("shows the truncated codebook hash", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    // Hash is abbreviated: first 8 chars + "…" + last 4 chars.
    expect(screen.getByText(/abcdef12.*7890/i)).toBeTruthy();
  });

  it("shows the patch version", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText(/v1\.4\.2/i)).toBeTruthy();
  });

  it("shows the network device count", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("does NOT show the offline banner", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.queryByText(/Pi node offline/i)).toBeNull();
  });

  it("does NOT show the loading spinner", async () => {
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.queryByText(/Polling Pi node/i)).toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Case 3 — Partial / empty object (Pi offline / 401 — the original crash path)
// ════════════════════════════════════════════════════════════════════════════

describe("PiNodeStatusCard — partial / empty response object", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("does not throw when fetch resolves with an empty object {}", async () => {
    mockFetchResolves({});
    await act(async () => {
      expect(() => render(<PiNodeStatusCard />)).not.toThrow();
    });
  });

  it("does not throw when hardware is null", async () => {
    mockFetchResolves({ ok: false, hardware: null });
    await act(async () => {
      expect(() => render(<PiNodeStatusCard />)).not.toThrow();
    });
  });

  it("does not throw when hardware.tier is null", async () => {
    mockFetchResolves({
      ok: true,
      hardware: { tier: null, totalRamMb: null, boardModel: null, cryptoOffload: null, profiledAt: null },
      codebook: { tier: null, hash: null, adaptedAt: null },
      patch: { currentVersion: null, lastPatchTs: null, lastPatchStatus: null, recencyStatus: "unknown" },
      network: { deviceCount: 0 },
      dataQuality: {},
    });
    await act(async () => {
      expect(() => render(<PiNodeStatusCard />)).not.toThrow();
    });
  });

  it("does not throw when codebook is missing", async () => {
    mockFetchResolves({ ok: true, hardware: { tier: "lite" } });
    await act(async () => {
      expect(() => render(<PiNodeStatusCard />)).not.toThrow();
    });
  });

  it("does not throw when patch is missing", async () => {
    mockFetchResolves({ ok: true, hardware: { tier: "turbo" }, codebook: {} });
    await act(async () => {
      expect(() => render(<PiNodeStatusCard />)).not.toThrow();
    });
  });

  it("does not throw when network is missing", async () => {
    mockFetchResolves({
      ok: true,
      hardware: { tier: "standard" },
      codebook: { hash: null },
      patch: { recencyStatus: "amber" },
    });
    await act(async () => {
      expect(() => render(<PiNodeStatusCard />)).not.toThrow();
    });
  });

  it("does not throw when fetch rejects (Pi unreachable)", async () => {
    mockFetchRejects();
    await act(async () => {
      expect(() => render(<PiNodeStatusCard />)).not.toThrow();
    });
  });

  it("shows the offline banner when fetch rejects", async () => {
    mockFetchRejects();
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText(/Pi node offline/i)).toBeTruthy();
  });

  it("shows 'No CBAD-CR' when codebook hash is null in a partial response", async () => {
    mockFetchResolves({
      ok: true,
      generatedAt: "2026-08-03T12:00:00Z",
      hardware: { tier: "lite", totalRamMb: 1024, boardModel: null, cryptoOffload: false, profiledAt: null },
      codebook: { tier: null, hash: null, adaptedAt: null },
      patch: { currentVersion: null, lastPatchTs: null, lastPatchStatus: null, recencyStatus: "unknown" },
      network: { deviceCount: 0 },
      dataQuality: {},
    });
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText(/No CBAD-CR/i)).toBeTruthy();
  });

  it("shows 'No patch state' when patch version is null in a partial response", async () => {
    mockFetchResolves({
      ok: true,
      generatedAt: "2026-08-03T12:00:00Z",
      hardware: { tier: "lite", totalRamMb: 1024, boardModel: null, cryptoOffload: false, profiledAt: null },
      codebook: { tier: null, hash: null, adaptedAt: null },
      patch: { currentVersion: null, lastPatchTs: null, lastPatchStatus: null, recencyStatus: "unknown" },
      network: { deviceCount: 0 },
      dataQuality: {},
    });
    await act(async () => { render(<PiNodeStatusCard />); });
    expect(screen.getByText(/No patch state/i)).toBeTruthy();
  });
});
