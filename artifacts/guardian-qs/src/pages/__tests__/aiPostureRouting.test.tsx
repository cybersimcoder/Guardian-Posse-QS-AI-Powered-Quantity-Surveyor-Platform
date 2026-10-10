import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SovereignAiRouter from "../SovereignAiRouter";
import InsideOutsidePosture from "../InsideOutsidePosture";

vi.mock("@/lib/api", () => ({
  getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer fixture-user" }),
}));
vi.mock("@/components/layout/SiteMeta", () => ({ default: () => null, SiteMeta: () => null }));
vi.mock("wouter", () => ({ Link: ({ children, href }: React.PropsWithChildren<{ href: string }>) => <a href={href}>{children}</a> }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("routing failures are visible, not successful governance", () => {
  it("calls the canonical AI URL with identity and shows unavailable without a receipt", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({ ok: false, error: "Qualified routing engine unavailable." }) });
    vi.stubGlobal("fetch", fetch); render(<SovereignAiRouter />);
    fireEvent.click(screen.getByRole("button", { name: "Check routing availability" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Qualified routing engine unavailable.");
    expect(fetch.mock.calls[0][0]).toBe("/api/air/route");
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer fixture-user");
    expect(screen.queryByLabelText("Routing response")).toBeNull();
    expect((screen.getByRole("button", { name: "Check routing availability" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("shows network/non-JSON failures instead of marking an AI result successful", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network unavailable")));
    render(<SovereignAiRouter />); fireEvent.click(screen.getByRole("button", { name: "Check routing availability" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Network unavailable");
    expect(screen.queryByLabelText("Routing response")).toBeNull();
  });
  it("sends identity on all posture reads and surfaces a denial", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    vi.stubGlobal("fetch", fetch); render(<InsideOutsidePosture />);
    await waitFor(() => expect(screen.getByText(/Posture request failed \(401\)/)).toBeTruthy());
    expect(fetch).toHaveBeenCalledTimes(7);
    expect(fetch.mock.calls.every(([url, options]) => url.startsWith("/api/iop/") && options.headers.Authorization === "Bearer fixture-user")).toBe(true);
  });
});
