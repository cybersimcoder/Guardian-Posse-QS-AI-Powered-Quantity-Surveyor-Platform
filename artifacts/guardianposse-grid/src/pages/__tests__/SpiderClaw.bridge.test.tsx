import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PentestNodesPanel } from "../SpiderClaw";

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
describe("SpiderClaw console bridge", () => {
  it("keeps enrollment separate and does not invent a missing Pi without authorization", () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<PentestNodesPanel />);
    expect(screen.getByRole("alert").textContent).toContain("Assessment credential required");
    expect(screen.getByText("Unknown")).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("reports an unavailable registry and recovers on retry without claiming physical connection", async () => {
    localStorage.setItem("pentest_api_key", "synthetic-key");
    const findings = { findings: [], hkatEvents: [], bridge: { nodeGetterRegistered: true, dispatchRegistered: true } };
    const fetcher = vi.fn()
      .mockResolvedValueOnce(reply(200, findings)).mockResolvedValueOnce(reply(503, {}))
      .mockResolvedValueOnce(reply(200, findings)).mockResolvedValueOnce(reply(200, { nodes: [] }));
    vi.stubGlobal("fetch", fetcher);
    render(<PentestNodesPanel />);
    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 503");
    expect(screen.getByText("Unknown")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button")[0]!);
    await screen.findByText("HANDLERS REGISTERED");
    expect(screen.getByText(/No assessment nodes in this authorized registry/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer synthetic-key");
    expect((screen.getByText(/Dispatch →/).closest("button") as HTMLButtonElement).disabled).toBe(true);
  });
});
