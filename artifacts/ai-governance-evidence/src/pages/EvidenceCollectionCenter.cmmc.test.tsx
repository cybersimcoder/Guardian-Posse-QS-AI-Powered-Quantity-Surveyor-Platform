import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Router, useSearch } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { readFileSync } from "node:fs";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
import { SavedCmmcDocuments } from "./EvidenceCollectionCenter";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const list = [
  { id: "ws-ssp", title: "Sys SSP", reportType: "SSP", approvalState: "DRAFT", documentInput: { collaborationVersion: 1 } },
  { id: "ws-other", title: "Generic", reportType: "SAR", documentInput: {} },
];

describe("saved CMMC documents", () => {
  for (const base of ["", "/ai-governance-evidence"]) {
    it(`keeps Report Studio navigation inside the ${base || "root"} app mount`, async () => {
      const location = memoryLocation({ path: `${base}/evidence-collection-center`, record: true });
      const fetchFixture = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
      vi.stubGlobal("fetch", fetchFixture);
      render(
        <Router base={base} hook={location.hook}>
          <SavedCmmcDocuments />
          <Route path="/report-studio"><p>Synthetic Report Studio destination</p></Route>
        </Router>,
      );
      await screen.findByText(/No saved CMMC evidence-to-document packages/);
      const link = screen.getByRole("link", { name: "Report Studio" });
      expect(link.getAttribute("href")).toBe(`${base}/report-studio`);
      fireEvent.click(link);
      expect(await screen.findByText("Synthetic Report Studio destination")).toBeTruthy();
      expect(location.history?.at(-1)).toBe(`${base}/report-studio`);
      expect(fetchFixture).toHaveBeenCalledTimes(1);
    });
    it(`preserves the encoded workspace when reopening inside the ${base || "root"} app mount`, async () => {
      const id = "synthetic workspace/?&=+#%";
      const location = memoryLocation({ path: `${base}/evidence-collection-center`, record: true });
      const fetchFixture = vi.fn().mockResolvedValue({
        ok: true, json: async () => [{ ...list[0], id }],
      });
      vi.stubGlobal("fetch", fetchFixture);
      render(
        <Router base={base} hook={location.hook}>
          <SavedCmmcDocuments />
          <Route path="/report-studio"><p>Synthetic saved workspace destination</p></Route>
        </Router>,
      );
      await screen.findByText("Sys SSP");
      const target = `${base}/report-studio?workspace=${encodeURIComponent(id)}`;
      const link = screen.getByRole("link", { name: "Open" });
      expect(link.getAttribute("href")).toBe(target);
      fireEvent.click(link);
      expect(await screen.findByText("Synthetic saved workspace destination")).toBeTruthy();
      expect(location.history?.at(-1)).toBe(target);
      const url = new URL(location.history!.at(-1)!, "https://synthetic.invalid");
      expect(url.searchParams.get("workspace")).toBe(id);
      expect([...url.searchParams.keys()]).toEqual(["workspace"]);
      expect(url.hash).toBe("");
      expect(fetchFixture).toHaveBeenCalledTimes(1);
    });
  }

  it.each(["/ai-governance-evidence", ""])("keeps Report Studio navigation inside base %s", async (base) => {
    const routeSource = readFileSync("src/App.tsx", "utf8");
    expect(routeSource).toMatch(/<Route path="\/report-studio" component=\{ReportStudio\}/);
    const id = "workspace /?#";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [{ ...list[0], id }] }));
    const location = memoryLocation({ path: `${base}/evidence-collection-center`, record: true });
    function Destination() {
      return <div data-testid="studio-route">{new URLSearchParams(useSearch()).get("workspace") ?? "new report"}</div>;
    }
    render(<Router base={base} hook={location.hook}>
      <SavedCmmcDocuments />
      <Route path="/report-studio"><Destination /></Route>
    </Router>);
    await screen.findByText("Sys SSP");
    const studio = screen.getByRole("link", { name: "Report Studio" });
    expect(studio.getAttribute("href")).toBe(`${base}/report-studio`);
    fireEvent.click(studio);
    expect((await screen.findByTestId("studio-route")).textContent).toBe("new report");
    const reopen = screen.getByRole("link", { name: "Open" });
    expect(reopen.getAttribute("href")).toBe(`${base}/report-studio?workspace=${encodeURIComponent(id)}`);
    fireEvent.click(reopen);
    await waitFor(() => expect(screen.getByTestId("studio-route").textContent).toBe(id));
    expect(location.history?.at(-1)).toBe(`${base}/report-studio?workspace=${encodeURIComponent(id)}`);
  });
  it("lists only collaboration packages with reopen links", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => list }));
    render(<SavedCmmcDocuments />);
    await screen.findByText("Sys SSP");
    expect(screen.queryByText("Generic")).toBeNull();
    expect(screen.getByText("Open").getAttribute("href")).toBe("/report-studio?workspace=ws-ssp");
  });
  it("shows empty and failed states honestly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }));
    render(<SavedCmmcDocuments />);
    expect((await screen.findByText(/Unable to list saved documents \(503\)/))).toBeTruthy();
    cleanup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [list[1]] }));
    render(<SavedCmmcDocuments />);
    await screen.findByText(/No saved CMMC evidence-to-document packages/);
  });
  it("downloads through verified endpoints and surfaces refusal", async () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const f = vi.fn().mockImplementation(async (u: string) => u.endsWith("governance-report-workspaces") ? { ok: true, json: async () => list }
      : u.includes("cmmc-evidence-index") ? { ok: false, status: 409, text: async () => "" } : { ok: true, text: async () => "<html/>" });
    vi.stubGlobal("fetch", f);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() }));
    render(<SavedCmmcDocuments />);
    await screen.findByText("Sys SSP");
    fireEvent.click(screen.getByText("Verified HTML"));
    await waitFor(() => expect(f).toHaveBeenCalledWith("/api/governance-report-workspaces/ws-ssp/export", expect.anything()));
    fireEvent.click(screen.getByText("Evidence index"));
    await screen.findByText(/Download refused \(409\)/);
  });
});
