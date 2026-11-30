import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CatalogAuthorityRecovery } from "./CatalogAuthorityRecovery";
vi.mock("@/lib/api", () => ({
  getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer fixture-session" }),
}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const success = { frameworkVersionId: 1, reverifiedAt: new Date().toISOString(), requirementsReconciled: 110, evidence: false };
describe("explicit catalog source reverification", () => {
  it("does not invoke verification on render or for non-admins", () => {
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    render(<CatalogAuthorityRecovery isAdmin={false} onReverified={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByText(/authorized administrator/)).toBeTruthy();
  });
  it("requires explicit authorization, posts with the retained session and refreshes after real success", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => success });
    vi.stubGlobal("fetch", request);
    const refreshed = vi.fn().mockResolvedValue(undefined);
    render(<CatalogAuthorityRecovery isAdmin onReverified={refreshed} />);
    const button = screen.getByRole("button");
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(button);
    await waitFor(() => expect(refreshed).toHaveBeenCalledTimes(1));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("/api/compliance-foundation/cmmc-l2/reverify", expect.objectContaining({
      method: "POST", credentials: "include", headers: { Authorization: "Bearer fixture-session" },
    }));
    expect(request.mock.calls[0][1].body).toBeUndefined();
  });
  it.each([403, 503])("keeps scoring blocked on HTTP %i, without a success callback or automatic retry", async status => {
    const request = vi.fn().mockResolvedValue({ ok: false, status });
    vi.stubGlobal("fetch", request);
    const refreshed = vi.fn();
    render(<CatalogAuthorityRecovery isAdmin onReverified={refreshed} />);
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/denied|failed/i));
    expect(refreshed).not.toHaveBeenCalled(); expect(request).toHaveBeenCalledTimes(1);
  });
  it("rejects malformed or evidence-promoting success responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...success, evidence: true }) }));
    const refreshed = vi.fn();
    render(<CatalogAuthorityRecovery isAdmin onReverified={refreshed} />);
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("No recovery is assumed"));
    expect(refreshed).not.toHaveBeenCalled();
  });
});
