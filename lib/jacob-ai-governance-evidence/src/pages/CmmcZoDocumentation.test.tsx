import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Router } from "wouter";

const local = vi.hoisted(() => ({ on: true }));
vi.mock("@workspace/api-client-react", () => ({ isLocalOperatorAccessEnabled: () => local.on }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
import CmmcZoDocumentation, { validateCmmcInput } from "./CmmcZoDocumentation";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); local.on = true; });
const ID = "11111111-1111-4111-8111-111111111111";

describe("CMMC evidence-to-document workflow", () => {
  it("explains local Hub is required in cloud view and makes no request", () => {
    local.on = false; const f = vi.fn(); vi.stubGlobal("fetch", f);
    render(<CmmcZoDocumentation onCreated={async () => {}} />);
    expect(screen.getByTestId("cmmc-zo-cloud").textContent).toContain("local Hub is required");
    expect(f).not.toHaveBeenCalled();
  });
  it("disables compilation with a collection link when no evidence exists", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ artifacts: [] }) }));
    render(<CmmcZoDocumentation onCreated={async () => {}} />);
    await screen.findByTestId("cmmc-zo-no-evidence");
    expect((screen.getByRole("button", { name: /Compile and save/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Upload or collect evidence/).getAttribute("href")).toBe("/evidence-collection-center");
  });
  it("submits selected evidence and refreshes via onCreated", async () => {
    const art = { id: ID, filename: "scan.pdf", mimeType: "application/pdf", sizeBytes: 5, sha256: "a".repeat(64), sourceType: "manual", links: [{ controlId: "AC.L1-3.1.1", state: "accepted" }] };
    const f = vi.fn().mockImplementation(async (url: string) => url.includes("cmmc-collaboration")
      ? { ok: true, json: async () => ({ id: "ssp1", status: "DRAFT", documents: [{ id: "ssp1", title: "SSP", reportType: "SSP", htmlSha256: "b".repeat(64) }], evidenceCount: 1, findingsCount: 0, packetSha256: "c".repeat(64), evidenceIndexSha256: "d".repeat(64) }) }
      : { ok: true, json: async () => ({ artifacts: [art] }) });
    vi.stubGlobal("fetch", f);
    const onCreated = vi.fn().mockResolvedValue(undefined);
    render(<Router base="/ai-governance-evidence"><CmmcZoDocumentation onCreated={onCreated} /></Router>);
    fireEvent.click(await screen.findByLabelText("Select scan.pdf"));
    fireEvent.change(screen.getByLabelText("Organization"), { target: { value: "Org" } });
    fireEvent.change(screen.getByLabelText("System"), { target: { value: "Sys" } });
    fireEvent.change(screen.getByLabelText("Classification"), { target: { value: "Internal" } });
    fireEvent.change(screen.getByLabelText("Boundary"), { target: { value: "Enclave" } });
    fireEvent.click(screen.getByRole("button", { name: /Compile and save/ }));
    await screen.findByText(/at least one implementation narrative/);
    fireEvent.click(screen.getByText("Add narrative"));
    fireEvent.change(screen.getByLabelText("Implementation 1 control ID"), { target: { value: "AC.L1-3.1.1" } });
    fireEvent.change(screen.getByLabelText("Implementation 1 narrative"), { target: { value: "Accounts are reviewed quarterly." } });
    fireEvent.click(screen.getByRole("button", { name: /Compile and save/ }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("ssp1"));
    expect(screen.getByRole("link", { name: "Open" }).getAttribute("href"))
      .toBe("/ai-governance-evidence/report-studio?workspace=ssp1");
    const call = f.mock.calls.find(c => String(c[0]).endsWith("/cmmc-collaboration"))!;
    expect(JSON.parse(call[1].body)).toEqual({ organization: "Org", system: "Sys", boundary: "Enclave", classification: "Internal", evidenceArtifactIds: [ID], implementations: [{ controlId: "AC.L1-3.1.1", narrative: "Accounts are reviewed quarterly." }] });
  });
  it("validates findings", () => {
    const base = { organization: "a", system: "b", boundary: "c", classification: "d", evidenceArtifactIds: [ID], implementations: [], attest: false };
    const f = { controlId: "AC.L1-3.1.1", weakness: "w", correctiveAction: "x", responsibleOwner: "o", targetDate: "bad", evidenceArtifactIds: [] };
    const p = validateCmmcInput({ ...base, findings: [f] });
    expect(p.join(" ")).toMatch(/YYYY-MM-DD/); expect(p.join(" ")).toMatch(/reviewed/);
  });
  it("requires narrative matching accepted mapping only at save", () => {
    const base = { organization: "a", system: "b", boundary: "c", classification: "d", evidenceArtifactIds: [ID], findings: [], attest: false, requireNarrative: true, acceptedControls: ["AC.L1-3.1.1"] };
    expect(validateCmmcInput({ ...base, implementations: [] }).join(" ")).toMatch(/at least one implementation/);
    expect(validateCmmcInput({ ...base, implementations: [{ controlId: "AC.L1-3.1.2", narrative: "x" }] }).join(" ")).toMatch(/no accepted mapping/);
    expect(validateCmmcInput({ ...base, implementations: [{ controlId: "3.1.1", narrative: "x" }] }).join(" ")).toMatch(/AC.L1-3.1.1/);
    expect(validateCmmcInput({ ...base, requireNarrative: false, implementations: [] })).toEqual([]);
    expect(validateCmmcInput({ ...base, implementations: [{ controlId: "AC.L1-3.1.1", narrative: "x" }] })).toEqual([]);
  });

  it("gates packet download behind review, includes the hash, and rejects mismatched returns", async () => {
    const art = { id: ID, filename: "scan.pdf", mimeType: "application/pdf", sizeBytes: 5, sha256: "a".repeat(64), sourceType: "manual", links: [{ controlId: "AC.L1-3.1.1", state: "accepted" }] };
    const hash = "e".repeat(64);
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => url.endsWith("/packet")
      ? { ok: true, json: async () => ({ packet: { controls: ["AC.L1-3.1.1"] }, packetSha256: hash, status: "PREPARED_NOT_SENT", rawEvidenceTransferred: false }) }
      : { ok: true, json: async () => ({ artifacts: [art] }) }));
    let blobText = "";
    const createUrl = vi.fn((b: Blob) => { const r = new FileReader(); r.onload = () => { blobText = String(r.result); }; r.readAsText(b); return "blob:x"; });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }));
    render(<CmmcZoDocumentation onCreated={async () => {}} />);
    fireEvent.click(await screen.findByLabelText("Select scan.pdf"));
    for (const [l, v] of [["Organization", "Org"], ["System", "Sys"], ["Classification", "I"], ["Boundary", "B"]]) fireEvent.change(screen.getByLabelText(l), { target: { value: v } });
    fireEvent.click(screen.getByRole("button", { name: /Prepare packet/ }));
    await screen.findByTestId("packet-hash");
    const dl = screen.getByRole("button", { name: "Download packet JSON" }) as HTMLButtonElement;
    expect(dl.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/I reviewed this packet/));
    expect(dl.disabled).toBe(false);
    fireEvent.click(dl);
    await waitFor(() => expect(blobText).toContain(hash));
    expect(JSON.parse(blobText)).toEqual({ packet: { controls: ["AC.L1-3.1.1"] }, packetSha256: hash });
    fireEvent.change(screen.getByLabelText(/Import returned JSON/), { target: { value: JSON.stringify({ packetSha256: "f".repeat(64), recommendations: [{ controlId: "AC.L1-3.1.1", text: "t" }] }) } });
    fireEvent.click(screen.getByRole("button", { name: /Validate and import/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("different packet hash");
    expect(screen.queryByTestId("zo-imported")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Import returned JSON/), { target: { value: JSON.stringify({ packetSha256: hash, recommendations: [{ controlId: "AC.L1-3.1.1", text: "t" }] }) } });
    fireEvent.click(screen.getByRole("button", { name: /Validate and import/ }));
    expect((await screen.findByTestId("zo-imported")).textContent).toContain("unverified drafting assistance");
  });
});
