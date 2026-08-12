/**
 * Smoke tests — Fleet Deploy tab INLINE badge (NKSCV-CR GP-NP-61)
 *
 * Verifies that:
 *  1. A node reported as inline_mode: true in /api/kojie/fleet-inline shows
 *     the INLINE badge (data-testid="inline-badge").
 *  2. A node with inline_mode: false does NOT show the badge.
 *  3. A node absent from the fleet-inline response does NOT show the badge.
 *  4. The badge popover content (LAN iface, WAN iface, nfqueue_num) is
 *     rendered when the badge is clicked.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import FleetDeployTab from "../FleetDeployTab";

// The node table is only rendered inside the "Nodes" sub-tab.
function switchToNodesTab() {
  const btns = screen.getAllByRole("button", { name: /Nodes/i });
  fireEvent.click(btns[0]);
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeWupNode(nodeId: string) {
  return {
    node_id: nodeId,
    wl_id: "pcm-signal-pi-ot",
    current_version: "1.0.0",
    target_version: null,
    ack_status: "applied",
    last_ack_at: "2026-08-05T00:00:00Z",
    last_check_at: "2026-08-05T01:00:00Z",
    ip_addr: "10.0.1.5",
  };
}

function makeInlineNode(nodeId: string, inlineMode: boolean) {
  return {
    node_id: nodeId,
    inline_mode: inlineMode,
    lan_iface: inlineMode ? "eth0" : null,
    wan_iface: inlineMode ? "eth1" : null,
    nfqueue_num: inlineMode ? 42 : null,
    nkscv_hash: inlineMode ? "abc123def456" : null,
    last_receipt_at: "2026-08-05T01:00:00Z",
  };
}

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

function mockFetch(options: {
  wupNodes: object[];
  inlineNodes: object[];
}) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url.includes("/api/pi-mesh/topology")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ peers: [] }),
        });
      }
      if (url.includes("/api/kojie/fleet-status")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ nodes: options.wupNodes }),
        });
      }
      if (url.includes("/api/kojie/fleet-inline")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({ ok: true, nodes: options.inlineNodes }),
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

describe("FleetDeployTab — INLINE badge (NKSCV-CR)", () => {
  it("shows INLINE badge for a node reported as inline_mode: true", async () => {
    const nodeId = "PCM-SIGNAL-Pi-001";
    mockFetch({
      wupNodes: [makeWupNode(nodeId)],
      inlineNodes: [makeInlineNode(nodeId, true)],
    });

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    await waitFor(() => {
      expect(screen.getByText(nodeId)).toBeTruthy();
    }, { timeout: 3000 });

    const badges = screen.getAllByTestId("inline-badge");
    expect(badges.length).toBeGreaterThan(0);
  });

  it("does NOT show INLINE badge when node reports inline_mode: false", async () => {
    const nodeId = "PCM-SIGNAL-Pi-002";
    mockFetch({
      wupNodes: [makeWupNode(nodeId)],
      inlineNodes: [makeInlineNode(nodeId, false)],
    });

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    await waitFor(() => {
      expect(screen.getByText(nodeId)).toBeTruthy();
    }, { timeout: 3000 });

    expect(screen.queryByTestId("inline-badge")).toBeNull();
  });

  it("does NOT show INLINE badge when fleet-inline returns no entry for the node", async () => {
    const nodeId = "PCM-SIGNAL-Pi-003";
    mockFetch({
      wupNodes: [makeWupNode(nodeId)],
      inlineNodes: [], // no inline record for this node
    });

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    await waitFor(() => {
      expect(screen.getByText(nodeId)).toBeTruthy();
    }, { timeout: 3000 });

    expect(screen.queryByTestId("inline-badge")).toBeNull();
  });

  it("renders interface names and nfqueue_num in the popover when badge is clicked", async () => {
    const nodeId = "PCM-SIGNAL-Pi-004";
    mockFetch({
      wupNodes: [makeWupNode(nodeId)],
      inlineNodes: [makeInlineNode(nodeId, true)],
    });

    render(<FleetDeployTab {...BASE_PROPS} />);
    switchToNodesTab();

    await waitFor(() => {
      expect(screen.getByTestId("inline-badge")).toBeTruthy();
    }, { timeout: 3000 });

    fireEvent.click(screen.getByTestId("inline-badge"));

    // Popover should show LAN/WAN iface names and nfqueue number
    await waitFor(() => {
      expect(screen.getByText("eth0")).toBeTruthy();
      expect(screen.getByText("eth1")).toBeTruthy();
      expect(screen.getByText("42")).toBeTruthy();
    });
  });
});
