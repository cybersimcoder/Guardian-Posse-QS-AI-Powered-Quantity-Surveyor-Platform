import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RetainedCmmcInventory } from "./RetainedCmmcInventory";
vi.mock("@/lib/api", () => ({ getApiBase: () => "/proxy", apiHeaders: () => ({ Authorization: "Bearer fixture-only" }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;
const saved = { id: "03b18644-bef8-4c45-b523-50a130728a35", status: "DRAFT", scope: "local-owner-project",
  sourceSnapshotSha256: "a".repeat(64), htmlSha256: "b".repeat(64) };
function view(projectId = "7") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><RetainedCmmcInventory projectId={projectId} /></QueryClientProvider>);
}
describe("Retained CMMC inventory actions", () => {
  it("requires project selection and does not save on mount", () => {
    const send = vi.fn(); vi.stubGlobal("fetch", send); view("");
    expect((screen.getByRole("button", { name: "Retain local evidence draft" }) as HTMLButtonElement).disabled).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });
  it("uses cookie-isolated authenticated local retention and displays confirmed source hash", async () => {
    const send = vi.fn().mockResolvedValue(json(saved)); vi.stubGlobal("fetch", send); view();
    fireEvent.click(screen.getByText("Retain local evidence draft"));
    await screen.findByText("Local inventory retained as DRAFT — NOT ASSESSED.");
    expect(send).toHaveBeenCalledWith("/proxy/api/governance-report-workspaces/cmmc-inventory", expect.objectContaining({
      method: "POST", credentials: "omit", body: '{"projectId":7}',
      headers: { Authorization: "Bearer fixture-only", "Content-Type": "application/json" },
    }));
    expect(screen.getByText(`Source snapshot SHA-256: ${saved.sourceSnapshotSha256}`)).toBeTruthy();
  });
  it.each([403, 503])("does not claim retention on HTTP %s", async status => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "fixture_denial" }, status))); view();
    fireEvent.click(screen.getByText("Retain local evidence draft"));
    await screen.findByText("fixture_denial");
    expect(screen.queryByText("Download retained draft")).toBeNull();
  });
  it("rejects an incomplete retention confirmation", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ ...saved, htmlSha256: null }))); view();
    fireEvent.click(screen.getByText("Retain local evidence draft"));
    await screen.findByText("The server did not confirm an owner-scoped retained draft.");
    expect(screen.queryByText("Download retained draft")).toBeNull();
  });
  it("does not show a late save under a different selected project", async () => {
    let complete!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise(resolve => { complete = resolve; })));
    const page = view();
    fireEvent.click(screen.getByText("Retain local evidence draft"));
    page.rerender(<QueryClientProvider client={new QueryClient()}><RetainedCmmcInventory projectId="8" /></QueryClientProvider>);
    complete(json(saved));
    await vi.waitFor(() => expect((screen.getByRole("button", { name: "Retain local evidence draft" }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByText("Download retained draft")).toBeNull();
  });
  it("blocks a retained export whose bytes do not match the saved revision hash", async () => {
    const send = vi.fn().mockResolvedValueOnce(json(saved)).mockResolvedValueOnce({
      ok: true, headers: new Headers({ "content-type": "text/html" }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    vi.stubGlobal("fetch", send);
    vi.stubGlobal("crypto", { subtle: { digest: async () => new Uint8Array(32).buffer } });
    view(); fireEvent.click(screen.getByText("Retain local evidence draft"));
    fireEvent.click(await screen.findByText("Download retained draft"));
    await screen.findByText("Retained document checksum mismatch; download blocked.");
    expect(document.querySelector("a[download]")).toBeNull();
  });
});
