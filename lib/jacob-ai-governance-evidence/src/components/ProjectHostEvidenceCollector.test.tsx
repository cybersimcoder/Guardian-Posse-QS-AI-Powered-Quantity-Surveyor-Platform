import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProjectHostEvidenceCollector } from "./ProjectHostEvidenceCollector";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  const collected = vi.fn();
  render(<QueryClientProvider client={qc}><ProjectHostEvidenceCollector projectId={7} onCollected={collected} /></QueryClientProvider>);
  return { collected, invalidate };
}
describe("explicit project-bound host collection", () => {
  it("does not collect on selection and requires boundary confirmation before saving and refreshing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ runId: "real-run", artifacts: [{ id: "a" }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { collected, invalidate } = mount();
    const button = screen.getByRole("button", { name: "Collect for selected project" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(button);
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "1 API-host observations retained for project #7; review is still required.");
    expect(fetchMock).toHaveBeenCalledWith("/api/cmmc-hub/evidence/collect-host", expect.objectContaining({
      method: "POST", credentials: "include", body: '{"projectId":7}',
    }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["cybersecurity-sources"] });
    expect(collected).toHaveBeenCalledOnce();
  });
  it.each([403, 502])("keeps HTTP %s failures explicit without claiming retention", async status => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "collector_persistence_failed" }), { status })));
    const { collected } = mount();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(collected).not.toHaveBeenCalled();
  });
});
