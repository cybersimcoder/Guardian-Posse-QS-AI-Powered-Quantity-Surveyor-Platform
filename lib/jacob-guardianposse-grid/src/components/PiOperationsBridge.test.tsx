import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { PiOperationsBridge } from "./PiOperationsBridge";
import { PI_BRIDGE_LINKS } from "@/lib/piOperationsLinks";

const app = readFileSync("src/App.tsx", "utf8");
const src = (p: string) => readFileSync(p, "utf8");

describe("PiOperationsBridge", () => {
  afterEach(() => { cleanup(); localStorage.removeItem("gp.grid.qs-hub-origin"); });
  it("uses plain anchors to root-mounted QS routes", () => {
    render(<PiOperationsBridge />);
    for (const [id, href] of [["qs-telemetry", "/pi-telemetry"], ["qs-readiness", "/mac-hub-readiness"],
      ["qs-install", "/full-hub-install"], ["qs-crossover", "/pi-crossover-provision"], ["qs-fleet-ops", "/fleet-ops-panel"]]) {
      expect(screen.getByTestId(`pi-bridge-${id}`).getAttribute("href")).toBe(href);
    }
  });
  it("omits the current page and keeps the other Grid page", () => {
    render(<PiOperationsBridge current="pi-fleet" />);
    expect(screen.queryByTestId("pi-bridge-grid-fleet")).toBeNull();
    expect(screen.getByTestId("pi-bridge-grid-installer").getAttribute("href")).toMatch(/\/installer-pi$/);
  });
  it("Grid targets are registered routes", () => {
    for (const l of PI_BRIDGE_LINKS.filter(l => l.app === "grid")) expect(app).toContain(`path="${l.path}"`);
  });
  it("requires an explicit QS address in native mode and keeps Grid links usable", () => {
    render(<PiOperationsBridge localHubMode />);
    expect(screen.getByTestId("pi-bridge-qs-telemetry").getAttribute("href")).toBeNull();
    expect(screen.getByTestId("pi-bridge-qs-telemetry").getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByTestId("pi-bridge-grid-fleet").getAttribute("href")).toMatch(/\/pi-fleet$/);
    fireEvent.change(screen.getByLabelText("QS Hub address on your network"), {
      target: { value: "http://192.168.4.20:55173" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Use address" }));
    expect(screen.getByTestId("pi-bridge-qs-telemetry").getAttribute("href"))
      .toBe("http://192.168.4.20:55173/pi-telemetry");
    expect(localStorage.getItem("gp.grid.qs-hub-origin")).toBe("http://192.168.4.20:55173");
  });
  it("rejects credential-bearing addresses and supports clearing a saved preference", () => {
    localStorage.setItem("gp.grid.qs-hub-origin", "http://hub.example:55173");
    render(<PiOperationsBridge localHubMode />);
    const input = screen.getByLabelText("QS Hub address on your network");
    fireEvent.change(input, { target: { value: "http://user:password@hub.example" } });
    fireEvent.click(screen.getByRole("button", { name: "Use address" }));
    expect(screen.getByRole("status").textContent).toContain("without credentials");
    expect(screen.getByTestId("pi-bridge-qs-telemetry").getAttribute("href"))
      .toBe("http://hub.example:55173/pi-telemetry");
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Use address" }));
    expect(screen.getByTestId("pi-bridge-qs-telemetry").getAttribute("href")).toBeNull();
    expect(localStorage.getItem("gp.grid.qs-hub-origin")).toBeNull();
  });
  it("is single-column on mobile and distinguishes observation from enrollment", () => {
    render(<PiOperationsBridge />);
    expect(screen.getByRole("navigation", { name: "Pi operations" }).innerHTML).toContain("grid-cols-1");
    expect(screen.getByTestId("pi-bridge-qs-telemetry").textContent).toContain("Status and enrollment");
    expect(screen.getByTestId("pi-bridge-qs-readiness").textContent).toContain("Read-only");
  });
  it("is mounted on Home, installer-pi and pi-fleet without touching auth", () => {
    expect(src("src/pages/Home.tsx")).toContain("<PiOperationsBridge");
    expect(src("src/pages/InstallerPiPage.tsx")).toContain('<PiOperationsBridge current="installer-pi"');
    const fleet = src("src/pages/PiFleetDashboard.tsx");
    expect(fleet).toContain('<PiOperationsBridge current="pi-fleet"');
    expect(fleet).toContain("Local Hub sign-in required");
  });
});
