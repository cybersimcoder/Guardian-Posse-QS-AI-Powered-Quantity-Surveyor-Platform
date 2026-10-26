import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
import { SavedCmmcDocuments } from "./EvidenceCollectionCenter";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const list = [
  { id: "ws-ssp", title: "Sys SSP", reportType: "SSP", approvalState: "DRAFT", documentInput: { collaborationVersion: 1 } },
  { id: "ws-other", title: "Generic", reportType: "SAR", documentInput: {} },
];

describe("saved CMMC documents", () => {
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
