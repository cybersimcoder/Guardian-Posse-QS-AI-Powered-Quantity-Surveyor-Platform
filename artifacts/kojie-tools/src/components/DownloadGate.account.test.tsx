import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HostedAccountContext } from "../lib/hostedAccountContext";

const state = vi.hoisted(() => ({ billing: vi.fn(), active: false }));
vi.mock("../hooks/useNuclearBilling", () => ({
  useNuclearBilling: () => {
    state.billing();
    return {
      isLoaded: true, isSignedIn: true,
      entitlement: { status: state.active ? "active" : "inactive", plan: null },
    };
  },
}));
import { DownloadGate } from "./DownloadGate";

afterEach(() => {
  cleanup();
  state.active = false;
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
});

describe("calculator export account boundary", () => {
  it("renders without Clerk and does not grant nuclear exports or request billing", () => {
    window.history.replaceState({}, "", "/kojie-tools/dcgl-calculator");
    const proceed = vi.fn();
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    render(<DownloadGate onProceed={proceed}><span>Export fixture</span></DownloadGate>);
    expect(state.billing).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Export fixture" }));
    expect(screen.getByText("View Nuclear Suite plans")).toBeTruthy();
    expect(proceed).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it("preserves hosted active nuclear subscription enforcement", () => {
    window.history.replaceState({}, "", "/kojie-tools/dcgl-calculator");
    state.active = true;
    const proceed = vi.fn();
    render(<HostedAccountContext.Provider value={true}>
      <DownloadGate onProceed={proceed}><span>Export fixture</span></DownloadGate>
    </HostedAccountContext.Provider>);
    fireEvent.click(screen.getByRole("button", { name: "Export fixture" }));
    expect(state.billing).toHaveBeenCalled();
    expect(proceed).toHaveBeenCalledOnce();
  });

  it("still blocks hosted inactive nuclear subscriptions", () => {
    window.history.replaceState({}, "", "/kojie-tools/dcgl-calculator");
    const proceed = vi.fn();
    render(<HostedAccountContext.Provider value={true}>
      <DownloadGate onProceed={proceed}><span>Export fixture</span></DownloadGate>
    </HostedAccountContext.Provider>);
    fireEvent.click(screen.getByRole("button", { name: "Export fixture" }));
    expect(screen.getByText("View Nuclear Suite plans")).toBeTruthy();
    expect(proceed).not.toHaveBeenCalled();
  });

  it("preserves the explicit installed-offline mode without hosted hooks", () => {
    vi.stubEnv("VITE_DESKTOP_OFFLINE", "true");
    render(<HostedAccountContext.Provider value={true}>
      <DownloadGate><button>Offline print fixture</button></DownloadGate>
    </HostedAccountContext.Provider>);
    expect(screen.getByRole("button", { name: "Offline print fixture" })).toBeTruthy();
    expect(state.billing).not.toHaveBeenCalled();
  });
});
