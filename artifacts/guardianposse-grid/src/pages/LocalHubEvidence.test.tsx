// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import LocalHubEvidence from "./LocalHubEvidence";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/", LOCAL_HUB_MODE: true }));

const payload = () => ({
  capturedAt: new Date().toISOString(),
  nucleus: {
    state: "available", totalNodes: 1, truncated: false,
    nodes: [{
      role: "encoder", active: true, heartbeatStatus: "recent", lastHeartbeatAt: new Date().toISOString(),
      sessionsTotal: 3, blocksTotal: 8, nodeId: "PRIVATE-NODE-ID",
      latestReceipt: {
        type: "signed", eventTs: new Date().toISOString(), verification: "verified",
        failedBlocksCount: 0, chainValid: false, compressionRatio: 2.3,
        hash: "PRIVATE-HASH",
      },
    }],
  },
  inference: {
    state: "available", total: 12,
    events: [
      { createdAt: new Date().toISOString(), kind: "rag", flagged: true, durationMs: 85, tokenCount: 40, fingerprint: "PRIVATE-FINGERPRINT" },
      { createdAt: new Date().toISOString(), kind: "relay-chat", flagged: false, durationMs: null, tokenCount: null },
    ],
  },
});

function response(status: number, body?: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: vi.fn().mockResolvedValue(body) } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("platform_token", "private-token");
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("local Hub evidence", () => {
  it("separates signed receipt verification from node-reported chain health and suppresses sensitive fields", async () => {
    vi.mocked(fetch).mockResolvedValue(response(200, payload()));
    const { container } = render(<LocalHubEvidence />);
    expect(await screen.findByText("Verified")).toBeTruthy();
    expect(screen.getByText("Chain: Reported invalid")).toBeTruthy();
    expect(screen.getByTestId("text-category-rag").textContent).toBe("1");
    expect(screen.getByTestId("text-inference-flagged").textContent).toBe("1");
    expect(container.textContent).not.toMatch(/PRIVATE-NODE-ID|PRIVATE-HASH|PRIVATE-FINGERPRINT|private-token/);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith("/api/platform/hub-evidence", expect.objectContaining({
      headers: { Authorization: "Bearer private-token" },
    }));
  });

  it("shows explicit absence rather than success for empty records", async () => {
    const empty = payload();
    empty.nucleus.nodes = [];
    empty.inference.events = [];
    empty.nucleus.totalNodes = 0;
    empty.inference.total = 0;
    vi.mocked(fetch).mockResolvedValue(response(200, empty));
    render(<LocalHubEvidence />);
    expect(await screen.findByTestId("status-nucleus-empty")).toBeTruthy();
    expect(screen.getByTestId("status-inference-empty")).toBeTruthy();
    expect(screen.queryByText("Verified")).toBeNull();
  });

  it("clears old evidence and token on 401, showing sign-in", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response(200, payload())).mockResolvedValueOnce(response(401));
    render(<LocalHubEvidence />);
    expect(await screen.findByText("Verified")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-refresh-evidence"));
    expect(await screen.findByText("Sign in required")).toBeTruthy();
    expect(screen.queryByText("Verified")).toBeNull();
    expect(localStorage.getItem("platform_token")).toBeNull();
  });

  it("does not conflate 403 access limits with unavailable source or transport errors", async () => {
    vi.mocked(fetch).mockResolvedValue(response(403));
    const view = render(<LocalHubEvidence />);
    expect(await screen.findByText("Access limited")).toBeTruthy();
    expect(localStorage.getItem("platform_token")).toBe("private-token");
    view.unmount();
    vi.mocked(fetch).mockRejectedValue(new Error("private raw error"));
    render(<LocalHubEvidence />);
    expect(await screen.findByText("Evidence unavailable")).toBeTruthy();
    expect(screen.queryByText("private raw error")).toBeNull();
  });

  it("marks an old captured snapshot stale even when fetched successfully, and can retry", async () => {
    const old = payload();
    old.capturedAt = new Date(Date.now() - 300_000).toISOString();
    vi.mocked(fetch).mockResolvedValueOnce(response(503)).mockResolvedValueOnce(response(200, old));
    render(<LocalHubEvidence />);
    expect(await screen.findByText("Evidence unavailable")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-retry-evidence"));
    await waitFor(() => expect(screen.getByTestId("status-evidence-freshness").textContent).toBe("Stale snapshot"));
  });

  it("keeps source unavailability distinct from an empty available response", async () => {
    const unavailable = payload();
    unavailable.nucleus.state = "unavailable";
    unavailable.inference.state = "unavailable";
    unavailable.nucleus.nodes = [];
    unavailable.inference.events = [];
    vi.mocked(fetch).mockResolvedValue(response(200, unavailable));
    render(<LocalHubEvidence />);
    expect(await screen.findByTestId("status-nucleus-unavailable")).toBeTruthy();
    expect(screen.getByTestId("status-inference-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("status-nucleus-empty")).toBeNull();
  });
});