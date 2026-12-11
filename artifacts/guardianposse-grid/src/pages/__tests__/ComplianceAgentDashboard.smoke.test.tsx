import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import type { LiveComplianceRecords } from "@/lib/useLiveComplianceRecords";

let mockRecords: LiveComplianceRecords;

vi.mock("@/lib/useLiveComplianceRecords", () => ({
  useLiveComplianceRecords: () => mockRecords,
}));
vi.mock("@/components/SpiderClawPaywallGate", () => ({
  SpiderClawPaywallGate: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/bo-agent-dashboard", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("guardianposse-grid ComplianceAgentDashboard — connected, empty and not-connected states", () => {
  it("renders connected SpiderClaw receipts and OTComply posture", async () => {
    mockRecords = {
      spiderclaw: {
        state: "connected",
        detail: "2 platforms · 1 recent receipt",
        platforms: [
          { id: "pi-1", name: "Pi 1", slug: "pi-1", status: "active", eventCount: 7, chainHead: "deadbeef", lastSeen: "2026-12-11T10:00:00.000Z" },
          { id: "pi-2", name: "Pi 2", slug: "pi-2", status: "enrolled", eventCount: 0, chainHead: "cafebabe", lastSeen: null },
        ],
        receipts: [{ platformId: "pi-1", receiptId: "zcp-pi1-007", eventType: "api_call", payloadHash: "hash7", chainHead: "deadbeef", ts: "2026-12-11T10:00:00.000Z" }],
        ts: "2026-12-11T10:00:00.000Z",
      },
      otcomply: {
        state: "connected",
        detail: "Connected to CMMC Level 2 / NIST SP 800-171 Rev. 2",
        posture: {
          generatedAt: "2026-12-11T10:00:00.000Z",
          selection: { projectId: 1, pilotId: 2, selectionRequired: false },
          catalog: { framework: "CMMC Level 2 / NIST SP 800-171 Rev. 2", controlCount: 110 },
          available: { projects: [{ id: 1, name: "Plant Alpha" }], pilots: [{ id: 2, projectId: 1, systemName: "OT Core", active: true }] },
          score: { accepted: 77, met: 77, applicable: 110, total: 110, unassessed: 33, percent: 70 },
          poams: { active: 2, overdue: 0, closedCount: 0 },
        },
      },
      refresh: vi.fn(),
    };
    const { default: C } = await import("../ComplianceAgentDashboard");
    render(React.createElement(C));
    expect(screen.getByText("Compliance Agent Dashboard")).toBeTruthy();
    expect(screen.getByTestId("badge-autoreport-spiderclaw").textContent).toBe("Connected");
    expect(screen.getByTestId("badge-autoreport-otcomply").textContent).toBe("Connected");
    expect(screen.getByTestId("stat-autoreport-platforms").textContent).toBe("2");
    expect(screen.getByText("zcp-pi1-007")).toBeTruthy();
    expect(screen.getByText("70%")).toBeTruthy();
  });

  it("renders an explicit empty state when connected with zero receipts", async () => {
    mockRecords = {
      spiderclaw: {
        state: "connected",
        detail: "Connected. No SpiderClaw platforms or receipts recorded yet.",
        platforms: [],
        receipts: [],
        ts: "2026-12-11T10:00:00.000Z",
      },
      otcomply: {
        state: "not_connected",
        detail: "Not connected: sign in to read your OTComply posture.",
        posture: null,
      },
      refresh: vi.fn(),
    };
    const { default: C } = await import("../ComplianceAgentDashboard");
    render(React.createElement(C));
    expect(screen.getByTestId("empty-autoreport-receipts").textContent).toContain("no SpiderClaw receipts");
    expect(screen.getByTestId("badge-autoreport-otcomply").textContent).toBe("Not connected");
  });

  it("renders Not connected for missing sources without showing sample figures", async () => {
    mockRecords = {
      spiderclaw: {
        state: "not_connected",
        detail: "Not connected: SpiderClaw storage is not installed.",
        platforms: [],
        receipts: [],
        ts: null,
      },
      otcomply: {
        state: "not_connected",
        detail: "Not connected: sign in with an authorized OTComply account.",
        posture: null,
      },
      refresh: vi.fn(),
    };
    const { default: C } = await import("../ComplianceAgentDashboard");
    render(React.createElement(C));
    expect(screen.getByTestId("badge-autoreport-spiderclaw").textContent).toBe("Not connected");
    expect(screen.getByTestId("badge-autoreport-otcomply").textContent).toBe("Not connected");
    expect(screen.queryByTestId("table-autoreport-receipts")).toBeNull();
  });
});
