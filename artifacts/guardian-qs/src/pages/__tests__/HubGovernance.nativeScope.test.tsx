import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, within } from "@testing-library/react";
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
vi.mock("@/components/NativeBridgeResults", () => ({
  NativeBridgeResults: () => <div data-testid="native-bridge-view" />,
}));
vi.mock("@/components/GovernedConnections", () => ({
  GovernedConnections: () => <div data-testid="governed-connections-view" />,
}));
vi.mock("@/components/GpRelayTelemetry", () => ({
  GpRelayTelemetry: () => <div data-testid="gp-read-only-view" />,
}));
vi.mock("@/components/VerigateOperationalEvidencePanel", () => ({
  VerigateOperationalEvidencePanel: () => <div data-testid="verigate-operational-view" />,
}));
vi.mock("@/components/MacHubEvidencePanel", () => ({
  MacHubEvidencePanel: () => <div data-testid="mac-local-evidence-view" />,
}));
vi.mock("@/components/MacHubNetworkControl", () => ({
  MacHubNetworkControl: ({ localAccount }: { localAccount: boolean }) =>
    <div data-testid={localAccount ? "native-network-view" : "hosted-network-view"}>
      <input aria-label="Network draft fixture" defaultValue="" />
    </div>,
}));
vi.mock("@/components/LocalHubFleetView", () => ({
  LocalHubFleetView: () => <div data-testid="pi-local-fleet" />,
}));
vi.mock("@/components/LocalPiGovernanceTelemetry", () => ({
  LocalPiGovernanceTelemetry: () => <div data-testid="pi-local-governance" />,
}));
vi.mock("@/components/NucleusPipelineSwitch", () => ({
  NucleusPipelineSwitch: () => <div data-testid="nucleus-pipeline-switch-view" />,
}));
vi.mock("@/components/SensorOscilloscopePanel", () => ({
  SensorOscilloscopePanel: () => <div data-testid="sensor-oscilloscope-view" />,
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
    expect(screen.getByTestId("verigate-operational-view")).toBeTruthy();
    expect(screen.getByTestId("nucleus-pipeline-switch-view")).toBeTruthy();
    expect(screen.getByTestId("sensor-oscilloscope-view")).toBeTruthy();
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
  it("keeps actionable setup links outside the workspaces with Guardian Posse branding", () => {
    render(<HubGovernance />);
    expect(screen.getByAltText("Guardian Posse")).toBeTruthy();
    expect(document.title).toBe("Guardian Posse — Mac Hub Operator View");
    const nav = screen.getByRole("navigation", { name: "Hub telemetry and governance destinations" });
    for (const [name, href] of [
      ["Add a Pi", "/pi-crossover-provision"], ["Full Hub installation", "/full-hub-install"],
      ["CRTA Certificates", "/crta-certificates"], ["Governance Chains", "/governance-chains"],
      ["VeriGate Admission Prep", "/verigate-admission"], ["Nucleus", "/nucleus-codec-attestation"],
    ]) expect(within(nav).getByRole("link", { name }).getAttribute("href")).toBe(href);
  });
  it("switches every workspace while retaining draft inputs and keeping relay navigation usable", () => {
    render(<HubGovernance />);
    const select = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0, ctrlKey: false });
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    select("Connections");
    expect(within(screen.getByRole("tabpanel")).getByTestId("governed-connections-view")).toBeTruthy();
    select("Telemetry");
    expect(within(screen.getByRole("tabpanel")).getByTestId("gp-read-only-view")).toBeTruthy();
    select("Pi & Network");
    expect(screen.getByRole("tab", { name: "Pi & Network" }).getAttribute("aria-selected")).toBe("true");
    const field = screen.getByRole("textbox", { name: "Network draft fixture" });
    fireEvent.change(field, { target: { value: "retained operator draft" } });
    select("Governance");
    expect(within(screen.getByRole("tabpanel")).getByTestId("project-governor-view")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Network draft fixture" })).toBeNull();
    select("Pi & Network");
    expect(screen.getByRole("textbox", { name: "Network draft fixture" })).toHaveProperty("value", "retained operator draft");
    fireEvent.click(screen.getByRole("link", { name: "GP Relay Telemetry" }));
    expect(screen.getByRole("tab", { name: "Telemetry" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });
});