import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import FleetOpsPanel from "../FleetOpsPanel";

const { hubFetch } = vi.hoisted(() => ({ hubFetch: vi.fn() }));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: null }) }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/" }));
vi.mock("@/lib/authContext", () => ({ isOfflineMode: true }));
vi.mock("@/lib/hubToken", () => ({ hubFetch }));
vi.mock("@/components/ClusterAdminReport", () => ({ ClusterAdminReport: () => null }));

function card(name: string) {
  return within(screen.getByRole("heading", { name }).closest(".rounded-xl") as HTMLElement);
}
function reply(body: object) {
  hubFetch.mockResolvedValue(new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } }));
}
beforeEach(() => { hubFetch.mockReset(); });
afterEach(cleanup);

describe("fleet fixtures cannot become hardware acceptance", () => {
  it("labels the page and every card as simulation before evaluation", () => {
    render(<FleetOpsPanel />);
    expect(screen.getByText(/SIMULATION ONLY/)).toBeTruthy();
    expect(screen.getAllByText("SIMULATED")).toHaveLength(10);
    expect(screen.queryByText("PASS")).toBeNull();
  });
  it("shows a blocked governance decision despite successful HTTP processing", async () => {
    reply({ ok: true, gp: "GP-#2047", receipt: "FSOG-CR", gatePass: false, deviatingCount: 3 });
    render(<FleetOpsPanel />);
    const c = card("Fleet Governance Gate");
    fireEvent.click(c.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => expect(c.getByText("BLOCKED")).toBeTruthy());
    expect(c.getByText(/Fixture gate: BLOCKED — 3/)).toBeTruthy();
    expect(c.queryByText("PASS")).toBeNull();
    expect(c.getByText(/Hardware and production NOT VERIFIED/)).toBeTruthy();
  });
  it("matching firmware fixture hashes are evaluated, not hardware-attested", async () => {
    reply({ ok: true, gp: "GP-#2046", receipt: "FSOF-CR", allPass: true });
    render(<FleetOpsPanel />);
    const c = card("Fleet Firmware Attestation");
    fireEvent.click(c.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => expect(c.getByText("EVALUATED")).toBeTruthy());
    expect(c.getByText(/Firmware fixture: ALL MATCH/)).toBeTruthy();
    expect(c.queryByText("PASS")).toBeNull();
  });
  it("egress denial is not reported as installed firewall enforcement", async () => {
    reply({ ok: true, gp: "GP-#2048", receipt: "FSOE-CR", blockedCount: 1 });
    render(<FleetOpsPanel />);
    const c = card("Fleet Egress Control");
    fireEvent.click(c.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => expect(c.getByText("BLOCKED")).toBeTruthy());
    expect(c.getByText(/does not install or enforce/)).toBeTruthy();
    expect(c.getByText(/Fixture destinations denied/)).toBeTruthy();
  });
  it("never calls a SHA-384 simulation tag an executed quantum seal", async () => {
    reply({ ok: true, gp: "GP-#2049", receipt: "FSOQ-CR", pqTag: "fixture-tag" });
    render(<FleetOpsPanel />);
    const c = card("Fleet Quantum Seal");
    fireEvent.click(c.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => expect(c.getByText(/SHA-384 simulation tag \(not ML-KEM\)/)).toBeTruthy());
    expect(c.queryByText(/PQ seal:/)).toBeNull();
  });
  it("rejects a successful HTTP response with the wrong operation identity", async () => {
    reply({ ok: true, gp: "GP-#2046", receipt: "FSOF-CR", gatePass: true });
    render(<FleetOpsPanel />);
    const c = card("Fleet Governance Gate");
    fireEvent.click(c.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => expect(c.getByText("FAIL")).toBeTruthy());
    expect(c.queryByText("EVALUATED")).toBeNull();
  });
});