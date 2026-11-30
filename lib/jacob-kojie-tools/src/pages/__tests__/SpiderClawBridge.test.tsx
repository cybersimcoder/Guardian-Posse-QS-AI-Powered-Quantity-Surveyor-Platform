import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SpiderClawBridgePanel } from "../PentestHub";
import { spiderclawBridgeUrl, spiderclawConsoleUrl } from "../../lib/spiderclawBridge";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const response = (status: number, body = {}) => new Response(JSON.stringify(body), { status });
const healthy = { bridge: { nodeGetterRegistered: true, dispatchRegistered: true, findingsBuffered: 19 } };
describe("Cybersecurity SpiderClaw bridge", () => {
  it("uses the API mount and actual Grid console route", () => {
    expect(spiderclawBridgeUrl("")).toBe("/api/nucleus/c2/pentest");
    expect(spiderclawBridgeUrl("https://hub.example/")).toBe("https://hub.example/api/nucleus/c2/pentest");
    vi.stubEnv("VITE_GP_AUTH_MODE", "cloud");
    expect(spiderclawConsoleUrl()).toBe("/guardianposse-grid/spiderclaw#pentest-c2");
    vi.stubEnv("VITE_GP_AUTH_MODE", "local");
    vi.stubEnv("VITE_GP_GRID_PORT", "");
    expect(spiderclawConsoleUrl()).toBeUndefined();
    vi.stubEnv("VITE_GP_GRID_PORT", "5176");
    expect(spiderclawConsoleUrl()).toContain(":5176/guardianposse-grid/spiderclaw#pentest-c2");
  });
  it("does not probe or claim zero devices without assessment authority", () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<SpiderClawBridgePanel apiKey="" />);
    expect(screen.getByText(/Assessment credential required/)).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("reports rejection and retries with the existing credential", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(200, healthy));
    vi.stubGlobal("fetch", fetcher);
    render(<SpiderClawBridgePanel apiKey="synthetic-key" />);
    await screen.findByText(/Bridge authorization rejected/);
    fireEvent.click(screen.getByText("retry"));
    await screen.findByText("Bridge handlers registered");
    expect(screen.getByText("19")).toBeTruthy();
    expect(fetcher.mock.calls[0][0]).toBe("/api/nucleus/c2/pentest/findings?limit=1");
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer synthetic-key");
    expect(screen.queryByText("Bridge Active")).toBeNull();
  });
  it("discards an old credential response after the credential changes", async () => {
    let finish!: (value: Response) => void;
    const fetcher = vi.fn().mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(response(403));
    vi.stubGlobal("fetch", fetcher);
    const view = render(<SpiderClawBridgePanel apiKey="old" />);
    view.rerender(<SpiderClawBridgePanel apiKey="new" />);
    await screen.findByText(/Bridge authorization rejected/);
    finish(response(200, healthy));
    await waitFor(() => expect(screen.queryByText("Bridge handlers registered")).toBeNull());
  });
});
