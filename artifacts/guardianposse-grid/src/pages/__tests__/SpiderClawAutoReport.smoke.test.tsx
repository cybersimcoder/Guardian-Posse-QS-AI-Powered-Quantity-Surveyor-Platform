import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import type { LiveComplianceRecords } from "@/lib/useLiveComplianceRecords";

let mockRecords: LiveComplianceRecords;

vi.mock("@/lib/useLiveComplianceRecords", () => ({
  useLiveComplianceRecords: () => mockRecords,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/spiderclaw-autoreport", vi.fn()],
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

describe("guardianposse-grid SpiderClawAutoReport — connected, empty and not-connected states", () => {
  it("renders real stored SpiderClaw platforms, receipts and OTComply posture when connected", async () => {
    mockRecords = {
      spiderclaw: {
        state: "connected",
        detail: "1 platform · 1 recent receipt",
        platforms: [{ id: "pi-1", name: "Pi 1", slug: "pi-1", status: "active", eventCount: 4, chainHead: "abc12345", lastSeen: "2026-12-11T10:00:00.000Z" }],
        receipts: [{ platformId: "pi-1", receiptId: "zcp-pi1-001", eventType: "heartbeat", payloadHash: "hash1", chainHead: "abc12345", ts: "2026-12-11T10:00:00.000Z" }],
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
          score: { accepted: 55, met: 55, applicable: 110, total: 110, unassessed: 55, percent: 50 },
          poams: { active: 3, overdue: 0, closedCount: 1 },
        },
      },
      refresh: vi.fn(),
    };
    const { default: C } = await import("../SpiderClawAutoReport");
    render(React.createElement(C));
    expect(screen.getByTestId("badge-autoreport-spiderclaw").textContent).toBe("Connected");
    expect(screen.getByTestId("badge-autoreport-otcomply").textContent).toBe("Connected");
    expect(screen.getByTestId("stat-autoreport-platforms").textContent).toBe("1");
    expect(screen.getByTestId("stat-autoreport-receipts").textContent).toBe("4");
    expect(screen.getByText("zcp-pi1-001")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();
  });

  it("renders an explicit empty state when connected with no stored receipts", async () => {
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
    const { default: C } = await import("../SpiderClawAutoReport");
    render(React.createElement(C));
    expect(screen.getByTestId("badge-autoreport-spiderclaw").textContent).toBe("Connected");
    expect(screen.getByTestId("empty-autoreport-receipts").textContent).toContain("no SpiderClaw receipts");
    expect(screen.getByTestId("badge-autoreport-otcomply").textContent).toBe("Not connected");
  });

  it("shows Not connected without fabricating counts when both sources are missing", async () => {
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
    const { default: C } = await import("../SpiderClawAutoReport");
    render(React.createElement(C));
    expect(screen.getByTestId("badge-autoreport-spiderclaw").textContent).toBe("Not connected");
    expect(screen.getByTestId("badge-autoreport-otcomply").textContent).toBe("Not connected");
    expect(screen.queryByTestId("table-autoreport-receipts")).toBeNull();
  });
});
