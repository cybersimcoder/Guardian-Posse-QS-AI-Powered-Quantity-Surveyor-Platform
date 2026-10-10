import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LocalLanDiscoveryPanel, parseLocalDiscovery } from "../LocalLanDiscoveryPanel";
import { getApiBase } from "@/lib/api";
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { local: true, error: null } }));

let account = { userId: "local-a", isSignedIn: true, apiSessionStatus: "ready" };
vi.mock("@/lib/authContext", () => ({ useAuth: () => account }));
const snapshot = () => ({
  source: "macos_neighbor_cache", capturedAt: new Date().toISOString(), registration: "not_performed",
  interfaces: [{ name: "en5", address: "10.0.0.1", netmask: "255.255.255.0" }],
  neighbors: [{ ip: "10.0.0.3", mac: "b8:27:eb:01:02:03", interface: "en5",
    hardwareHint: "possible_raspberry_pi", identity: "unverified", reachability: "unknown" }],
});
const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.removeItem("platform_token"); account = { userId: "local-a", isSignedIn: true, apiSessionStatus: "ready" }; });

describe("local discovery-to-registration view", () => {
  it("automatically reads observations but never probes or enrolls in the background", async () => {
    localStorage.setItem("platform_token", "fixture-local-token");
    const request = vi.fn(async () => reply(200, snapshot()));
    vi.stubGlobal("fetch", request);
    render(<LocalLanDiscoveryPanel />);
    expect(await screen.findByText(/10.0.0.3 · b8:27/)).toBeTruthy();
    expect(screen.getByText(/Observed \/ identity unverified/)).toBeTruthy();
    expect(screen.getByText(/Pi1\/Pi2 role unknown/)).toBeTruthy();
    expect((screen.getByLabelText("Network interface") as HTMLSelectElement).value).toBe("");
    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith(`${getApiBase()}/api/telemetry/lan-discovery`,
      expect.objectContaining({ credentials: "include", cache: "no-store", headers: expect.objectContaining({ Authorization: "Bearer fixture-local-token" }) }));
  });

  it("requires explicit target selection and consumes a connection as unverified, not enrollment", async () => {
    const request = vi.fn(async (url: string, options?: RequestInit) => url.endsWith("/probe")
      ? reply(200, { ...JSON.parse(options!.body as string), result: "tcp_connected", checkedAt: new Date().toISOString(), identity: "unverified", registration: "not_performed" })
      : reply(200, snapshot()));
    vi.stubGlobal("fetch", request);
    render(<LocalLanDiscoveryPanel />);
    expect(await screen.findByText(/10.0.0.3 · b8:27/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Check selected service" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Select for service check" }));
    fireEvent.click(screen.getByRole("button", { name: "Check selected service" }));
    expect((await screen.findByRole("status")).textContent).toContain("enrollment remain unverified");
    const [, options] = request.mock.calls.find(([url]) => url.endsWith("/probe"))!;
    expect(JSON.parse(options!.body as string)).toEqual({ interface: "en5", ip: "10.0.0.3", port: 8080 });
    expect(request.mock.calls.some(([url]) => /enroll|pairing-tickets/.test(url))).toBe(false);
  });

  it("shows capability failure rather than an empty LAN and can refresh after recovery", async () => {
    const request = vi.fn().mockResolvedValueOnce(reply(200, snapshot())).mockResolvedValueOnce(reply(409, {}));
    vi.stubGlobal("fetch", request);
    render(<LocalLanDiscoveryPanel />);
    await screen.findByText(/10.0.0.3 · b8:27/);
    fireEvent.click(screen.getByRole("button", { name: "Refresh discovery" }));
    expect((await screen.findByRole("alert")).textContent).toContain("installed Mac Hub");
    expect(screen.queryByText(/10.0.0.3 · b8:27/)).toBeNull();
    expect(screen.queryByText(/No neighbors observed/)).toBeNull();
  });

  it("clears owner observations immediately and ignores late responses", async () => {
    let release!: (value: ReturnType<typeof reply>) => void;
    const request = vi.fn().mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
      .mockResolvedValueOnce(reply(200, { ...snapshot(), neighbors: [] }));
    vi.stubGlobal("fetch", request);
    const view = render(<LocalLanDiscoveryPanel />);
    account = { ...account, userId: "local-b" };
    view.rerender(<LocalLanDiscoveryPanel />);
    await screen.findByText(/No neighbors observed/);
    release(reply(200, snapshot()));
    await waitFor(() => expect(screen.queryByText(/10.0.0.3 · b8:27/)).toBeNull());
  });

  it("refuses simulated data and keeps registration separate from TLS and LAN reachability", () => {
    expect(() => parseLocalDiscovery({ ...snapshot(), source: "simulation" })).toThrow();
    expect(() => parseLocalDiscovery({ ...snapshot(), neighbors: [{ ...snapshot().neighbors[0], identity: "trusted" }] })).toThrow();
    account.isSignedIn = false;
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    render(<LocalLanDiscoveryPanel />);
    expect(screen.getByText(/secure LAN pairing is blocked/)).toBeTruthy();
    expect(screen.getByText(/Keep Sovereign Pi1, pentesting Pi2/)).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
});