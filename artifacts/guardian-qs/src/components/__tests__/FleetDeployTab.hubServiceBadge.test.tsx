/**
 * Smoke tests — Fleet Deploy tab hub-service badge (Task 1114)
 *
 * Verifies that:
 *  1. When /api/hub/service-info returns a darwin/launchd response the badge
 *     (data-testid="hub-service-badge") is visible with the text "macOS / launchd"
 *     and carries the sky-blue colour class.
 *  2. When the endpoint returns a linux/systemd response the badge is visible
 *     with the text "Linux / systemd" and carries the emerald colour class.
 *  3. When the fetch throws a network error no badge is rendered (graceful no-op).
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import FleetDeployTab from "../FleetDeployTab";

// ---------------------------------------------------------------------------
// Fixtures — hub/service-info response shapes
// ---------------------------------------------------------------------------

const DARWIN_SERVICE_INFO = {
  os: "darwin",
  serviceManager: "launchd",
  label: "com.guardianposse.hub",
  plistPath: "/Users/kojie/Library/LaunchAgents/com.guardianposse.hub.plist",
  badge: "macOS / launchd",
  keepAlive: true,
  runAtLoad: true,
};

const LINUX_SERVICE_INFO = {
  os: "linux",
  serviceManager: "systemd",
  label: "guardian-posse-hub",
  unitPath: "/etc/systemd/system/guardian-posse-hub.service",
  badge: "Linux / systemd",
  keepAlive: true,
  runAtLoad: true,
};

// ---------------------------------------------------------------------------
// Shared props
// ---------------------------------------------------------------------------

const BASE_PROPS = {
  userEmail: "kojie@kojie.works",
  API: "http://localhost:8080",
};

// ---------------------------------------------------------------------------
// fetch stub helper
// ---------------------------------------------------------------------------

/** Build a fetch stub that returns the given hub/service-info payload. */
function mockFetch(serviceInfoPayload: object | null, networkError = false) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url.includes("/api/hub/service-info")) {
        if (networkError) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(serviceInfoPayload),
        });
      }
      if (url.includes("/api/pi-mesh/topology")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ peers: [] }),
        });
      }
      if (url.includes("/api/kojie/fleet-status")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ nodes: [] }),
        });
      }
      if (url.includes("/api/kojie/fleet-inline")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ nodes: [] }),
        });
      }
      // deploy-assignments and any other route
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ assignments: [] }),
      });
    }),
  );
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("FleetDeployTab — hub-service badge", () => {
  it("shows 'macOS / launchd' badge with sky-blue styling when hub runs on darwin", async () => {
    mockFetch(DARWIN_SERVICE_INFO);

    render(<FleetDeployTab {...BASE_PROPS} />);

    const badge = await waitFor(() => screen.getByTestId("hub-service-badge"));
    expect(badge).toBeTruthy();
    expect(badge.textContent).toContain("macOS / launchd");
    // The darwin branch applies a sky-blue border/bg class
    expect(badge.className).toContain("sky-300");
  });

  it("shows 'Linux / systemd' badge with emerald styling when hub runs on linux", async () => {
    mockFetch(LINUX_SERVICE_INFO);

    render(<FleetDeployTab {...BASE_PROPS} />);

    const badge = await waitFor(() => screen.getByTestId("hub-service-badge"));
    expect(badge).toBeTruthy();
    expect(badge.textContent).toContain("Linux / systemd");
    // The linux branch applies an emerald border/bg class
    expect(badge.className).toContain("emerald-300");
  });

  it("renders no badge when /api/hub/service-info throws a network error", async () => {
    mockFetch(null, /* networkError */ true);

    render(<FleetDeployTab {...BASE_PROPS} />);

    // Give the component time to settle after the failed fetch
    await waitFor(() => {
      // The empty-node placeholder should be visible, meaning the load completed
      expect(screen.queryByTestId("hub-service-badge")).toBeNull();
    });
  });
});
