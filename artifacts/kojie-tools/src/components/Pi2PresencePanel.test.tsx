import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Pi2PresencePanel from "./Pi2PresencePanel";
import type { PiFleetSession } from "../lib/piFleetPresence";

const node = (extra: Record<string, unknown> = {}) => ({
  nodeId: "pentest-owner-alias", keyId: "public-key-a", role: "pentest", status: "online",
  ownerId: null, ownership: "legacy-unscoped", receiptHash: "a".repeat(64),
  lastIssuedAt: new Date(Date.now() - 2000).toISOString(),
  lastReceivedAt: new Date(Date.now() - 1000).toISOString(),
  lastVerifiedAt: new Date(Date.now() - 1000).toISOString(), ...extra,
});
const response = (nodes: unknown[], status = 200) => new Response(JSON.stringify({
  nodes, freshnessSeconds: 150, capturedAt: new Date().toISOString(),
}), { status, headers: { "Content-Type": "application/json" } });
const session = (identity = "account-a", ready = true): PiFleetSession => ({
  identity, ready, getToken: vi.fn(async () => `fixture-${identity}`),
});
const globalButton = () => screen.getByRole("button", { name: "Global operator inventory" });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear(); });

describe("Pentesting Pi presence scope and session isolation", () => {
  it("defaults to account scope and explicitly reads legacy reporting only in the server-gated global view", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async input =>
      response(String(input).endsWith("/global") ? [node()] : []));
    render(<Pi2PresencePanel apiBase="/api-server" session={session()} />);
    expect(await screen.findByText("No pentesting Pi visible to this account")).toBeTruthy();
    expect(fetcher.mock.calls).toHaveLength(1);
    expect(fetcher.mock.calls[0]![0]).toBe("/api-server/api/telemetry/signed-fleet/mine");
    expect(screen.queryByText("Pen Testing Pi2 not connected")).toBeNull();
    fireEvent.click(globalButton());
    expect(await screen.findByText("pentest-owner-alias")).toBeTruthy();
    expect(screen.getByText("Owner-unassigned")).toBeTruthy();
    expect(screen.getByText("Fresh signed reporting")).toBeTruthy();
    expect(screen.getByText(/does not assign it to your account/)).toBeTruthy();
    const [, init] = fetcher.mock.calls[1]!;
    expect(init?.method).toBe("GET");
    expect(init?.cache).toBe("no-store");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer fixture-account-a" });
    fireEvent.click(screen.getByRole("button", { name: "My fleet" }));
    expect(screen.queryByText("pentest-owner-alias")).toBeNull();
    expect(await screen.findByText("No pentesting Pi visible to this account")).toBeTruthy();
    expect(fetcher.mock.calls.every(([, options]) => options?.method === "GET")).toBe(true);
  });
  it.each([401, 403, 500])("never falls back to global inventory after an account read fails with %s", async status => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(response([], status));
    render(<Pi2PresencePanel apiBase="/api-server" session={session()} />);
    expect(await screen.findByText("Verified Pi2 presence unknown")).toBeTruthy();
    expect(fetcher.mock.calls).toHaveLength(1);
    expect(fetcher.mock.calls[0]![0]).toContain("/mine");
    expect(screen.queryByText("Pen Testing Pi2 not connected")).toBeNull();
  });
  it("reports denied global access without reclassifying or carrying account records into it", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async input =>
      String(input).endsWith("/mine") ? response([node()]) : response([], 403));
    render(<Pi2PresencePanel apiBase="" session={session()} />);
    expect(await screen.findByText("pentest-owner-alias")).toBeTruthy();
    fireEvent.click(globalButton());
    expect(screen.queryByText("pentest-owner-alias")).toBeNull();
    expect(await screen.findByText(/requires server-verified super-admin access/)).toBeTruthy();
    expect(screen.queryByText("Pen Testing Pi2 connected")).toBeNull();
  });
  it("lists multiple signed pentest aliases and does not identify an unclassified enrollment as the reporting device", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([
      node(), node({ nodeId: "second-pentest", keyId: "public-key-b" }),
      node({ nodeId: "enrollment-only", keyId: "public-key-c", role: null, status: "enrolled",
        lastIssuedAt: null, lastReceivedAt: null, lastVerifiedAt: null, receiptHash: null }),
    ]));
    render(<Pi2PresencePanel apiBase="" session={session()} />);
    expect(await screen.findByText("second-pentest")).toBeTruthy();
    expect(screen.getAllByText("Fresh signed reporting")).toHaveLength(2);
    expect(screen.getByText("Role not yet established by a signed receipt. This enrollment is not identified as a pentesting Pi.")).toBeTruthy();
    expect(screen.getByText(/Separate enrolled identities are not automatically the same physical device/)).toBeTruthy();
  });
  it("ignores a late global reply after returning to account scope, even if fetch ignores abort", async () => {
    let finish!: (value: Response) => void;
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(input => String(input).endsWith("/global")
      ? new Promise<Response>(resolve => { finish = resolve; }) : Promise.resolve(response([])));
    render(<Pi2PresencePanel apiBase="" session={session()} />);
    await screen.findByText("No pentesting Pi visible to this account");
    fireEvent.click(globalButton());
    await waitFor(() => expect(fetcher.mock.calls).toHaveLength(2));
    fireEvent.click(screen.getByRole("button", { name: "My fleet" }));
    await screen.findByText("No pentesting Pi visible to this account");
    await act(async () => finish(response([node({ nodeId: "late-global-device" })])));
    expect(screen.queryByText("late-global-device")).toBeNull();
  });
  it("clears global evidence on account change and starts the new account in My fleet", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async input =>
      response(String(input).endsWith("/global") ? [node()] : []));
    const view = render(<Pi2PresencePanel apiBase="" session={session()} />);
    await screen.findByText("No pentesting Pi visible to this account");
    fireEvent.click(globalButton());
    await screen.findByText("pentest-owner-alias");
    view.rerender(<Pi2PresencePanel apiBase="" session={session("account-b")} />);
    expect(screen.queryByText("pentest-owner-alias")).toBeNull();
    await screen.findByText("No pentesting Pi visible to this account");
    expect(fetcher.mock.calls.at(-1)![0]).toContain("/mine");
    expect(screen.getByRole("button", { name: "My fleet" }).getAttribute("aria-pressed")).toBe("true");
  });
  it("rejects a late old-account reply and clears all evidence on sign-out", async () => {
    let finish!: (value: Response) => void;
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(() =>
      new Promise<Response>(resolve => { finish = resolve; })).mockImplementation(async () => response([node()]));
    const view = render(<Pi2PresencePanel apiBase="" session={session()} />);
    await waitFor(() => expect(finish).toBeDefined());
    view.rerender(<Pi2PresencePanel apiBase="" session={session("account-b")} />);
    await screen.findByText("pentest-owner-alias");
    await act(async () => finish(response([node({ nodeId: "old-account-device" })])));
    expect(screen.queryByText("old-account-device")).toBeNull();
    view.rerender(<Pi2PresencePanel apiBase="" session={session("account-b", false)} />);
    expect(screen.queryByText("pentest-owner-alias")).toBeNull();
    expect(screen.getByText(/Sign in to your fleet account/)).toBeTruthy();
  });
  it("renders stale reporting without claiming physical disconnection", async () => {
    const stale = new Date(Date.now() - 200_000).toISOString();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([node({
      status: "stale", lastIssuedAt: stale, lastReceivedAt: stale, lastVerifiedAt: stale,
    })]));
    render(<Pi2PresencePanel apiBase="" session={session()} />);
    expect(await screen.findByText("Pentesting Pi reporting is stale")).toBeTruthy();
    expect(screen.getByText("Stale signed reporting; device connectivity unknown")).toBeTruthy();
    expect(screen.queryByText("Pen Testing Pi2 not connected")).toBeNull();
  });
  it("bounds a hanging read and rejects a response arriving after timeout", async () => {
    vi.useFakeTimers();
    let finish!: (value: Response) => void;
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise<Response>(resolve => { finish = resolve; }));
    render(<Pi2PresencePanel apiBase="" session={session()} />);
    await act(async () => {});
    expect(finish).toBeDefined();
    await act(async () => { vi.advanceTimersByTime(15_001); });
    expect(screen.getByText("Signed fleet request timed out. Presence is unknown.")).toBeTruthy();
    await act(async () => finish(response([node()])));
    expect(screen.queryByText("pentest-owner-alias")).toBeNull();
  });
  it("never retains data from a previous API base when the selected backend changes", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async input =>
      response(String(input).startsWith("/first") ? [node()] : []));
    const view = render(<Pi2PresencePanel apiBase="/first" session={session()} />);
    await screen.findByText("pentest-owner-alias");
    view.rerender(<Pi2PresencePanel apiBase="/second" session={session()} />);
    expect(screen.queryByText("pentest-owner-alias")).toBeNull();
    await screen.findByText("No pentesting Pi visible to this account");
    expect(fetcher.mock.calls.at(-1)![0]).toBe("/second/api/telemetry/signed-fleet/mine");
  });
  it("clears standalone cached presence when its stored session changes", async () => {
    localStorage.setItem("gp_token", "first-session-fixture");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, options) =>
      response((options?.headers as Record<string, string>)?.Authorization === "Bearer first-session-fixture" ? [node()] : []));
    render(<Pi2PresencePanel apiBase="" />);
    await screen.findByText("pentest-owner-alias");
    act(() => {
      localStorage.setItem("gp_token", "second-session-fixture");
      window.dispatchEvent(new Event("storage"));
    });
    expect(screen.queryByText("pentest-owner-alias")).toBeNull();
    await screen.findByText("No pentesting Pi visible to this account");
  });
});
