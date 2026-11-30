import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ScoutPresentationActions } from "./ScoutPresentationActions";
import * as snapshots from "@/lib/scoutPresentation";
vi.mock("@/lib/scoutPresentation", () => ({
  loadScoutSnapshot: vi.fn(), scoutSnapshotText: vi.fn(() => "SCOUT SNAPSHOT — Saved"),
  scoutPrintHtml: vi.fn(() => "<html>Saved scout</html>"),
}));
vi.mock("@/lib/recruitingApi", () => ({
  API_BASE: "/api-server", recruitingHeaders: () => ({ Authorization: "Bearer fixture" }),
}));
vi.mock("wouter", () => ({ Link: ({ href, children }: any) => <a href={href}>{children}</a> }));
beforeEach(() => {
  vi.mocked(snapshots.loadScoutSnapshot).mockResolvedValue({ scout: { roleTitle: "Engineer" } } as any);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe("scout presentation controls", () => {
  it("prints the complete saved snapshot, not just the visible tab", async () => {
    const popup = { opener: {}, document: { body: { textContent: "" }, open: vi.fn(), write: vi.fn(), close: vi.fn() },
      focus: vi.fn(), print: vi.fn(), close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(popup as any);
    render(<ScoutPresentationActions scoutId={7} />);
    fireEvent.click(screen.getByText("Print scout / PDF"));
    await waitFor(() => expect(popup.print).toHaveBeenCalled());
    expect(snapshots.loadScoutSnapshot).toHaveBeenCalledWith(7);
    expect(popup.document.write).toHaveBeenCalledWith("<html>Saved scout</html>");
    expect(popup.opener).toBeNull();
  });
  it("reports blocked popups instead of claiming success", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    render(<ScoutPresentationActions scoutId={7} />);
    fireEvent.click(screen.getByText("Print scout / PDF"));
    expect(screen.getByRole("alert").textContent).toContain("Allow pop-ups");
  });
  it("appends to existing pack notes with a concurrency precondition and opens the saved pack", async () => {
    const pack = { id: 9, name: "Client pack", description: "Existing client notes", role_title: "Existing role" };
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => [pack] })
      .mockResolvedValueOnce({ ok: true, json: async () => pack })
      .mockResolvedValueOnce({ ok: true, json: async () => pack });
    vi.stubGlobal("fetch", fetchMock);
    render(<ScoutPresentationActions scoutId={7} />);
    fireEvent.click(screen.getByText("Import into presentation pack"));
    await screen.findByLabelText("Presentation pack");
    fireEvent.change(screen.getByLabelText("Presentation pack"), { target: { value: "9" } });
    fireEvent.click(screen.getByText("Import scout snapshot"));
    await screen.findByText("Open presentation pack");
    const [url, init] = fetchMock.mock.calls[2];
    expect(url).toBe("/api-server/api/recruiting/candidate-packs/9");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ description: "Existing client notes\n\nSCOUT SNAPSHOT — Saved",
      expected_description: "Existing client notes" });
    expect(init.headers.Authorization).toBe("Bearer fixture");
    expect(screen.getByText("Open presentation pack").getAttribute("href")).toBe("/app/candidate-packs/9");
  });
  it("shows save failure without a false import confirmation", async () => {
    const pack = { id: 9, name: "Client pack", description: null, role_title: null };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: true, json: async () => [pack] })
      .mockResolvedValueOnce({ ok: true, json: async () => pack })
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: "The pack changed. Retry." }) }));
    render(<ScoutPresentationActions scoutId={7} />);
    fireEvent.click(screen.getByText("Import into presentation pack"));
    await screen.findByLabelText("Presentation pack");
    fireEvent.change(screen.getByLabelText("Presentation pack"), { target: { value: "9" } });
    fireEvent.click(screen.getByText("Import scout snapshot"));
    expect((await screen.findByRole("alert")).textContent).toContain("The pack changed");
    expect(screen.queryByText("Open presentation pack")).toBeNull();
  });
});