/**
 * Smoke test — Forward Plan Engine Dashboard page
 *
 * Confirms the dashboard renders correctly across three states:
 *   1. Loading skeleton while data is fetching
 *   2. Empty state when the project list is empty
 *   3. Populated state with metric tiles and recent-project links
 *
 * All API calls are stubbed; no real HTTP requests are made.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const mockGetFpeDashboard = vi.fn();
const mockGetPiNodeFleet = vi.fn();
const mockGetSignedPiFleet = vi.fn();
const mockGetSignedPi2Evidence = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetFpeDashboard: () => mockGetFpeDashboard(),
  useGetPiNodeFleet: () => mockGetPiNodeFleet(),
  useGetSignedPiFleet: () => mockGetSignedPiFleet(),
  useGetSignedPi2Evidence: () => mockGetSignedPi2Evidence(),
}));

// Default fleet stub — SovereignPiStrip renders safely with an empty node list.
beforeEach(() => {
  mockGetPiNodeFleet.mockReturnValue({ data: { nodes: [] }, isLoading: false });
  mockGetSignedPiFleet.mockReturnValue({
    data: undefined,
    isLoading: true,
    isFetching: true,
    isFetchedAfterMount: false,
    isError: false,
    refetch: vi.fn(),
  });
  mockGetSignedPi2Evidence.mockReturnValue({
    data: undefined,
    isLoading: true,
    isFetching: true,
    isFetchedAfterMount: false,
    isError: false,
    refetch: vi.fn(),
  });
});

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:     ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useRoute: () => [false, {}],
}));

let Dashboard: React.ComponentType;
async function getComponent() {
  if (!Dashboard) {
    const mod = await import("../dashboard");
    Dashboard = mod.default;
  }
  return Dashboard;
}

describe("Dashboard — loading state", () => {
  it("shows a skeleton while data is fetching", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    // The skeleton component renders with a recognisable pattern
    const body = document.body.textContent ?? "";
    // No project data should be visible during loading
    expect(body).not.toMatch(/Total Projects/);
  });
});

describe("Dashboard — data loaded", () => {
  const mockData = {
    totalProjects: 3,
    activeProjects: 2,
    totalActivities: 142,
    projectsWithSimulation: 1,
    atRiskCount: 0,
    portfolioHealthSummary: { green: 2, yellow: 1, red: 0 },
    avgScheduleVariance: -2.1,
    recentProjects: [
      { id: 1, name: "Test Project Alpha", status: "active", totalActivities: 42,
        dataDate: "2026-08-01", hasSimulation: false, subprojects: [] },
    ],
  };

  it("shows accepted signed handoff counts without claiming physical capture proof or project attribution", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPi2Evidence.mockReturnValue({
      data: {
        ok: true,
        evidence: [
          { id: "pcap-1", type: "pcap", nodeId: "pi2-field-01", campaignId: "campaign-a", sha256: "a".repeat(64),
            receiptHash: "b".repeat(64), metadata: null, acceptedAt: "2026-09-24T16:00:00.000Z",
            physicalCaptureOriginVerified: false, analysis: "not_performed" },
          { id: "finding-1", type: "finding", nodeId: "pi2-field-01", campaignId: "campaign-a", sha256: "c".repeat(64),
            receiptHash: "d".repeat(64), metadata: { kind: "operator-observation" }, acceptedAt: "2026-09-24T17:00:00.000Z",
            physicalCaptureOriginVerified: false, analysis: "not_performed" },
        ],
      },
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: false,
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi2-evidence-counts").textContent).toMatch(/1 signed PCAP transfer/);
    expect(screen.getByTestId("pi2-evidence-counts").textContent).toMatch(/1 signed operator observation/);
    expect(screen.getByTestId("pi2-evidence-latest").textContent).toMatch(/Latest accepted handoff/);
    expect(screen.getByTestId("pi2-evidence-summary").textContent).toMatch(/does not verify physical Packet Squirrel origin/i);
    expect(screen.getByTestId("pi2-evidence-summary").textContent).toMatch(/or project association/i);
    expect(screen.getByTestId("link-pi2-evidence-command-center").getAttribute("href")).toBe("/kojie-tools/pentest-pi");
  });

  it("reports zero only for a verified, valid empty owner-scoped response", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPi2Evidence.mockReturnValue({
      data: { ok: true, evidence: [] },
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: false,
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("pi2-evidence-counts").textContent).toMatch(/0 signed PCAP transfers/);
    expect(screen.getByTestId("pi2-evidence-counts").textContent).toMatch(/0 signed operator observations/);
    expect(screen.getByTestId("pi2-evidence-empty").textContent).toMatch(/No signed Pi2 evidence handoffs/);
  });

  it.each([401, 403])("shows HTTP %s as restricted rather than zero evidence", async (status) => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPi2Evidence.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: new Error(`API /telemetry/pi2/evidence/mine → ${status}: restricted`),
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("pi2-evidence-state").textContent).toMatch(/restricted, not zero/i);
    expect(screen.queryByTestId("pi2-evidence-counts")).toBeNull();
  });

  it("shows network and malformed evidence as unknown, never as an empty result", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPi2Evidence.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: new Error("network error"),
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    const first = render(<Cmp />);
    expect(screen.getByTestId("pi2-evidence-state").textContent).toMatch(/unknown/i);
    expect(screen.queryByTestId("pi2-evidence-counts")).toBeNull();
    first.unmount();

    mockGetSignedPi2Evidence.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: new Error("Invalid signed Pi2 evidence record"),
      refetch: vi.fn(),
    });
    render(<Cmp />);
    expect(screen.getByTestId("pi2-evidence-state").textContent).toMatch(/unknown/i);
    expect(screen.queryByTestId("pi2-evidence-empty")).toBeNull();
  });

  it("does not reuse cached evidence before a fresh owner-scoped response arrives", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPi2Evidence.mockReturnValue({
      data: { ok: true, evidence: [{ id: "old", type: "pcap", nodeId: "old-node", campaignId: "old-campaign",
        sha256: "a".repeat(64), receiptHash: "b".repeat(64), metadata: null, acceptedAt: "2026-09-24T16:00:00.000Z",
        physicalCaptureOriginVerified: false, analysis: "not_performed" }] },
      isLoading: false,
      isFetching: true,
      isFetchedAfterMount: false,
      isError: false,
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("pi2-evidence-state").textContent).toMatch(/Checking account-scoped/);
    expect(screen.queryByText("old-node")).toBeNull();
    expect(screen.queryByTestId("pi2-evidence-counts")).toBeNull();
  });

  it("renders the View All Projects button", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("button-view-projects")).toBeTruthy();
  });

  it("keeps both live Pi demo paths prominent", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("live-demo-connections")).toBeTruthy();
    expect(screen.getByTestId("button-open-pentest-pi").closest("a")?.getAttribute("href")).toBe("/kojie-tools/pentest-pi");
    expect(screen.getByTestId("button-connect-sovereign-pi").closest("a")?.getAttribute("href")).toBe("/pi-connect");
  });

  it("shows the total projects metric", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    // MetricTile renders the count as text
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Total Projects/i);
    expect(body).toMatch(/3/);
  });

  it("renders a recent-project link", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    const projectLink = screen.getByTestId("link-project-1");
    expect(projectLink).toBeTruthy();
  });

  it("labels volatile Pi statuses as non-verified and shows heartbeat age", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: {
        generatedAt: "2026-02-01T12:00:00.000Z",
        nodes: [{
          id: "volatile-node",
          name: "Guardian Posse Demo-Pi",
          tier: "standard",
          firmwareVersion: null,
          lastHeartbeatTs: new Date().toISOString(),
          online: true,
        }],
      },
      isLoading: false,
      isError: false,
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi-node-volatile-node").textContent).toMatch(/Non-verified demo/);
    expect(screen.getByTestId("pi-node-volatile-node").textContent).toMatch(/s ago/);
    expect(screen.getByTestId("pi-fleet-freshness").textContent).toMatch(/last successful server snapshot/i);
  });

  it("keeps missing heartbeats unknown rather than presenting them as offline", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: {
        generatedAt: "2026-02-01T12:00:00.000Z",
        nodes: [{
          id: "no-heartbeat",
          name: "Unreported Pi",
          tier: "standard",
          firmwareVersion: null,
          lastHeartbeatTs: null,
          online: false,
        }],
      },
      isLoading: false,
      isError: false,
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi-node-no-heartbeat").textContent).toMatch(/Non-verified demo · unknown/);
    expect(screen.getByTestId("pi-node-no-heartbeat").textContent).not.toMatch(/Offline/);
  });

  it("does not render a stale server-online heartbeat as green", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: {
        generatedAt: "2026-02-01T12:00:00.000Z",
        nodes: [{
          id: "stale-receipt-node",
          name: "Stale Receipt Pi",
          tier: "standard",
          firmwareVersion: null,
          lastHeartbeatTs: "2020-01-01T00:00:00.000Z",
          online: true,
          source: "sovereign-telemetry",
        }],
      },
      isLoading: false,
      isError: false,
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    const chip = screen.getByTestId("pi-node-stale-receipt-node");
    expect(chip.textContent).toMatch(/Receipt-backed/);
    expect(chip.title).toMatch(/Heartbeat stale/);
    expect(chip.className).not.toMatch(/border-emerald/);
  });

  it("renders explicit fleet API errors instead of an empty or online fleet", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("HTTP 503"),
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi-fleet-error").textContent).toMatch(/state is unknown/i);
    expect(screen.getByTestId("pi-fleet-error").textContent).toMatch(/503/);
  });

  it("shows only a fresh deployment-wide Pi2 cloud receipt, not local device/tool status", async () => {
    const now = Date.now();
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPiFleet.mockReturnValue({
      data: {
        capturedAt: new Date(now).toISOString(),
        freshnessSeconds: 150,
        nodes: [{
          nodeId: "pi2-pentesting",
          role: "pentest",
          lastVerifiedAt: new Date(now - 10_000).toISOString(),
          lastReceivedAt: new Date(now - 45_000).toISOString(),
          receiptHash: "verified-receipt-hash",
          status: "online",
        }],
      },
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: false,
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi2-signed-presence-status").textContent).toMatch(/Cloud heartbeat fresh · scoped Pi2 identity/);
    expect(screen.getByTestId("pi2-signed-presence-age").textContent).toMatch(/45s ago/);
    expect(screen.getByTestId("link-pi2-command-center").getAttribute("href")).toBe("/kojie-tools/pentest-pi");
    expect(screen.getByTestId("pi2-signed-presence").textContent).toMatch(/owner-scoped fleet identity/i);
    expect(screen.getByTestId("pi2-signed-presence").textContent).toMatch(/does not establish local Hub connectivity, tool installation, PCAP capture, or testing authorization/i);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).not.toMatch(/\bconnected\b/i);
  });

  it("shows stale, future-dated, and unenrolled Pi2 receipts as not connected", async () => {
    const now = Date.now();
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPiFleet.mockReturnValue({
      data: {
        capturedAt: new Date(now).toISOString(),
        freshnessSeconds: 150,
        nodes: [{
          nodeId: "pi2-pentesting",
          role: "pentest",
          lastVerifiedAt: new Date(now - 200_000).toISOString(),
          lastReceivedAt: new Date(now - 151_000).toISOString(),
          receiptHash: "old-receipt",
          status: "online",
        }],
      },
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: false,
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    const stale = render(<Cmp />);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).toMatch(/No fresh verified cloud heartbeat/i);
    expect(screen.getByTestId("pi2-signed-presence").className).not.toMatch(/border-emerald/);
    stale.unmount();

    mockGetSignedPiFleet.mockReturnValue({
      data: {
        capturedAt: new Date(now).toISOString(),
        freshnessSeconds: 150,
        nodes: [{
          nodeId: "pi2-pentesting",
          role: "pentest",
          lastVerifiedAt: new Date(now + 10_000).toISOString(),
          lastReceivedAt: new Date(now + 10_000).toISOString(),
          receiptHash: "future-receipt",
          status: "online",
        }],
      },
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: false,
      refetch: vi.fn(),
    });
    render(<Cmp />);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).toMatch(/No fresh verified cloud heartbeat/i);
    expect(screen.getByTestId("pi2-signed-presence-age").textContent).toMatch(/timestamp is in the future/i);

    cleanup();
    mockGetSignedPiFleet.mockReturnValue({
      data: {
        capturedAt: new Date(now).toISOString(),
        freshnessSeconds: 150,
        nodes: [{
          nodeId: "pi2-pentesting",
          role: "pentest",
          lastVerifiedAt: null,
          lastReceivedAt: null,
          receiptHash: null,
          status: "enrolled",
        }],
      },
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: false,
      refetch: vi.fn(),
    });
    render(<Cmp />);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).toMatch(/Enrolled · no verified cloud heartbeat yet/i);
  });

  it("does not reuse cached admin status and distinguishes authorization from device presence", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPiFleet.mockReturnValue({
      data: {
        capturedAt: new Date().toISOString(),
        freshnessSeconds: 150,
        nodes: [{
          nodeId: "pi2-pentesting",
          role: "pentest",
          lastVerifiedAt: new Date().toISOString(),
          lastReceivedAt: new Date().toISOString(),
          receiptHash: "cached-privileged-receipt",
          status: "online",
        }],
      },
      isLoading: false,
      isFetching: true,
      isFetchedAfterMount: false,
      isError: false,
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    const first = render(<Cmp />);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).not.toMatch(/Cloud heartbeat fresh/);
    first.unmount();

    mockGetSignedPiFleet.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: true,
      error: new Error("API /telemetry/signed-fleet → 403: Forbidden"),
      refetch: vi.fn(),
    });
    render(<Cmp />);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).toMatch(/operator access required/i);
    expect(screen.getByTestId("pi2-signed-presence-error").textContent).toMatch(/scoped.*unknown, not offline/i);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).not.toMatch(/connected|offline/i);
    expect(screen.getByTestId("pi2-signed-presence").className).not.toMatch(/border-emerald/);
  });

  it("keeps signed-fleet service failures unknown rather than offline", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetSignedPiFleet.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      isError: true,
      error: new Error("API /telemetry/signed-fleet → 503: unavailable"),
      refetch: vi.fn(),
    });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("pi2-signed-presence-status").textContent).toMatch(/Presence unavailable/);
    expect(screen.getByTestId("pi2-signed-presence-error").textContent).toMatch(/503.*unknown/i);
  });
});

describe("Dashboard — error state", () => {
  it("renders without throwing when the API fails", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("API /fpe/dashboard → 401:"), refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-dashboard").textContent).toMatch(/authentication required \(401\)/i);
    expect(screen.getByTestId("error-dashboard").textContent).toMatch(/state is unknown/i);
  });
});
