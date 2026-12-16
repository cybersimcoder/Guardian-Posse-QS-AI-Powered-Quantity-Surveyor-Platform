// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NativeHubLogsPanel } from "./NativeHubLogsPanel";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer fixture" }) }));
const session = vi.hoisted(() => ({ source: "platform" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ userEmail: "local@example.test", userId: "fixture", authSource: session.source, apiSessionStatus: "ready" }) }));
const result = { directory: "/fixture/.nucleus/logs", files: [
  { name: "api-server.log", bytes: 20, modifiedAt: "2026-11-11T12:00:00Z" },
  { name: "guardian-qs.log", bytes: 10, modifiedAt: "2026-11-11T12:00:00Z" },
], selectedFile: "api-server.log", content: "Retained native log", fileAvailable: true,
  truncated: true, checkedAt: "2026-11-11T12:01:00Z", limitation: "Read-only; no service changes." };
const clients: QueryClient[] = [];
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><NativeHubLogsPanel /></QueryClientProvider>);
}
beforeEach(() => { session.source = "platform"; });
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.unstubAllGlobals(); });
describe("offline native Hub logs", () => {
  it("does not request installed-computer logs from a hosted Clerk session", () => {
    session.source = "clerk";
    const request = vi.fn(); vi.stubGlobal("fetch", request); show();
    expect(screen.getByText(/This hosted session does not request local log files/)).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
  it("provides a landing link to the dedicated native view rather than the cloud log search", () => {
    const source = readFileSync("src/pages/hub.tsx", "utf8");
    expect(source).toContain('href={resolveHubUrl("/log-agg?view=native")} data-testid="link-hub-logs"');
    expect(source).toContain(">Hub Logs</a>");
    const page = readFileSync("src/pages/LogAggPage.tsx", "utf8");
    expect(page).toContain('new URLSearchParams(window.location.search).get("view")');
    expect(page).toContain('if (view === "native") return <NativeHubLogsPanel />');
    expect(page).toContain('if (view === "advanced") return <AggregatedLogPage />');
  });
  it("shows the actual location and bounded raw text using only local requests", async () => {
    const request = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(result)));
    vi.stubGlobal("fetch", request);
    show();
    expect(await screen.findByText("Retained native log")).toBeTruthy();
    expect(screen.getByText("/fixture/.nucleus/logs")).toBeTruthy();
    expect(screen.getByText(/up to 200 lines/)).toBeTruthy();
    expect(request.mock.calls[0][0]).toBe("/api/local/hub-logs?file=api-server.log");
    expect(request.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
    expect(screen.getByRole("checkbox").getAttribute("checked")).toBeNull();
  });
  it("changes the selected file and shows fresh content rather than the previous tail", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async input => {
      const selectedFile = new URL(String(input), "http://local.test").searchParams.get("file")!;
      return new Response(JSON.stringify({ ...result, selectedFile, content: selectedFile === "api-server.log" ? "API output" : "Frontend output" }));
    }));
    show();
    expect(await screen.findByText("API output")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Log file" }), { target: { value: "guardian-qs.log" } });
    expect(await screen.findByText("Frontend output")).toBeTruthy();
    expect(screen.queryByText("API output")).toBeNull();
  });
  it("explains hosted denial and does not fall back to cloud log collection", async () => {
    const request = vi.fn(async () => new Response("{}", { status: 403 }));
    vi.stubGlobal("fetch", request);
    show();
    expect((await screen.findByRole("alert")).textContent).toContain("installed Hub computer");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Native log content")).toBeNull();
  });
  it("states missing logs honestly and offers refresh without starting services", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...result, files: [], content: "", fileAvailable: false }))));
    show();
    expect(await screen.findByText(/No readable file was found/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh logs" })).toBeTruthy();
    expect(screen.getByText(/has not started or restarted anything/)).toBeTruthy();
  });
  it("exposes audit failures and unsigned receipt gaps without declaring compliance", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...result, auditCollection: {
      scope: "current-api-process", startedAt: result.checkedAt, attempted: 5, committed: 4, failed: 1,
      pending: 0, unsigned: 2, unsignedReceipts: 3, lastCommittedAt: result.checkedAt, lastFailureAt: result.checkedAt,
      state: "attention-required", limitation: "Counters reset on process restart.",
    } }))));
    show();
    expect(await screen.findByRole("region", { name: "CMMC audit collection" })).toBeTruthy();
    expect(screen.getByText("Failed / unconfirmed deliveries")).toBeTruthy();
    expect(screen.getByText("Unsigned AUR receipts")).toBeTruthy();
    expect(screen.getByText(/Successful later writes do not clear earlier failures/)).toBeTruthy();
    expect(screen.getByText(/not a MET determination/)).toBeTruthy();
    expect(screen.getByText("minimum one year")).toBeTruthy();
  });
  it("warns on capture-stage gaps even when no delivery was attempted", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...result, auditCollection: {
      scope: "current-api-process", startedAt: result.checkedAt, attempted: 0, committed: 0, failed: 0,
      pending: 0, unsigned: 0, unsignedReceipts: 0, lastCommittedAt: null, lastFailureAt: result.checkedAt,
      capture: { started: 1, capacity: 1 }, state: "attention-required",
      limitation: "Journal readback: unavailable; terminal pending unknown. No replay or activation.",
    } }))));
    show();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText(/HTTP capture starts: 1/)).toBeTruthy();
    expect(screen.getByText(/capacity: 1/)).toBeTruthy();
    expect(screen.getByText(/Journal readback: unavailable/)).toBeTruthy();
  });
});
