import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { PROJECT_PATH } from "@workspace/brand-tokens/brand-baseline";
import { ProjectIntakeLink } from "./ProjectIntakeLink";
import { PiOperationsBridge } from "./PiOperationsBridge";

afterEach(() => { cleanup(); localStorage.removeItem("gp.grid.qs-hub-origin"); });
describe("Grid project intake across deployments", () => {
  it("renders the shared cloud destination with project intent", () => {
    render(<ProjectIntakeLink localHubMode={false} />);
    expect(screen.getByTestId("link-grid-start-project").getAttribute("href")).toBe(PROJECT_PATH[0].href);
    expect(PROJECT_PATH[0].href).toBe("/dashboard?start=project");
    expect(readFileSync("src/components/Hero.tsx", "utf8")).toContain("<ProjectIntakeLink />");
  });
  it("hands native users to the existing bridge, then preserves intent on the configured QS origin", () => {
    render(<><ProjectIntakeLink localHubMode /><PiOperationsBridge localHubMode /></>);
    expect(screen.getByTestId("link-grid-start-project").getAttribute("href")).toBe("#pi-operations");
    expect(document.getElementById("pi-operations")).not.toBeNull();
    const target = screen.getByTestId("pi-bridge-qs-projects");
    expect(target.getAttribute("href")).toBeNull();
    expect(target.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(screen.getByLabelText("QS Hub address on your network"), { target: { value: "http://192.168.4.20:5173" } });
    fireEvent.click(screen.getByRole("button", { name: "Use address" }));
    expect(target.getAttribute("href")).toBe("http://192.168.4.20:5173/dashboard?start=project");
  });
  it("keeps cloud bridge project handoff root-mounted", () => {
    render(<PiOperationsBridge localHubMode={false} />);
    expect(screen.getByTestId("pi-bridge-qs-projects").getAttribute("href")).toBe("/dashboard?start=project");
  });
});
