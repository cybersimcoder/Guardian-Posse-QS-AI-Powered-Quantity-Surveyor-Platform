// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PocketCandidateImports } from "./PocketCandidateImports";
import * as api from "@/lib/pocketApi";

let sessEmail = "r@x.test"; let ownerNow = "o";
vi.mock("@/lib/auth", () => ({ useSession: () => ({ email: sessEmail, token: "t", isAdmin: false }), getSession: () => ({ email: sessEmail, token: "t" }), authHeaders: () => ({}) }));
vi.mock("@/lib/pocketApi", async (orig) => {
  const a: any = await orig();
  return { ...a, currentPocketScope: (c: number) => ({ owner: ownerNow, email: sessEmail, contactId: c }), listPocketImports: vi.fn(), previewPocketImport: vi.fn(), savePocketImport: vi.fn(), getPocketImport: vi.fn(), deletePocketImport: vi.fn() };
});
const m = api as any;
const sections = { interviewSummary: "Sum", experienceSkills: ["Welding"], availabilityPreferences: [], followUpTasks: ["Call back"] };
const pv = { sourceUrl: "https://app.heypocket.com/app/share/abc", sourceSha256: "h", title: "Call A", recordedDate: null, duration: "10m", sections, warnings: ["Audio not imported"], summary: "", actionItems: [], transcript: "<b>hi</b>", fetchedAt: "", expiresAt: "" };
const meta = { id: 3, contactId: 9, sourceUrl: pv.sourceUrl, sourceSha256: "h", title: "Call A", recordedDate: null, duration: null, importedAt: "2024-01-01T00:00:00Z", sections, warnings: [] };
const ui = (id: number | null = 9) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PocketCandidateImports contactId={id} candidateName="Ada" /></QueryClientProvider>);
const URL_ = "https://app.heypocket.com/app/share/abc";
beforeEach(() => { sessEmail = "r@x.test"; ownerNow = "o"; vi.clearAllMocks(); m.listPocketImports.mockResolvedValue([]); });
afterEach(cleanup);

async function toPreview() {
  fireEvent.click(await screen.findByTestId("button-open-pocket-import"));
  fireEvent.change(screen.getByTestId("input-pocket-url"), { target: { value: URL_ } });
  fireEvent.click(screen.getByTestId("button-pocket-preview"));
  await screen.findByTestId("pocket-preview");
}

describe("PocketCandidateImports", () => {
  it("no requests without contact", () => { ui(null); expect(screen.getByTestId("pocket-no-contact")).toBeTruthy(); expect(m.listPocketImports).not.toHaveBeenCalled(); });
  it("shows empty and list error", async () => {
    ui(); await screen.findByTestId("text-pocket-empty"); cleanup();
    m.listPocketImports.mockRejectedValue(new Error("boom")); ui(); await screen.findByTestId("error-pocket-list");
  });
  it("rejects non-pocket urls", async () => {
    ui(); fireEvent.click(await screen.findByTestId("button-open-pocket-import"));
    fireEvent.change(screen.getByTestId("input-pocket-url"), { target: { value: "https://evil.test/x" } });
    expect(screen.getByTestId("error-pocket-url")).toBeTruthy();
    expect((screen.getByTestId("button-pocket-preview") as HTMLButtonElement).disabled).toBe(true);
  });
  it("preview, confirm, save with original token, escaped text", async () => {
    m.previewPocketImport.mockResolvedValue({ previewToken: "opaque.tok", preview: pv });
    m.savePocketImport.mockResolvedValue({ import: meta, duplicate: false });
    ui(); await toPreview();
    expect(screen.getByTestId("pocket-preview-transcript").textContent).toBe("<b>hi</b>");
    expect(screen.getByTestId("pocket-preview-warnings").textContent).toContain("Audio");
    const save = screen.getByTestId("button-pocket-save") as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-pocket-confirm"));
    m.listPocketImports.mockResolvedValue([meta]);
    fireEvent.click(save);
    await screen.findByTestId("pocket-item-3");
    expect(m.savePocketImport.mock.calls[0][1]).toBe("opaque.tok");
    expect(screen.getByTestId("text-pocket-notice").textContent).toContain("Saved");
  });
  it("duplicate notice", async () => {
    m.previewPocketImport.mockResolvedValue({ previewToken: "t", preview: pv });
    m.savePocketImport.mockResolvedValue({ import: meta, duplicate: true });
    ui(); await toPreview(); fireEvent.click(screen.getByTestId("checkbox-pocket-confirm")); fireEvent.click(screen.getByTestId("button-pocket-save"));
    await waitFor(() => expect(screen.getByTestId("text-pocket-notice").textContent).toContain("already saved"));
  });
  it("saved detail, delete failure then success", async () => {
    m.listPocketImports.mockResolvedValue([meta]);
    m.getPocketImport.mockResolvedValue({ import: meta, content: pv });
    ui(); fireEvent.click(await screen.findByTestId("button-pocket-toggle-3"));
    await screen.findByTestId("pocket-detail-3-transcript");
    fireEvent.click(screen.getByTestId("button-pocket-remove-3"));
    m.deletePocketImport.mockRejectedValueOnce(new Error("denied"));
    fireEvent.click(screen.getByTestId("button-pocket-remove-confirm-3"));
    expect((await screen.findByTestId("error-pocket-delete")).textContent).toContain("not removed");
    expect(screen.getByTestId("pocket-item-3")).toBeTruthy();
    m.deletePocketImport.mockResolvedValueOnce({ deleted: true });
    m.listPocketImports.mockResolvedValue([]);
    fireEvent.click(screen.getByTestId("button-pocket-remove-confirm-3"));
    await screen.findByTestId("text-pocket-empty");
  });
  it("contact change resets scope and drops preview", async () => {
    m.previewPocketImport.mockResolvedValue({ previewToken: "t", preview: pv });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const w = (id: number) => <QueryClientProvider client={qc}><PocketCandidateImports contactId={id} candidateName="Ada" /></QueryClientProvider>;
    const r = render(w(9)); await toPreview();
    r.rerender(w(10));
    await waitFor(() => expect(screen.queryByTestId("pocket-preview")).toBeNull());
    expect(m.listPocketImports.mock.calls.at(-1)[0].contactId).toBe(10);
  });
  it("discards late preview after link edit", async () => {
    let res!: (v: any) => void;
    m.previewPocketImport.mockImplementation(() => new Promise((r) => { res = r; }));
    ui(); fireEvent.click(await screen.findByTestId("button-open-pocket-import"));
    fireEvent.change(screen.getByTestId("input-pocket-url"), { target: { value: URL_ } });
    fireEvent.click(screen.getByTestId("button-pocket-preview"));
    await waitFor(() => expect(res).toBeTypeOf("function"));
    fireEvent.change(screen.getByTestId("input-pocket-url"), { target: { value: URL_ + "2" } });
    res({ previewToken: "old", preview: pv });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("pocket-preview")).toBeNull();
  });
  it("drops preview when session email changes", async () => {
    m.previewPocketImport.mockResolvedValue({ previewToken: "t", preview: pv });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const w = () => <QueryClientProvider client={qc}><PocketCandidateImports contactId={9} candidateName="Ada" /></QueryClientProvider>;
    const r = render(w()); await toPreview();
    sessEmail = "other@x.test"; r.rerender(w());
    await waitFor(() => expect(screen.queryByTestId("pocket-preview")).toBeNull());
    expect(m.listPocketImports.mock.calls.at(-1)[0].email).toBe("other@x.test");
  });
});
