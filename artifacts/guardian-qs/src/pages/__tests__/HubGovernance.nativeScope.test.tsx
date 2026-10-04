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
afterEach(() => { cleanup(); mode.offline = true; });
describe("native operator source separation", () => {
  it("retains independent local telemetry but never mounts project reads with a platform account", () => {
    render(<HubGovernance />);
    expect(screen.getByTestId("local-boundary")).toBeTruthy();
    expect(screen.getByTestId("nucleus-view")).toBeTruthy();
    expect(screen.getByTestId("local-governor-identity-gap").textContent).toMatch(/verified binding/);
    expect(screen.queryByTestId("project-governor-view")).toBeNull();
  });
  it("retains existing Clerk-session project reads without mounting the local-token bridge", () => {
    mode.offline = false;
    render(<HubGovernance />);
    expect(screen.queryByTestId("local-boundary")).toBeNull();
    expect(screen.getByTestId("project-governor-view")).toBeTruthy();
    expect(screen.queryByTestId("local-governor-identity-gap")).toBeNull();
  });
});