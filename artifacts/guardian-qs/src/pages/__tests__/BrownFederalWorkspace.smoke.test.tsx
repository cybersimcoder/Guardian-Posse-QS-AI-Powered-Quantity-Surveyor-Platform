import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BrownFederalWorkspace from "../BrownFederalWorkspace";
import BrownFederalSubscriptionRequired from "../../components/BrownFederalSubscriptionRequired";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const mockBaseData = {
  workspace: {
    name: "Brown Federal Services",
    tagline: "Connected Workspace",
    primaryColor: "#1A6FD6",
  },
  summary: {
    sourceCount: 2,
    onlineCount: 1,
    staleCount: 0,
    verifiedEventCount: 1,
    legacyEventCount: 0,
    newestEventAt: new Date().toISOString()
  },
  sources: [
    { id: "desktop-1", label: "Desktop Alpha", sourceType: "desktop", status: "online", lastSeen: new Date().toISOString(), posture: { firewallEnabled: true, peerCount: 5 } },
    { id: "cloud-1", label: "Relay Bravo", sourceType: "cloud-relay", status: "offline", lastSeen: new Date().toISOString() }
  ],
  events: [
    { id: "desktop:1", sourceId: "desktop-1", sourceLabel: "Desktop Alpha", sourceType: "desktop", eventType: "ProcessStart", verificationStatus: "verified", accepted: true, receivedAt: new Date().toISOString(), summary: "Started process A", payload: {} },
    { id: "cloud:2", sourceId: "cloud-1", sourceLabel: "Relay Bravo", sourceType: "cloud-relay", eventType: "Ping", verificationStatus: "failed", accepted: false, receivedAt: new Date().toISOString(), summary: "Ping failed", payload: {} }
  ],
  errors: []
};

beforeAll(() => {
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
});

afterEach(() => {
  cleanup();
});

