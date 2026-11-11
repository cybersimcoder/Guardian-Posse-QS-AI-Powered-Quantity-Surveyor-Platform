import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/hub-auth-mode", () => ({
  hubAuth: { local: false, error: null },
}));

vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" }),
}));

afterEach(() => {
  cleanup();
  localStorage.removeItem("gp_token");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function loadComponent() {
  const module = await import("../PiTelemetry");
  return module.default;
}

function response(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    body: status === 200 ? null : undefined,
  };
}

describe("PiTelemetry source, freshness, and failures", () => {
  it("sends the verified API session on snapshots and stream and includes Edge nodes", async () => {
    localStorage.setItem("gp_token", "fixture-api-session");
    const requests = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/telemetry/nodes")) {
        return response(200, { nodes: [{
          node_id: "edge-session-test",
          role: "edge",
          label: "Mac Mini Session Test",
          status: "online",
          last_seen: new Date().toISOString(),
          ip_address: null,
        }] });
      }
      if (url.includes("/api/telemetry/packets")) return response(200, { packets: [] });
      return response(401);
    });
    vi.stubGlobal("fetch", requests);
    const Page = await loadComponent();
    render(<Page />);
    expect(await screen.findByText("Mac Mini Session Test")).toBeTruthy();
    expect(screen.getByTestId("telemetry-node-status-edge-session-test").textContent).toBe("online");
    for (const endpoint of ["/nodes", "/packets", "/stream"]) {
      const call = vi.mocked(fetch).mock.calls.find(([url]) => String(url).includes(`/api/telemetry${endpoint}`));
      expect(call).toBeDefined();
      expect(call?.[1]).toMatchObject({
        credentials: "include",
        headers: { Authorization: "Bearer fixture-api-session" },
      });
      expect(String(call?.[0])).not.toContain("fixture-api-session");
    }
  });

  it("distinguishes connection errors and HTTP permission failures from node state", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/telemetry/nodes")) return response(403);
      if (url.includes("/api/telemetry/packets")) return response(503);
      return response(401);
    }));
    const Page = await loadComponent();
    render(<Page />);

    await waitFor(() => expect(screen.getByTestId("telemetry-nodes-error").textContent).toMatch(/forbidden \(403\)/i));
    expect(screen.getByTestId("telemetry-packets-error").textContent).toMatch(/service error \(503\)/i);
    expect(screen.getByTestId("telemetry-node-count").textContent).toMatch(/unknown/i);
    expect(screen.getByTestId("telemetry-nodes-unknown")).toBeTruthy();
    expect((await screen.findByTestId("telemetry-stream-error")).textContent).toMatch(/authentication required \(401\)/i);
  });

  it("shows the API source, successful poll time, and per-node heartbeat freshness", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/telemetry/nodes")) {
        return response(200, { nodes: [{
          node_id: "field-test-1",
          role: "field",
          label: "Field Test Node",
          status: "online",
          last_seen: "2020-01-01T00:00:00.000Z",
          ip_address: null,
        }] });
      }
      if (url.includes("/api/telemetry/packets")) return response(200, { packets: [] });
      return response(401);
    }));
    const Page = await loadComponent();
    render(<Page />);

    expect(await screen.findByText("Field Test Node")).toBeTruthy();
    expect(screen.getByTestId("telemetry-freshness").textContent).toMatch(/authenticated Guardian QS telemetry API/i);
    expect(screen.getByTestId("telemetry-freshness").textContent).not.toMatch(/Never — node freshness unknown/);
    expect(screen.getByText("Telemetry API heartbeat")).toBeTruthy();
    expect(screen.getAllByText(/\d+h ago/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("telemetry-node-status-field-test-1").textContent).toBe("unknown");
    expect(screen.getByTestId("telemetry-node-count").textContent).toMatch(/0\/1 nodes online/);
  });

  it("surfaces fetch/network failures rather than silently rendering an empty fleet", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    const Page = await loadComponent();
    render(<Page />);

    expect((await screen.findByTestId("telemetry-nodes-error")).textContent).toMatch(/network or response error/i);
    expect(screen.getByTestId("telemetry-nodes-unknown")).toBeTruthy();
    expect((await screen.findByTestId("telemetry-stream-error")).textContent).toMatch(/network or response error/i);
  });

  it("expires an online server status when its heartbeat ages past the freshness window", async () => {
    vi.useFakeTimers();
    const now = new Date("2026-05-01T12:00:00.000Z");
    vi.setSystemTime(now);
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/telemetry/nodes")) {
        return response(200, { nodes: [{
          node_id: "freshness-clock-node",
          role: "field",
          label: "Freshness Clock Node",
          status: "online",
          last_seen: new Date(now.getTime() - 149_000).toISOString(),
          ip_address: null,
        }] });
      }
      if (url.includes("/api/telemetry/packets")) return response(200, { packets: [] });
      return { ok: true, status: 200, body: { getReader: () => ({ read: () => new Promise(() => {}) }) } };
    }));
    const Page = await loadComponent();
    render(<Page />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("telemetry-node-status-freshness-clock-node").textContent).toBe("online");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByTestId("telemetry-node-status-freshness-clock-node").textContent).toBe("unknown");
  });

  it("suppresses cached online status when the latest node snapshot fails", async () => {
    let failNextNodeRequest = false;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/telemetry/nodes")) {
        if (failNextNodeRequest) throw new TypeError("Failed to fetch");
        return response(200, { nodes: [{
          node_id: "cached-node",
          role: "field",
          label: "Cached Node",
          status: "online",
          last_seen: new Date(Date.now() - 1000).toISOString(),
          ip_address: null,
        }] });
      }
      if (url.includes("/api/telemetry/packets")) return response(200, { packets: [] });
      return response(401);
    }));
    const Page = await loadComponent();
    render(<Page />);

    expect(await screen.findByText("Cached Node")).toBeTruthy();
    expect(screen.getByTestId("telemetry-node-status-cached-node").textContent).toBe("online");
    failNextNodeRequest = true;
    fireEvent.click(screen.getByTestId("button-refresh-owner-telemetry"));

    expect(await screen.findByTestId("telemetry-nodes-error")).toBeTruthy();
    expect(screen.getByTestId("telemetry-node-count").textContent).toMatch(/unknown/i);
    expect(screen.getByTestId("telemetry-freshness").textContent).toMatch(/cached online states are suppressed as unknown/i);
    expect(screen.getByTestId("telemetry-nodes-unknown")).toBeTruthy();
  });
});