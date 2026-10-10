import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import OfficePiLink from "../OfficePiLink";

vi.mock("@clerk/react", () => ({
  useAuth: (() => {
    const getToken = async () => "owner-session";
    return () => ({ getToken });
  })(),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("office Pi reporting", () => {
  it("persists a link, distinguishes unconfirmed from signed office reporting, and removes it", async () => {
    let linked: string | null = null;
    let confirmed = false;
    const fetcher = vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.method === "PUT") linked = JSON.parse(options.body as string).nodeId;
      if (options?.method === "DELETE") linked = null;
      return { ok: true, json: async () => ({ ok: true, candidates: confirmed ? ["pi-sovereign-1"] : [], pi: linked ? {
        nodeId: linked, status: confirmed ? "reporting" : "unconfirmed",
        capturedAt: new Date().toISOString(), freshnessSeconds: 150,
        lastVerifiedAt: confirmed ? new Date().toISOString() : null,
        receiptHash: confirmed ? "receipt-1" : null,
      } : null }) };
    });
    vi.stubGlobal("fetch", fetcher);
    const view = render(<OfficePiLink homeId="HOME-7" />);
    expect(await screen.findByText("No Pi linked to this office.")).toBeTruthy();
    fireEvent.change(screen.getByTestId("input-office-pi-node"), { target: { value: "pi-sovereign-1" } });
    fireEvent.click(screen.getByTestId("button-link-office-pi"));
    await screen.findByText(/link saved, but no verified Sovereign Pi receipt carries this Home ID/);
    expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("hns/office/HOME-7/pi"), expect.objectContaining({
      method: "PUT", credentials: "include", body: JSON.stringify({ nodeId: "pi-sovereign-1" }),
      headers: expect.objectContaining({ Authorization: "Bearer owner-session" }),
    }));
    confirmed = true;
    view.rerender(<OfficePiLink homeId="HOME-8" />);
    expect(await screen.findByText(/Signed Pi reports Home ID HOME-8/)).toBeTruthy();
    expect(await screen.findByText("pi-sovereign-1", { selector: "button" })).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-unlink-office-pi"));
    await screen.findByText("No Pi linked to this office.");
  });

  it("never treats a failed evidence request as an empty or offline fleet", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: "Access denied" }) })));
    render(<OfficePiLink homeId="ANOTHER-HOME" />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Reporting status is unknown"));
    expect(screen.queryByText("No Pi linked to this office.")).toBeNull();
  });

  it.each([60_000, -151_000])("does not accept future or expired snapshots (%i ms)", async offset => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true, candidates: [],
        pi: {
          nodeId: "pi-sovereign-1", status: "reporting",
          capturedAt: new Date(Date.now() + offset).toISOString(), freshnessSeconds: 150,
          lastVerifiedAt: new Date().toISOString(), receiptHash: "synthetic-receipt",
        },
      }),
    })));
    render(<OfficePiLink homeId="HOME-TIME-BOUND" />);
    await screen.findByText(/signed office receipt is stale; not currently reporting/);
    expect(screen.queryByText(/Signed Pi reports Home ID/)).toBeNull();
  });
});