import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JacobIdentity } from "@workspace/brand-tokens/JacobIdentity";
import { JacobWorkspaceShell } from "@workspace/jacob-shell";

afterEach(cleanup);
const root = resolve(process.cwd(), "../..");

describe("Jacob identity surfaces", () => {
  it("uses a local, high-density, decorative character next to the identity label", () => {
    render(<JacobIdentity size={34} />);
    const img = screen.getByTestId("img-jacob-identity");
    expect(img.getAttribute("src")).toContain("jacob-icon-256.png");
    expect(img.getAttribute("src")).not.toMatch(/^https?:/);
    expect(img.getAttribute("width")).toBe("256");
    expect(img.getAttribute("height")).toBe("256");
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("aria-hidden")).toBe("true");
    expect(img.style.width).toBe("34px");
    expect(screen.queryByRole("img")).toBeNull();
  });
  it("replaces both header and sidebar J tiles without changing their destinations", () => {
    render(<JacobWorkspaceShell currentPath="/jacob"><p>Project tools</p></JacobWorkspaceShell>);
    for (const id of ["link-jacob-home", "link-jacob-home-rail"]) {
      const link = screen.getByTestId(id);
      expect(link.getAttribute("href")).toBe("/jacob");
      expect(link.querySelector("img")?.getAttribute("src")).toContain("jacob-icon-256.png");
      expect(link.querySelector("img")?.style.width).toBe("2.5rem");
      expect(link.textContent).toContain("Jacob");
    }
    expect(screen.queryByText(/^J$/)).toBeNull();
    fireEvent.click(screen.getByTestId("button-jacob-menu"));
    expect(screen.getByTestId("jacob-shell").getAttribute("data-drawer")).toBe("open");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("jacob-shell").getAttribute("data-drawer")).toBe("closed");
  });
  it("uses base-aware browser icons while retaining the organization logo", () => {
    const html = readFileSync(resolve(root, "artifacts/guardian-qs/index.html"), "utf8");
    expect(html).toContain('href="%BASE_URL%jacob-icons/jacob-32.png"');
    expect(html).toContain('href="%BASE_URL%jacob-icons/jacob-180.png"');
    expect(html).toContain('"logo":"https://guardianposse.com/guardian-posse-logo.png"');
  });
  it("keeps non-Jacob and customer auth logos separate from Jacob identity", () => {
    const app = readFileSync(resolve(root, "artifacts/guardian-qs/src/App.tsx"), "utf8");
    expect(app).toMatch(/jacob\s*\?\s*<JacobIdentity/);
    expect(app).toContain("guardian-posse-logo");
    expect(app).toContain("Brown");
  });
});
