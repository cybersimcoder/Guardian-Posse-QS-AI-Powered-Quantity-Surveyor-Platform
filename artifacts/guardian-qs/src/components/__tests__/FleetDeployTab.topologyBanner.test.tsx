/**
 * Smoke tests — Fleet Deploy tab topology offline banner
 *
 * When /api/pi-mesh/topology returns a non-ok response or throws a network
 * error, a yellow warning banner should appear above the node table:
 *   "Pi mesh topology is unavailable — showing WUP-registered nodes only"
 *
 * The banner must be absent when topology succeeds (even with empty peers).
 *
 * Four scenarios:
 *  1. Topology returns 500 → banner appears
 *  2. Topology fetch throws (network error) → banner appears
 *  3. Topology returns 200 with empty peers → banner absent
 *  4. Topology returns 200 with peers → banner absent
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, act } from "@testing-library/react";
import FleetDeployTab from "../FleetDeployTab";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makePeer(nodeId: string) {
  return {
    node_id: nodeId,
    label: nodeId,
    ip_address: "10.0.0.1",
    status: "active",
    last_seen: "2026-08-01T00:00:00Z",
  };
}

// ---------------------------------------------------------------------------
// Shared props
// ---------------------------------------------------------------------------

const BASE_PROPS = {
  userEmail: "kojie@kojie.works",
  API: "http://localhost:8080",
};

const BANNER_TEXT =
  "Pi mesh topology is unavailable — showing WUP-registered nodes only";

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
// Helpers
// ---------------------------------------------------------------------------

/** Build a default fetch stub for the non-topology routes. */
function stubSupportingRoutes(
  topologyHandler: (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }> | never,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url.includes("/api/pi-mesh/topology")) {
        return topologyHandler(url);
      }
      if (url.includes("/api/kojie/fleet-status")) {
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
// Tests
// ---------------------------------------------------------------------------

// Navigate to "Nodes" tab — the topology banner only renders in the nodes subtab.
// The component may render multiple elements matching /Nodes/i (e.g. badge text
// inside the tab button), so take the first match — the sub-tab bar button.
function switchToNodesTab() {
  const allNodesBtns = screen.getAllByRole("button", { name: /Nodes/i });
  fireEvent.click(allNodesBtns[0]);
}

describe("FleetDeployTab — topology offline banner", () => {
  it("shows the banner when topology returns a non-ok (500) response", async () => {
    stubSupportingRoutes(() =>
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ error: "internal server error" }),
      }),
    );

    render(<FleetDeployTab {...BASE_PROPS} />);
    // Click immediately — banner appears once the async fetch resolves
    switchToNodesTab();

    await waitFor(() => {
      expect(screen.getByTestId("topology-offline-banner")).toBeTruthy();
    }, { timeout: 3000 });
  });

  it("shows the banner when topology fetch throws a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/api/pi-mesh/topology")) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        if (url.includes("/api/kojie/fleet-status")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ nodes: [] }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ assignments: [] }),
        });
      }),
    );

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    await waitFor(() => {
      expect(screen.getByTestId("topology-offline-banner")).toBeTruthy();
    }, { timeout: 3000 });
  });

  it("does NOT show the banner when topology succeeds with empty peers", async () => {
    stubSupportingRoutes(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ peers: [] }),
      }),
    );

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    // Wait for the load to settle, then assert the banner is absent
    await waitFor(() => {
      expect(screen.queryByTestId("topology-offline-banner")).toBeNull();
    }, { timeout: 3000 });
  });

  it("does NOT show the banner when topology succeeds but fleet-status fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/api/pi-mesh/topology")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ peers: [] }),
          });
        }
        // fleet-status and deploy-assignments both fail
        return Promise.reject(new TypeError("network error"));
      }),
    );

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    await waitFor(() => {
      expect(screen.queryByTestId("topology-offline-banner")).toBeNull();
    }, { timeout: 3000 });
  });

  it("does NOT show the banner when topology succeeds with peers", async () => {
    stubSupportingRoutes(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ peers: [makePeer("GP-MESH-Pi-001")] }),
      }),
    );

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    // Banner must be absent after load
    await waitFor(() => {
      expect(screen.queryByTestId("topology-offline-banner")).toBeNull();
    }, { timeout: 3000 });
  });
});
