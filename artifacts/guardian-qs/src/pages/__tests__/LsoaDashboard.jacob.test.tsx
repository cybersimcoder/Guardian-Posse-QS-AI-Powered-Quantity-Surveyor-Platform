// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import LsoaDashboard from "../LsoaDashboard";

vi.mock("@/components/NativeBridgeResults", () => ({ NativeBridgeResults: () => null }));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
vi.mock("@/lib/api", () => ({
  getApiBase: () => "/api",
  apiHeaders: () => ({ "x-test-session": "synthetic-session" }),
}));
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

describe("Jacob monitor integration", () => {
  it("shows Jacob and real navigation without creating a monitoring session", () => {
    render(<LsoaDashboard />);
    const identity = within(screen.getByTestId("jacob-monitor-identity"));
    expect(identity.getByRole("heading", { level: 1, name: "Desktop Agent Monitor" })).toBeTruthy();
    expect(identity.getByAltText(/yellow-and-navy workwear/)).toBeTruthy();
    expect(identity.getByRole("link", { name: "Hub" }).getAttribute("href")).toBe("/kojie");
    expect(identity.getByRole("link", { name: "Desktop Agent Monitor" }).getAttribute("href")).toBe("/lsoa-dashboard");
    expect(screen.getByTestId("lsoa-ingress-handoff")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem("lsoa_session_id")).toBeNull();
  });

  it("preserves an existing session and protected polling when requests fail", async () => {
    localStorage.setItem("lsoa_session_id", "synthetic-retained-session");
    render(<LsoaDashboard />);
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/lsoa/audit-chain",
      expect.objectContaining({ headers: expect.objectContaining({
        "x-test-session": "synthetic-session", "x-lsoa-session-id": "synthetic-retained-session",
      }) })));
    expect(screen.getByTestId("jacob-monitor-identity")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Disconnect" })).toBeTruthy();
    expect(localStorage.getItem("lsoa_session_id")).toBe("synthetic-retained-session");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url) === "/api/lsoa/session")).toBe(false);
    expect(vi.mocked(fetch).mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
  });
});
