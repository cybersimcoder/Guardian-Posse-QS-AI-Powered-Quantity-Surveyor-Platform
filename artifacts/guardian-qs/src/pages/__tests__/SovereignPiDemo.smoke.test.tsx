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

  it("connects hub telemetry while accurately limiting the ARM64 installer claim", async () => {
    const { default: SovereignPiDemo } = await import("../SovereignPiDemo");
    render(<SovereignPiDemo />);
    expect(screen.getByRole("link", { name: /Open Hub Telemetry/i }).getAttribute("href")).toBe("/pi-telemetry?tab=topology");
    expect(screen.getByRole("link", { name: /View Stream Tab/i }).getAttribute("href")).toBe("/pi-telemetry?tab=stream");
    expect(screen.getByLabelText(/ARM64 Pi release unavailable from this x64 build/i)).not.toBeNull();
    expect(screen.getByText(/LAN auto-discovery and direct peer-to-peer transport are not implemented/i)).not.toBeNull();
  });
});