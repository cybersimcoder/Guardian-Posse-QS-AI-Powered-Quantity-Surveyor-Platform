import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen, cleanup } from "@testing-library/react";
import { GridPiBridge } from "./GridPiBridge";

describe("GridPiBridge", () => {
  afterEach(cleanup);
  it("renders plain anchors to the Grid fleet and installer routes", () => {
    render(<GridPiBridge />);
    expect(screen.getByTestId("grid-pi-bridge-grid-fleet").getAttribute("href")).toMatch(/\/guardianposse-grid\/pi-fleet$/);
    expect(screen.getByTestId("grid-pi-bridge-grid-installer").getAttribute("href")).toMatch(/\/guardianposse-grid\/installer-pi$/);
    expect(screen.getByRole("navigation", { name: "Grid Pi operations" }).className).toContain("grid-cols-1");
  });
  it("is mounted in KojieHub and PiTelemetry, leaving auth gates in place", () => {
    const kojie = readFileSync("src/pages/KojieHub.tsx", "utf8");
    const tel = readFileSync("src/pages/PiTelemetry.tsx", "utf8");
    expect(kojie).toContain("<GridPiBridge");
    expect(tel).toContain("<GridPiBridge");
    expect(tel).toContain("authSource");
  });
  it("routes are registered in Grid", () => {
    const app = readFileSync("../guardianposse-grid/src/App.tsx", "utf8");
    expect(app).toContain('path="/pi-fleet"');
    expect(app).toContain('path="/installer-pi"');
  });
});
