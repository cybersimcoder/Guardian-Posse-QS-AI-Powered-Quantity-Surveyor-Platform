/**
 * Smoke tests — Fleet Deploy tab Pi-mesh topology fallback
 *
 * When /api/pi-mesh/topology returns an empty peers array (no Pi nodes
 * announced yet), the Fleet Deploy tab should fall back gracefully to
 * showing WUP-only nodes from /api/kojie/fleet-status rather than
 * displaying the "No Pi nodes discovered yet" empty state.
 *
 * Three scenarios are covered:
 *
 *  1. Topology empty, fleet-status has nodes → WUP-only rows appear,
 *     empty state is absent, node count reads "1 node".
 *  2. Topology AND fleet-status both empty → empty state is shown.
 *  3. Topology has peers, fleet-status has additional nodes → all nodes
 *     appear (mesh peers + wup-only rows), no empty state.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import FleetDeployTab from "../FleetDeployTab";

// The node table is only rendered inside the "Nodes" sub-tab.
// Call this immediately after render() to switch to that view.
function switchToNodesTab() {
  const btns = screen.getAllByRole("button", { name: /Nodes/i });
  fireEvent.click(btns[0]);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a minimal WUP node fixture the way /api/kojie/fleet-status returns it.
 */
function makeWupNode(nodeId: string, ipAddr = "10.0.0.5") {
  return {
    node_id: nodeId,
    wl_id: "wl-test-001",
    current_version: "1.0.0",
    target_version: null,
    ack_status: "applied",
    last_ack_at: "2026-07-01T12:00:00Z",
    last_check_at: "2026-07-01T12:30:00Z",
    ip_addr: ipAddr,
  };
}

/**
 * Build a minimal mesh peer fixture the way /api/pi-mesh/topology returns it.
 */
function makePeer(nodeId: string, ipAddress = "10.0.0.10") {
  return {
    node_id: nodeId,
    label: nodeId,
    ip_address: ipAddress,
    status: "active",
    last_seen: "2026-07-01T12:00:00Z",
  };
}

/**
 * Wire up global.fetch with the three endpoint responses that FleetDeployTab
 * fetches simultaneously: topology, fleet-status, deploy-assignments.
 *
 * @param topoPeers   - Array of mesh peers returned by /api/pi-mesh/topology
 * @param fleetNodes  - Array of WUP nodes returned by /api/kojie/fleet-status
 */
function mockFetch(topoPeers: object[], fleetNodes: object[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url.includes("/api/pi-mesh/topology")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ peers: topoPeers }),
        });
      }
      if (url.includes("/api/kojie/fleet-status")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ nodes: fleetNodes }),
        });
      }
      if (url.includes("/api/kojie/deploy-assignments")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ assignments: [] }),
        });
      }
      // Any other URL — return empty object
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({}),
      });
    }),
  );
}

// ---------------------------------------------------------------------------
// Shared props for FleetDeployTab
// ---------------------------------------------------------------------------
const BASE_PROPS = {
  userEmail: "kojie@kojie.works",
  API: "http://localhost:8080",
};

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  // FleetDeployTab reads localStorage for checklist state; stub to empty.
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

describe("FleetDeployTab — Pi mesh topology fallback", () => {
  it(
    "shows WUP-only nodes when topology returns empty peers and fleet-status has nodes",
    async () => {
      const wupNodeId = "GP-WUP-Pi-001";
      mockFetch(
        [],                          // topology: no peers
        [makeWupNode(wupNodeId)],    // fleet-status: one WUP node
      );

      render(<FleetDeployTab {...BASE_PROPS} />);
      switchToNodesTab();

      // Node row appears with the WUP node's ID
      await waitFor(() => {
        expect(screen.getByText(wupNodeId)).toBeTruthy();
      }, { timeout: 3000 });

      // The "No Pi nodes discovered yet" empty state must NOT be present
      expect(
        screen.queryByText(/No Pi nodes discovered yet/i),
      ).toBeNull();

      // Header summary shows "1 node in mesh"
      expect(screen.getByText(/1 node in mesh/i)).toBeTruthy();
    },
  );

  it(
    "shows the empty state only when both topology and fleet-status return zero nodes",
    async () => {
      mockFetch([], []); // both sources empty

      render(<FleetDeployTab {...BASE_PROPS} />);
      switchToNodesTab();

      await waitFor(() => {
        expect(
          screen.getByText(/No Pi nodes discovered yet/i),
        ).toBeTruthy();
      }, { timeout: 3000 });
    },
  );

  it(
    "merges mesh peers and WUP-only nodes — all appear in the table without empty state",
    async () => {
      const meshPeerId = "GP-MESH-Pi-001";
      const wupOnlyId  = "GP-WUP-Pi-002"; // not in topology
      mockFetch(
        [makePeer(meshPeerId)],          // topology peer
        [
          makeWupNode(meshPeerId),       // same node registered in WUP too
          makeWupNode(wupOnlyId, "10.0.0.99"), // WUP-only node
        ],
      );

      render(<FleetDeployTab {...BASE_PROPS} />);
      switchToNodesTab();

      await waitFor(() => {
        // Both node IDs must appear as rows
        expect(screen.getByText(meshPeerId)).toBeTruthy();
        expect(screen.getByText(wupOnlyId)).toBeTruthy();
      }, { timeout: 3000 });

      // Empty state must not show
      expect(
        screen.queryByText(/No Pi nodes discovered yet/i),
      ).toBeNull();

      // Header summary: 2 nodes total (mesh peer + wup-only, no duplicate)
      expect(screen.getByText(/2 nodes in mesh/i)).toBeTruthy();
    },
  );

  it(
    "shows the empty state when topology fails (returns non-JSON) and fleet-status is empty",
    async () => {
      // Simulate a topology endpoint that errors on .json()
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          if (url.includes("/api/pi-mesh/topology")) {
            return Promise.resolve({
              ok: false,
              json: () => Promise.reject(new Error("not json")),
            });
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
        expect(
          screen.getByText(/No Pi nodes discovered yet/i),
        ).toBeTruthy();
      }, { timeout: 3000 });
    },
  );

  it(
    "shows WUP-only nodes even when the topology endpoint errors",
    async () => {
      const wupNodeId = "GP-WUP-ErrorFallback";
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          if (url.includes("/api/pi-mesh/topology")) {
            return Promise.resolve({
              ok: false,
              json: () => Promise.reject(new Error("topology unavailable")),
            });
          }
          if (url.includes("/api/kojie/fleet-status")) {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve({ nodes: [makeWupNode(wupNodeId)] }),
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
        expect(screen.getByText(wupNodeId)).toBeTruthy();
      }, { timeout: 3000 });

      expect(
        screen.queryByText(/No Pi nodes discovered yet/i),
      ).toBeNull();
    },
  );
});
