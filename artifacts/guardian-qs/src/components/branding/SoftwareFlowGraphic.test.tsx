import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { SoftwareFlowGraphic } from "./SoftwareFlowGraphic";

describe("SoftwareFlowGraphic", () => {
  it("exposes corrected routes and disclosures", () => {
    const { container } = render(<SoftwareFlowGraphic />);
    const edgeControl = screen.getByRole("link", { name: "Edge Control Center" });
    expect(edgeControl.getAttribute("href")).toBe("/sovereign-hub");
    expect(screen.getByTestId("software-flow-graphic").contains(edgeControl)).toBe(true);
    expect(screen.getByTestId("link-add-a-pi").getAttribute("href")).toBe("/guardianposse-grid/pi-fleet");
    expect(screen.getByTestId("link-guardian-posse-hub").getAttribute("href")).toBe("/kojie");
    expect(screen.getByTestId("flow-link-edge").getAttribute("href")).toBe("/sovereign-hub");
    expect(screen.getByTestId("flow-link-evidence").getAttribute("href")).toBe("/ai-governance-evidence/");
    expect(screen.getByText(/Conceptual topology only/)).toBeTruthy();
    expect(screen.getAllByText(/Human approval stays explicit/)).toBeTruthy();
    expect(container.querySelector("svg[aria-hidden='true']")).toBeTruthy();
  });
});
