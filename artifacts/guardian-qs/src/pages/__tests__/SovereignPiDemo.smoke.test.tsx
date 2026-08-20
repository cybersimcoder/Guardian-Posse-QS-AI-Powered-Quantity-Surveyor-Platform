import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false, apiSessionStatus: "unavailable" }),
}));

afterEach(cleanup);

describe("SovereignPiDemo — smoke", () => {
  it("renders a transparent connected-telemetry unavailable state", async () => {
    const { default: SovereignPiDemo } = await import("../SovereignPiDemo");
    render(<SovereignPiDemo />);
    expect(screen.getByRole("heading", { name: "SovereignPi Demo" })).not.toBeNull();
    expect(screen.getByText(/Connected telemetry is unavailable/i)).not.toBeNull();
  });

  it("connects all existing PI telemetry views and the standalone bundle", async () => {
    const { default: SovereignPiDemo } = await import("../SovereignPiDemo");
    render(<SovereignPiDemo />);
    expect(screen.getByRole("link", { name: /Open Mesh Admin/i }).getAttribute("href")).toBe("/pi-telemetry?tab=topology");
    expect(screen.getByRole("link", { name: /View Stream Tab/i }).getAttribute("href")).toBe("/pi-telemetry?tab=stream");
    expect(screen.getByRole("link", { name: /Download Standalone Bundle/i }).getAttribute("href"))
      .toBe("/api/kojie/sovereignpi-standalone-bundle");
  });
});