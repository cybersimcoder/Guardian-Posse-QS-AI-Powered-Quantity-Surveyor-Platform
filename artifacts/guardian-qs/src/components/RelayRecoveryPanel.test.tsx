import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RelayRecoveryPanel } from "./RelayRecoveryPanel";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
const status = { connected: false, persistence: { status: "recovered", reason: "Retained encrypted" },
  heartbeat: { state: "idle", lastAcknowledgedAt: null, reason: "Check required" } };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("explicit relay recovery", () => {
  it("requires approval and displays returned acknowledged state", async () => {
    const fetcher = vi.fn().mockImplementation(async (_url, init) => new Response(JSON.stringify(
      init?.method === "POST" ? { ...status, connected: true } : status), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    render(<RelayRecoveryPanel token="fixture" />);
    await screen.findByText("Encrypted persistence: recovered");
    const button = screen.getByRole("button", { name: "Recover existing connection" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(button);
    await screen.findByText("Recent acknowledged heartbeat");
    const post = fetcher.mock.calls.find(call => call[1]?.method === "POST");
    expect(JSON.parse(post![1].body)).toEqual({ approved: true });
    expect(post![0]).toBe("/api/vgs/spiderclaw-v2/relay/recover");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });
  it("isolates authorization errors without offering recovery", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 })));
    render(<RelayRecoveryPanel token="fixture" />);
    await screen.findByText(/requires administrator access/);
    expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(true);
  });
  it("clears connection evidence on logout", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(status))));
    const view = render(<RelayRecoveryPanel token="fixture" />);
    await screen.findByText("Encrypted persistence: recovered");
    view.rerender(<RelayRecoveryPanel token={null} />);
    await waitFor(() => expect(screen.queryByText("Encrypted persistence: recovered")).toBeNull());
  });
});