describe("Brown Federal connected workspace", () => {
  it("summarizes live telemetry and evidence without exposing partner branding", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/desktop-status")) {
        return Promise.resolve(jsonResponse({
          format: "white-label-desktop-status/v1",
          nodes: [{
            source: { nodeId: "desktop-1", hostname: "Desktop Alpha", platform: "win32" },
            state: "online",
            freshness: { lastAcceptedReceiptAt: new Date().toISOString() },
          }],
        }));
      }
      return Promise.resolve(jsonResponse(mockBaseData));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<BrownFederalWorkspace />);

    await waitFor(() => {
      expect(screen.getByTestId("metric-availability").textContent).toContain("1 / 2");
    });
    expect(screen.getByTestId("metric-receipt-status").textContent).toContain("50%");
    expect(screen.getByTestId("metric-receipt-status").textContent).toMatch(/1 of 2 accepted by api/i);
    expect(screen.getByTestId("metric-freshness").textContent).toContain("Fresh");

    // 1 offline node + 1 failed event + 0 errors = 2
    expect(screen.getByTestId("metric-attention").textContent).toContain("2");

    expect(screen.getByTestId("text-data-provenance").textContent).toMatch(/verified.*ed25519/i);
    expect(screen.getByTestId("text-data-provenance").textContent).toMatch(/accepted \(legacy\).*not independently cryptographically verified/i);
    expect(screen.getByTestId("text-data-provenance").textContent).toMatch(/never replaced with simulated data/i);
    expect(screen.getByTestId("link-telemetry").getAttribute("href")).toBe("/brown-federal-workspace#telemetry-activity");
    expect(screen.getByTestId("view-inside").textContent).toMatch(/sovereign desktop/i);
    expect(screen.getByTestId("view-outside").textContent).toMatch(/cloud and pi systems/i);
    expect(screen.getByTestId("view-reconciliation").textContent).toMatch(/review required/i);
    expect(screen.getByTestId("desktop-agent-status").textContent).toMatch(/live \/ verified/i);
    expect(screen.getByTestId("desktop-agent-status").textContent).toMatch(/gui running: not asserted/i);
    expect(document.title).toBe("Brown Federal Services | Connected Workspace");

    const visibleText = document.body.textContent ?? "";
    expect(visibleText).not.toMatch(/guardian\s+posse/i);
    expect(visibleText).not.toMatch(/guardian\s+qs/i);
    expect(visibleText).not.toMatch(/kojie/i);
  });

  it("does not claim the always-present service hub is an edge connection", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse({
      ...mockBaseData,
      summary: { sourceCount: 0, onlineCount: 0, staleCount: 0, verifiedEventCount: 0, legacyEventCount: 0, newestEventAt: null },
      sources: [],
      events: []
    })));

    render(<BrownFederalWorkspace />);

    await waitFor(() => {
      expect(screen.getByTestId("metric-availability").textContent).toMatch(/no sources/i);
    });
    expect(screen.getByTestId("metric-receipt-status").textContent).toMatch(/no data/i);
    expect(screen.getByTestId("empty-activity")).toBeTruthy();
  });

  it("keeps the last good snapshot visible when a later refresh fails", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(mockBaseData))
      .mockRejectedValueOnce(new Error("Telemetry Source HTTP 500"));
    vi.stubGlobal("fetch", fetchMock);

    render(<BrownFederalWorkspace />);
    await waitFor(() => {
      expect(screen.getByTestId("metric-availability").textContent).toContain("1 / 2");
    });

    fireEvent.click(screen.getByTestId("button-refresh"));

    await waitFor(() => {
      expect(screen.getByText(/displaying stale telemetry data/i)).toBeTruthy();
    });

    expect(screen.getByTestId("metric-availability").textContent).toContain("1 / 2");
    expect(screen.getByTestId("metric-attention").textContent).toContain("2");
  });

  it("is protected by the existing access gate and returns sign-in to the workspace", () => {
    const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const workspaceRouteIndex = appSource.indexOf('normalized === "/brown-federal-workspace"');
    const gateIndex = appSource.indexOf("<ClerkGate><AuthProvider><BrownFederalWorkspace /></AuthProvider></ClerkGate>");
    const gatedFallbackIndex = appSource.indexOf("return <GatedRouter />");

    expect(workspaceRouteIndex).toBeGreaterThan(-1);
    expect(gateIndex).toBeGreaterThan(workspaceRouteIndex);
    expect(gatedFallbackIndex).toBeGreaterThan(gateIndex);
    expect(appSource).toContain("if (isOfflineMode) return <BrownFederalAccessUnavailable />;");
    expect(appSource).toContain("brownFederalWorkspace ? <BrownFederalAccessUnavailable /> : <Router />");
    expect(appSource).toContain('brownFederal={brownFederal}');
    expect(appSource).toContain('safePostAuthPath() === "/brown-federal-workspace"');
    expect(appSource).toContain('forceRedirectUrl={`${basePath}${nextPath}`}');
  });

  it("keeps the subscription-required state Brown-owned", () => {
    render(
      <BrownFederalSubscriptionRequired
        markSrc="/brown-federal-mark.svg"
        demoHref="/brown-federal-demo"
        billingPortalHref="https://billing.example.test"
        loading={false}
        error={null}
        onSubscribe={() => undefined}
        onSignOut={() => undefined}
      />,
    );

    expect(screen.getByRole("heading", { name: /workspace subscription required/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /activate workspace subscription/i })).toBeTruthy();
    expect(screen.getByText(/active workspace subscription is required/i)).toBeTruthy();
    const visibleText = document.body.textContent ?? "";
    expect(visibleText).not.toMatch(/guardian\s+posse/i);
    expect(visibleText).not.toMatch(/guardian\s+qs/i);
    expect(visibleText).not.toMatch(/kojie/i);
  });

  it("ships a private Brown-owned initial document and build entry", () => {
    const documentSource = readFileSync(
      resolve(process.cwd(), "brown-federal-workspace/index.html"),
      "utf8",
    );
    const viteSource = readFileSync(resolve(process.cwd(), "vite.config.ts"), "utf8");

    expect(documentSource).toContain("<title>Brown Federal Services | Connected Workspace</title>");
    expect(documentSource).toContain('content="noindex, nofollow, noarchive"');
    expect(documentSource).toContain('rel="icon"');
    expect(documentSource).not.toMatch(/guardian\s+posse/i);
    expect(documentSource).not.toMatch(/guardian\s+qs/i);
    expect(documentSource).not.toMatch(/kojie/i);
    expect(viteSource).toContain('"/brown-federal-workspace"');
    expect(viteSource).toContain('brownFederalWorkspace: path.resolve(import.meta.dirname, "brown-federal-workspace", "index.html")');
  });
});
