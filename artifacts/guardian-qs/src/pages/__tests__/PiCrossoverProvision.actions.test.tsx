import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PiCrossoverProvision from "../PiCrossoverProvision";

vi.mock("@/lib/api", () => ({
  getApiBase: () => "/api-server",
  apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer test-session" }),
}));
vi.mock("@/components/ClusterAdminReport", () => ({ ClusterAdminReport: () => null }));

const request = vi.fn();
beforeEach(() => {
  request.mockReset();
  vi.stubGlobal("fetch", request);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const openStep = (n: number) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`Step ${n} —`) }));
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("Add a Pi operational steps", () => {
  it("preserves all seven step panels and real operational links", () => {
    render(<PiCrossoverProvision />);
    expect(screen.getByRole("heading", { name: "Add a Pi — Direct Provisioning" })).toBeTruthy();
    for (let n = 1; n <= 7; n++) {
      openStep(n);
      expect(screen.getByRole("button", { name: new RegExp(`Step ${n} —`) })).toBeTruthy();
    }
    expect(screen.getAllByRole("link", { name: "Guardian Posse Hub" }).every(a => a.getAttribute("href") === "/kojie")).toBe(true);
    expect(screen.getByRole("button", { name: "Mark complete" })).toHaveProperty("disabled", true);
    expect(request).not.toHaveBeenCalled();
  });

  it("sends an authenticated absolute-path connectivity request and advances only on success", async () => {
    request.mockResolvedValue(response({ reachable: true, latencyMs: 8 }));
    render(<PiCrossoverProvision />);
    openStep(4);
    fireEvent.click(screen.getByRole("button", { name: "Detect Pi at 10.0.0.1" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Step 4 —.*Done/ })).toBeTruthy());
    expect(request).toHaveBeenCalledWith("/api-server/api/c2edge/ping?target=10.0.0.1",
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer test-session" }) }));
    expect(screen.getByRole("button", { name: "Bundle installed → continue" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Pi IP"), { target: { value: "10.0.0.5" } });
    expect(screen.getByRole("button", { name: /Step 4 —/ }).textContent).not.toContain("Done");
  });

  it("does not credit an HTTP denial even when its JSON claims success", async () => {
    request.mockImplementation(async () => response({ reachable: true, ok: true, crtaTag: "not-authority", error: "Denied" }, 403));
    render(<PiCrossoverProvision />);
    openStep(4);
    fireEvent.click(screen.getByRole("button", { name: "Detect Pi at 10.0.0.1" }));
    expect(await screen.findByText(/Fail: Denied/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Step 4 —/ }).textContent).not.toContain("Done");
    openStep(6);
    fireEvent.click(screen.getByRole("button", { name: "Run ARCS Certification" }));
    expect(await screen.findByText(/Fail: Certification failed: Denied/)).toBeTruthy();
    expect(request.mock.calls.some(([url]) => String(url).endsWith("/pi/register"))).toBe(false);
  });

  it("registers only after a successful metadata receipt, and reports registry failure honestly", async () => {
    request.mockImplementation(async (url: string) => url.endsWith("/arcs/certify")
      ? response({ ok: true, crtaTag: "fixture-metadata-receipt" })
      : response({ ok: false, error: "Registry unavailable" }, 503));
    render(<PiCrossoverProvision />);
    openStep(6);
    fireEvent.click(screen.getByRole("button", { name: "Run ARCS Certification" }));
    expect(await screen.findByText(/Fail: Pi registration was not confirmed: Registry unavailable/)).toBeTruthy();
    expect(request).toHaveBeenCalledWith("/api-server/api/arcs/certify", expect.objectContaining({
      method: "POST", body: expect.stringContaining('"nodeId":"pi-direct-001"'),
    }));
    expect(request).toHaveBeenCalledWith("/api-server/api/pi/register", expect.objectContaining({
      method: "POST", body: expect.stringContaining('"arcsId":"fixture-metadata-receipt"'),
    }));
    expect(screen.getByRole("button", { name: "Mark complete" })).toHaveProperty("disabled", true);
  });

  it("shows confirmed registration without promoting it to device readiness and clears it for a changed node", async () => {
    request.mockResolvedValue(response({ ok: true, registered: true }));
    render(<PiCrossoverProvision />);
    openStep(7);
    fireEvent.click(screen.getByRole("button", { name: "Register Pi with Live Dashboard" }));
    expect(await screen.findByText(/Pass: Pi registry entry saved/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("not signed device identity or production readiness");
    fireEvent.change(screen.getByLabelText("Node ID"), { target: { value: "different-node" } });
    expect(screen.queryByText(/Pass: Pi registry entry saved/)).toBeNull();
    expect(screen.getByRole("button", { name: "Mark complete" })).toHaveProperty("disabled", true);
  });
});
