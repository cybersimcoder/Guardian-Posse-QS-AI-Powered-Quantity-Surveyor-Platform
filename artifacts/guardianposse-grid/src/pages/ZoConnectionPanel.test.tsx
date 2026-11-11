// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), approve: vi.fn(), revoke: vi.fn(), local: { v: false } }));
vi.mock("@workspace/api-client-react", () => ({
  listZoConnections: api.list, getZoConnection: api.get, approveZoConnection: api.approve, revokeZoConnection: api.revoke,
}));
vi.mock("../lib/api", () => ({ get LOCAL_HUB_MODE() { return api.local.v; } }));
vi.mock("../lib/zo-cloud-connect.py?raw", () => ({ default: "# runner" }));
import { ZoConnectionPanel } from "./ZoConnectionPanel";

const ID = "11111111-2222-3333-4444-555555555555";
const conn = (o: Record<string, unknown> = {}) => ({
  id: ID, scope: "zo:synthetic-connection-check:read", status: "PENDING_APPROVAL", createdAt: "c", expiresAt: "e",
  approvedAt: null, revokedAt: null, lastCheckedAt: null, checkCount: 0,
  liveEvidenceAccess: false, providerIdentityVerified: false, productionReady: false, ...o,
});
const list = (v: string, connections: unknown[] = []) => ({ viewerSubject: v, connections, hasMore: false });
const getToken = () => Promise.resolve("tok");
const mount = (sub: string | null = "own", gt = getToken) => render(<ZoConnectionPanel getToken={gt} enabled={!!sub} ownerSubject={sub} />);

beforeEach(() => { cleanup(); vi.resetAllMocks(); api.local.v = false; });

describe("ZoConnectionPanel", () => {
  it("refuses in local hub mode without calls", () => {
    api.local.v = true; mount();
    expect(screen.getByTestId("zoc-local-hub")).toBeTruthy();
    expect(api.list).not.toHaveBeenCalled();
  });
  it("shows denied, mismatch and unavailable honestly", async () => {
    api.list.mockRejectedValueOnce({ status: 403 }); mount();
    await screen.findByTestId("zoc-denied");
    cleanup(); api.list.mockResolvedValueOnce(list("clerk:other", [conn()])); mount();
    await screen.findByTestId("zoc-mismatch");
    expect(screen.queryByTestId(`zoc-item-${ID}`)).toBeNull();
    cleanup(); api.list.mockRejectedValueOnce({ status: 503 }); mount();
    await screen.findByTestId("zoc-unavailable");
    expect(screen.queryByTestId("zoc-empty")).toBeNull();
  });
  it("looks up, requires acknowledgement, approves, reloads", async () => {
    api.list.mockResolvedValue(list("clerk:own")); api.get.mockResolvedValue(conn()); api.approve.mockResolvedValue(conn());
    mount(); await screen.findByTestId("zoc-id-input");
    fireEvent.change(screen.getByTestId("zoc-id-input"), { target: { value: `https://kojieai.com/x?zoConnection=${ID}` } });
    expect(api.get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("zoc-lookup"));
    await screen.findByTestId("zoc-pending");
    expect(api.get.mock.calls[0][0]).toBe(ID);
    expect((screen.getByTestId("zoc-approve") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("zoc-ack"));
    fireEvent.click(screen.getByTestId("zoc-approve"));
    await waitFor(() => expect(api.approve).toHaveBeenCalledWith(ID, { syntheticOnlyAcknowledged: true }, expect.objectContaining({ credentials: "include" })));
    expect(api.approve.mock.calls[0][2].headers.Authorization).toBe("Bearer tok");
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });
  it("rejects invalid ids without calls", async () => {
    api.list.mockResolvedValue(list("clerk:own")); mount(); await screen.findByTestId("zoc-id-input");
    fireEvent.change(screen.getByTestId("zoc-id-input"), { target: { value: "nope" } });
    fireEvent.click(screen.getByTestId("zoc-lookup"));
    await screen.findByTestId("zoc-id-error");
    expect(api.get).not.toHaveBeenCalled();
  });
  it("revokes own approval and reports unknown outcome", async () => {
    api.list.mockResolvedValue(list("clerk:own", [conn({ status: "APPROVED_AWAITING_CHECK" })]));
    api.revoke.mockRejectedValueOnce(new Error("network"));
    mount(); await screen.findByTestId(`zoc-item-${ID}`);
    fireEvent.click(screen.getByTestId(`zoc-revoke-${ID}`));
    expect((await screen.findByTestId("zoc-action-error")).textContent).toMatch(/may still have been recorded/);
    api.revoke.mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByTestId(`zoc-revoke-${ID}`));
    await waitFor(() => expect(api.revoke).toHaveBeenCalledWith(ID, expect.objectContaining({ credentials: "include" })));
  });
  it("drops a stale response after an account switch", async () => {
    let resolveOld!: (v: unknown) => void;
    api.list.mockReturnValueOnce(new Promise((r) => { resolveOld = r; })).mockResolvedValue(list("clerk:next"));
    const { rerender } = mount("own");
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(1));
    const signal = api.list.mock.calls[0][0].signal as AbortSignal;
    rerender(<ZoConnectionPanel getToken={getToken} enabled ownerSubject="next" />);
    await act(async () => { resolveOld(list("clerk:own", [conn()])); });
    await screen.findByTestId("zoc-empty");
    expect(signal.aborted).toBe(true);
    expect(screen.queryByTestId(`zoc-item-${ID}`)).toBeNull();
  });
  it("clears state on sign-out", async () => {
    api.list.mockResolvedValue(list("clerk:own", [conn()]));
    const { rerender } = mount("own"); await screen.findByTestId(`zoc-item-${ID}`);
    rerender(<ZoConnectionPanel getToken={getToken} enabled={false} ownerSubject={null} />);
    expect(screen.queryByTestId(`zoc-item-${ID}`)).toBeNull();
    expect(screen.getByTestId("zoc-signed-out")).toBeTruthy();
  });
});
