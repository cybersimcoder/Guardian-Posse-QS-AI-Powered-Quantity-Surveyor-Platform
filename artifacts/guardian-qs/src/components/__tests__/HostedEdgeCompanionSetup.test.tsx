import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HostedEdgeCompanionSetup } from "../HostedEdgeCompanionSetup";

vi.mock("@/lib/hub-auth-mode", () => ({
  hubAuth: { local: false, error: null },
}));

afterEach(() => {
  cleanup();
  localStorage.removeItem("gp_token");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("hosted Edge companion setup", () => {
  it("requires a ready session and explains separate state and qualification limits", () => {
    render(<HostedEdgeCompanionSetup ready={false} />);
    expect((screen.getByRole("button", { name: /download hosted presence helper/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Unsigned operator helper/)).toBeTruthy();
    expect(screen.getByText(/does not change nginx/)).toBeTruthy();
    expect(screen.getByText(/prepare --hub/).textContent).toContain("https://guardianposse.com");
    expect(screen.getByText(/prepare --hub/).textContent).not.toContain("/api-server");
  });

  it("downloads the authenticated helper without starting or changing any service", async () => {
    localStorage.setItem("gp_token", "fixture-api-session");
    const blob = new Blob(["#!/usr/bin/env node\n"], { type: "application/octet-stream" });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, blob: async () => blob })));
    const objectUrl = vi.fn(() => "blob:fixture-helper");
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: objectUrl });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<HostedEdgeCompanionSetup ready={true} />);
    fireEvent.click(screen.getByRole("button", { name: /download hosted presence helper/i }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("No Mac service has been installed or started"));
    expect(click).toHaveBeenCalledOnce();
    expect(objectUrl).toHaveBeenCalledWith(blob);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(expect.stringContaining("/api/telemetry/edge/hosted-presence/installer"),
      expect.objectContaining({ credentials: "include", cache: "no-store", headers: { Authorization: "Bearer fixture-api-session" } }));
  });
});