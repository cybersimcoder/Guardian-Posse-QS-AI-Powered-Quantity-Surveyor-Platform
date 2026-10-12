import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HubGovernance from "../HubGovernance";

const mode = vi.hoisted(() => ({ offline: true }));
vi.mock("@/lib/authContext", () => ({
  get isOfflineMode() { return mode.offline; },
}));
vi.mock("@/components/LocalHubOperatorSession", () => ({
  LocalHubOperatorSession: ({ children }: { children: React.ReactNode }) =>
    <div data-testid="local-boundary">{children}</div>,
}));
vi.mock("@/components/NucleusOperatorTelemetry", () => ({
  NucleusOperatorTelemetry: () => <div data-testid="nucleus-view" />,
}));
vi.mock("@/components/HubGovernanceTelemetry", () => ({
  HubGovernanceTelemetry: () => <div data-testid="project-governor-view" />,
}));
vi.mock("@/components/GpRelayTelemetry", () => ({
  GpRelayTelemetry: () => <div data-testid="gp-read-only-view" />,
}));
vi.mock("@/components/MacHubEvidencePanel", () => ({
  MacHubEvidencePanel: () => <div data-testid="mac-local-evidence-view" />,
}));
vi.mock("@/components/MacHubNetworkControl", () => ({
  MacHubNetworkControl: ({ localAccount }: { localAccount: boolean }) =>
    <div data-testid={localAccount ? "native-network-view" : "hosted-network-view"} />,
}));
vi.mock("@/components/LocalHubFleetView", () => ({
  LocalHubFleetView: () => <div data-testid="pi-local-fleet" />,
}));
vi.mock("@/components/LocalPiGovernanceTelemetry", () => ({
  LocalPiGovernanceTelemetry: () => <div data-testid="pi-local-governance" />,
}));
afterEach(() => { cleanup(); mode.offline = true; });
describe("native operator source separation", () => {
  it("mounts the separately owned local project path without inferring Clerk/email ownership", () => {
    render(<HubGovernance />);
    expect(screen.getByTestId("local-boundary")).toBeTruthy();
    expect(screen.getByTestId("native-network-view")).toBeTruthy();
    expect(screen.getByTestId("nucleus-view")).toBeTruthy();
    expect(screen.getByTestId("mac-local-evidence-view")).toBeTruthy();
    expect(screen.getByTestId("local-governor-identity-gap").textContent).toMatch(/no Clerk\/email binding/);
    expect(screen.getByTestId("project-governor-view")).toBeTruthy();
    expect(screen.getByTestId("gp-read-only-view")).toBeTruthy();
    expect(screen.getByTestId("pi-local-fleet")).toBeTruthy();
    expect(screen.getByTestId("pi-local-governance")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Hub telemetry and governance destinations" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "PCM & Codebooks" }).getAttribute("href")).toBe("/pcm4-stack");
    expect(screen.getByRole("link", { name: "Fleet Telemetry" }).getAttribute("href")).toBe("/fleet-live");
  });
  it("retains existing Clerk-session project reads without mounting the local-token bridge", () => {
    mode.offline = false;
    render(<HubGovernance />);
    expect(screen.queryByTestId("local-boundary")).toBeNull();
    expect(screen.getByTestId("project-governor-view")).toBeTruthy();
    expect(screen.getByTestId("gp-read-only-view")).toBeTruthy();
    expect(screen.queryByTestId("mac-local-evidence-view")).toBeNull();
    expect(screen.queryByTestId("local-governor-identity-gap")).toBeNull();
    expect(screen.queryByTestId("pi-local-fleet")).toBeNull();
    expect(screen.queryByTestId("pi-local-governance")).toBeNull();
    expect(screen.getByRole("link", { name: "PCM & Codebooks" }).getAttribute("href")).toBe("/pcm4-stack");
  });
});