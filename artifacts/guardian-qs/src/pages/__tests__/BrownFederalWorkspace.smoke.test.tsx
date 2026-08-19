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

function currentPacket(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    node_id: "field-alpha",
    epoch_seq: 42,
    payload: { temperature: 71 },
    crta_hash: "abcdef1234567890",
    verified: true,
    received_at: new Date().toISOString(),
    ...overrides,
  };
}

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
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        nodes: [
          { node_id: "hub-server", role: "hub", label: "Service hub", status: "online", last_seen: new Date().toISOString(), ip_address: null },
          { node_id: "field-alpha", role: "field", label: "Field Alpha", status: "online", last_seen: new Date().toISOString(), ip_address: null },
          { node_id: "relay-bravo", role: "relay", label: "Relay Bravo", status: "offline", last_seen: null, ip_address: null },
        ],
      }))
      .mockResolvedValueOnce(jsonResponse({
        packets: [
          currentPacket(),
          currentPacket({ id: 2, node_id: "relay-bravo", verified: false, crta_hash: "pending" }),
        ],
      }));
    vi.stubGlobal("fetch", fetchMock);

    render(<BrownFederalWorkspace />);

    await waitFor(() => {
      expect(screen.getByTestId("metric-availability").textContent).toContain("1 / 2");
    });
    expect(screen.getByTestId("metric-receipt-status").textContent).toContain("50%");
    expect(screen.getByTestId("metric-receipt-status").textContent).toMatch(/1 of 2 accepted by api/i);
    expect(screen.getByTestId("metric-freshness").textContent).toContain("Fresh");
    expect(screen.getByTestId("metric-attention").textContent).toContain("2");
    expect(screen.getByTestId("text-data-provenance").textContent).toMatch(/not independent cryptographic or hash-chain validation/i);
    expect(screen.getByTestId("text-data-provenance").textContent).toMatch(/never replaced with simulated data/i);
    expect(screen.getByTestId("link-evidence").getAttribute("href"))
      .toBe("/ai-governance-evidence/evidence-provenance");
    expect(screen.getByTestId("link-telemetry").getAttribute("href"))
      .toBe("/brown-federal-workspace#telemetry-activity");
    expect(document.title).toBe("Brown Federal Services | Connected Workspace");

    const visibleText = document.body.textContent ?? "";
    expect(visibleText).not.toMatch(/guardian\s+posse/i);
    expect(visibleText).not.toMatch(/guardian\s+qs/i);
    expect(visibleText).not.toMatch(/kojie/i);
  });

  it("does not claim the always-present service hub is an edge connection", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        nodes: [
          { node_id: "hub-server", role: "hub", label: "Service hub", status: "online", last_seen: new Date().toISOString(), ip_address: null },
        ],
      }))
      .mockResolvedValueOnce(jsonResponse({ packets: [] })));

    render(<BrownFederalWorkspace />);

    await waitFor(() => {
      expect(screen.getByTestId("metric-availability").textContent).toMatch(/no edge nodes/i);
    });
    expect(screen.getByTestId("metric-receipt-status").textContent).toMatch(/no data/i);
    expect(screen.getByTestId("empty-activity")).toBeTruthy();
  });

  it("keeps the last good snapshot visible when a later refresh fails", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        nodes: [
          { node_id: "field-alpha", role: "field", label: "Field Alpha", status: "online", last_seen: new Date().toISOString(), ip_address: null },
        ],
      }))
      .mockResolvedValueOnce(jsonResponse({ packets: [currentPacket()] }))
      .mockRejectedValueOnce(new Error("node source unavailable"))
      .mockRejectedValueOnce(new Error("packet source unavailable"));
    vi.stubGlobal("fetch", fetchMock);

    render(<BrownFederalWorkspace />);
    await waitFor(() => {
      expect(screen.getByTestId("metric-availability").textContent).toContain("1 / 1");
    });

    fireEvent.click(screen.getByTestId("button-refresh"));

    await waitFor(() => {
      expect(screen.getByText(/displaying stale node status/i)).toBeTruthy();
    });
    expect(screen.getByText(/displaying stale activity data/i)).toBeTruthy();
    expect(screen.getByTestId("metric-availability").textContent).toContain("1 / 1");
    expect(screen.getByTestId("metric-receipt-status").textContent).toContain("100%");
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