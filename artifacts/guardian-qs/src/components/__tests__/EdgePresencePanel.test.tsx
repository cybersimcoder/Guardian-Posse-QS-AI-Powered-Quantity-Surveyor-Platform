import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EdgePresencePanel, edgePresence, parseEdgeNodes } from "../EdgePresencePanel";

let currentAccount = { userId: "account-a", userEmail: "a@example.test", isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" as const };
vi.mock("@/lib/authContext", () => ({
  useAuth: () => currentAccount,
}));
vi.mock("@/lib/hub-auth-mode", () => ({
  hubAuth: { local: true, error: null },
}));

const reply = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

afterEach(() => {
  cleanup();
  localStorage.removeItem("gp_token");
  localStorage.removeItem("platform_token");
  currentAccount = { userId: "account-a", userEmail: "a@example.test", isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" };
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Mac Mini Edge presence", () => {
  it("shows absent when telemetry has no role=edge rows, even if the hub is online", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(200, {
      nodes: [{ node_id: "hub-server", role: "hub", status: "online", last_seen: new Date().toISOString() }],
    })));
    render(<EdgePresencePanel />);
    expect((await screen.findByTestId("status-edge-presence")).textContent).toMatch(/Edge absent from this Hub/);
    expect(screen.queryByTestId("edge-node-hub-server")).toBeNull();
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(expect.stringContaining("/api/telemetry/nodes"),
      expect.objectContaining({ credentials: "include", cache: "no-store" }));
    const note = screen.getByTestId("note-hak5-readiness").textContent ?? "";
    expect(note).toMatch(/SharkJack plugged into Mac Mini C2 Edge is not auto-collected/);
    expect(note).toMatch(/LAN Turtle plugged into Pi2 is not auto-captured or uploaded/);
    expect(note).toMatch(/disables SCP host verification/);
    expect(note).toMatch(/metadata POST does not retain loot bytes/);
    expect(note).toMatch(/verified signed Pi2 campaign evidence route is distinct/);
    expect(note).toMatch(/host-specific capture and byte-retention check/);
  });

  it("shows stale with the node ID and actual heartbeat for an expired beacon", async () => {
    const seen = new Date(Date.now() - 151_000).toISOString();
    vi.stubGlobal("fetch", vi.fn(async () => reply(200, {
      nodes: [{ node_id: "mac-mini-c2", role: "edge", label: "Mac Mini C2", status: "online", last_seen: seen }],
    })));
    render(<EdgePresencePanel />);
    expect((await screen.findByTestId("status-edge-presence")).textContent).toMatch(/No fresh Edge heartbeat/);
    expect(screen.getByTestId("text-edge-node-id-mac-mini-c2").textContent).toContain("mac-mini-c2");
    expect(screen.getByTestId("text-edge-heartbeat-mac-mini-c2").textContent).not.toContain("not observed");
  });

  it("sends the platform Hub bearer token while preserving cookie authentication", async () => {
    localStorage.setItem("platform_token", "local-platform-session");
    const request = vi.fn(async () => reply(200, { nodes: [] }));
    vi.stubGlobal("fetch", request);
    render(<EdgePresencePanel />);
    await screen.findByTestId("status-edge-presence");
    expect(request).toHaveBeenCalledWith(expect.stringContaining("/api/telemetry/nodes"),
      expect.objectContaining({
        credentials: "include",
        cache: "no-store",
        headers: expect.objectContaining({ Authorization: "Bearer local-platform-session" }),
      }));
  });

  it("accepts only a fresh, online edge node, not a fresh offline edge or field node", async () => {
    const now = Date.now();
    const nodes = parseEdgeNodes({ nodes: [
      { node_id: "pi-one", role: "field", status: "online", last_seen: new Date(now).toISOString() },
      { node_id: "mac-mini-c2", role: "edge", status: "online", last_seen: new Date(now - 149_000).toISOString() },
      { node_id: "offline-edge", role: "edge", status: "offline", last_seen: new Date(now).toISOString() },
    ] });
    expect(nodes).toHaveLength(2);
    expect(edgePresence(nodes[0], now)).toBe("present");
    expect(edgePresence(nodes[0], now + 2_000)).toBe("stale");
    expect(edgePresence(nodes[1], now)).toBe("stale");
    vi.stubGlobal("fetch", vi.fn(async () => reply(200, { nodes: [
      { node_id: "mac-mini-c2", role: "edge", status: "online", last_seen: new Date().toISOString() },
    ] })));
    render(<EdgePresencePanel />);
    expect((await screen.findByTestId("status-edge-presence")).textContent).toMatch(/Recently reporting/);
    expect(screen.getByTestId("text-edge-node-id-mac-mini-c2")).toBeTruthy();
  });

  it("shows error instead of absence or cached presence, and retries", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(reply(403, {}))
      .mockResolvedValueOnce(reply(200, { nodes: [] }));
    vi.stubGlobal("fetch", request);
    render(<EdgePresencePanel />);
    expect((await screen.findByTestId("status-edge-error")).textContent).toMatch(/HTTP 403/);
    expect(screen.queryByTestId("status-edge-presence")).toBeNull();
    fireEvent.click(screen.getByTestId("button-refresh-edge"));
    await waitFor(() => expect(screen.getByTestId("status-edge-presence").textContent).toMatch(/Edge absent/));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("clears old account rows immediately on switch and does not show them after the new request errors", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(reply(200, { nodes: [
        { node_id: "private-edge-a", role: "edge", status: "online", last_seen: new Date().toISOString() },
      ] }))
      .mockResolvedValueOnce(reply(403, {}));
    vi.stubGlobal("fetch", request);
    const view = render(<EdgePresencePanel />);
    expect(await screen.findByTestId("edge-node-private-edge-a")).toBeTruthy();
    currentAccount = { ...currentAccount, userId: "account-b", userEmail: "b@example.test" };
    view.rerender(<EdgePresencePanel />);
    expect(screen.queryByTestId("edge-node-private-edge-a")).toBeNull();
    expect((await screen.findByTestId("status-edge-error")).textContent).toMatch(/HTTP 403/);
    expect(screen.queryByTestId("status-edge-presence")).toBeNull();
  });

  it("ignores a late response from a previous account", async () => {
    let resolveOld!: (value: ReturnType<typeof reply>) => void;
    const request = vi.fn()
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
      .mockResolvedValueOnce(reply(200, { nodes: [] }));
    vi.stubGlobal("fetch", request);
    const view = render(<EdgePresencePanel />);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    currentAccount = { ...currentAccount, userId: "account-b", userEmail: "b@example.test" };
    view.rerender(<EdgePresencePanel />);
    await waitFor(() => expect(screen.getByTestId("status-edge-presence").textContent).toMatch(/Edge absent/));
    resolveOld(reply(200, { nodes: [
      { node_id: "private-edge-a", role: "edge", status: "online", last_seen: new Date().toISOString() },
    ] }));
    await waitFor(() => expect(screen.queryByTestId("edge-node-private-edge-a")).toBeNull());
    expect(screen.getByTestId("status-edge-presence").textContent).toMatch(/Edge absent/);
  });

  it("does not query the new account with the previous account's stored Hub token", async () => {
    localStorage.setItem("platform_token", "account-a-token");
    const request = vi.fn(async () => reply(200, { nodes: [
      { node_id: "private-edge-a", role: "edge", status: "online", last_seen: new Date().toISOString() },
    ] }));
    vi.stubGlobal("fetch", request);
    const view = render(<EdgePresencePanel />);
    await screen.findByTestId("edge-node-private-edge-a");
    currentAccount = { ...currentAccount, userId: "account-b", userEmail: "b@example.test" };
    view.rerender(<EdgePresencePanel />);
    expect(screen.queryByTestId("edge-node-private-edge-a")).toBeNull();
    expect(screen.getByTestId("status-edge-error").textContent).toMatch(/fresh Hub token after account changes/);
    expect(request).toHaveBeenCalledTimes(1);
    localStorage.setItem("platform_token", "account-b-token");
    request.mockResolvedValueOnce(reply(200, { nodes: [] }));
    view.rerender(<EdgePresencePanel />);
    await waitFor(() => expect(screen.getByTestId("status-edge-presence").textContent).toMatch(/Edge absent/));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("issues a one-time ticket for the exact node ID, copies once, and hides the credential", async () => {
    localStorage.setItem("platform_token", "hub-session");
    const request = vi.fn(async (url: string, _options?: RequestInit) => url.endsWith("/pairing-tickets")
      ? reply(200, { pairingCredential: "single-use-secret", expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() })
      : reply(200, { nodes: [] }));
    vi.stubGlobal("fetch", request);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    render(<EdgePresencePanel />);
    fireEvent.change(screen.getByTestId("input-edge-pairing-node-id"), { target: { value: "mac-mini-c2" } });
    fireEvent.click(screen.getByTestId("button-create-edge-pairing"));
    expect((await screen.findByTestId("text-edge-pairing-credential")).textContent).toBe("single-use-secret");
    const [, options] = request.mock.calls.find(([url]) => url.endsWith("/pairing-tickets"))!;
    expect(options).toBeDefined();
    expect(options!.method).toBe("POST");
    expect(options!.credentials).toBe("include");
    expect(options!.headers).toEqual(expect.objectContaining({ Authorization: "Bearer hub-session", "Content-Type": "application/json" }));
    expect(JSON.parse(options!.body as string)).toEqual({ nodeId: "mac-mini-c2" });
    expect(localStorage.getItem("platform_token")).toBe("hub-session");
    fireEvent.click(screen.getByTestId("button-copy-edge-pairing"));
    await waitFor(() => expect(screen.queryByTestId("text-edge-pairing-credential")).toBeNull());
    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText).toHaveBeenCalledWith("single-use-secret");
    expect(screen.getByTestId("status-edge-pairing-message").textContent).toMatch(/copied and hidden/);
  });

  it("shows a denied pairing request without retaining or revealing a credential", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/pairing-tickets")
      ? reply(403, { pairingCredential: "must-never-display" })
      : reply(200, { nodes: [] })));
    render(<EdgePresencePanel />);
    fireEvent.change(screen.getByTestId("input-edge-pairing-node-id"), { target: { value: "mac-mini-c2" } });
    fireEvent.click(screen.getByTestId("button-create-edge-pairing"));
    expect((await screen.findByTestId("status-edge-pairing-error")).textContent).toMatch(/Pairing denied \(HTTP 403\)/);
    expect(screen.queryByText("must-never-display")).toBeNull();
    expect(screen.queryByTestId("text-edge-pairing-credential")).toBeNull();
  });

  it("clears the secret after five minutes even if the Hub advertises a later expiry", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/pairing-tickets")
      ? reply(200, { pairingCredential: "expires-client-side", expiresAt: new Date(Date.now() + 600_000).toISOString() })
      : reply(200, { nodes: [] })));
    render(<EdgePresencePanel />);
    await screen.findByTestId("status-edge-presence");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.change(screen.getByTestId("input-edge-pairing-node-id"), { target: { value: "mac-mini-c2" } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("button-create-edge-pairing"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("text-edge-pairing-credential").textContent).toBe("expires-client-side");
    await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
    expect(screen.queryByTestId("text-edge-pairing-credential")).toBeNull();
    expect(screen.getByTestId("status-edge-pairing-message").textContent).toMatch(/expired/);
  });

  it("never replays an old account's pairing credential after an account switch", async () => {
    let resolveOld!: (value: ReturnType<typeof reply>) => void;
    const request = vi.fn((url: string) => url.endsWith("/pairing-tickets")
      ? new Promise(resolve => { resolveOld = resolve; })
      : Promise.resolve(reply(200, { nodes: [] })));
    vi.stubGlobal("fetch", request);
    const view = render(<EdgePresencePanel />);
    fireEvent.change(screen.getByTestId("input-edge-pairing-node-id"), { target: { value: "private-edge-a" } });
    fireEvent.click(screen.getByTestId("button-create-edge-pairing"));
    await waitFor(() => expect(request).toHaveBeenCalledWith(expect.stringContaining("/pairing-tickets"), expect.anything()));
    currentAccount = { ...currentAccount, userId: "account-b", userEmail: "b@example.test" };
    view.rerender(<EdgePresencePanel />);
    resolveOld(reply(200, { pairingCredential: "account-a-secret", expiresAt: new Date(Date.now() + 300_000).toISOString() }));
    await waitFor(() => expect(screen.getByTestId("input-edge-pairing-node-id")).toHaveProperty("value", ""));
    expect(screen.queryByText("account-a-secret")).toBeNull();
    expect(screen.queryByTestId("status-edge-pairing-credential")).toBeNull();
  });
});