import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { SoftwareFlowGraphic } from "./SoftwareFlowGraphic";

describe("SoftwareFlowGraphic", () => {
  it("exposes corrected routes, honest boundaries, and downloadable SVG", () => {
    const { container } = render(<SoftwareFlowGraphic />);
    const jacobSetup = screen.getByTestId("link-flow-jacob-setup");
    expect(jacobSetup.getAttribute("href")).toBe("/lsoa-desktop-agent/#install");
    const edgeControl = screen.getByRole("link", { name: "Edge Control Center" });
    expect(edgeControl.getAttribute("href")).toBe("/sovereign-hub");
    expect(screen.getByTestId("software-flow-graphic").contains(edgeControl)).toBe(true);
    expect(screen.getByTestId("link-operator-workspace-grid").getAttribute("href")).toBe("/guardianposse-grid/");
    expect(screen.getByTestId("link-add-a-pi").getAttribute("href")).toBe("/guardianposse-grid/pi-fleet");
    expect(screen.getByTestId("link-nucleus-telemetry").getAttribute("href")).toBe("/guardianposse-grid/nucleus-telemetry");
    expect(screen.getByTestId("link-guardian-posse-hub").getAttribute("href")).toBe("/kojie");
    expect(screen.getByTestId("flow-link-edge").getAttribute("href")).toBe("/sovereign-hub");
    expect(screen.getByTestId("flow-link-evidence").getAttribute("href")).toBe("/ai-governance-evidence/");
    const svgDownload = screen.getByTestId("link-download-architecture-svg");
    expect(svgDownload.getAttribute("href")).toBe("/guardian-posse-governance-architecture.svg");
    expect(svgDownload.hasAttribute("download")).toBe(true);
    expect(screen.getByText(/Conceptual topology only/)).toBeTruthy();
    expect(screen.getAllByText(/Human approval stays explicit/)).toBeTruthy();
    expect(screen.getByText(/Nucleus NC2 decoder/)).toBeTruthy();
    expect(screen.getByText(/PQCB v2 ML-DSA-65 receipt signatures are implemented/)).toBeTruthy();
    expect(screen.getByText(/never drawn across a true air gap/)).toBeTruthy();
    expect(screen.getByText(/No certification claimed/)).toBeTruthy();
    expect(container.querySelector("svg[aria-hidden='true']")).toBeTruthy();
  });
});
