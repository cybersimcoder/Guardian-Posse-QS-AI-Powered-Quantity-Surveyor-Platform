import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
vi.mock("@/lib/api", () => ({
  useGetFpeProject: () => ({ data: undefined }),
  getGetFpeProjectQueryKey: (id: number) => ["project", id],
}));
import { FpeShell } from "./shell";

afterEach(cleanup);
describe("Forward Plans navigation scope", () => {
  it("retains Baseline Studio and the preceding navigation without the removed tool links", () => {
    render(<FpeShell><p>Project content</p></FpeShell>);
    expect(screen.getAllByRole("link", { name: /Baseline Studio/ }).every(link => link.getAttribute("href") === "/baseline-studio")).toBe(true);
    expect(screen.getAllByRole("link", { name: "Pi Fleet" }).every(link => link.getAttribute("href") === "/pi-fleet")).toBe(true);
    expect(screen.queryByRole("link", { name: "SovereignPi" })).toBeNull();
    for (const label of ["Pen Testing Pi", "Sovereign Pi Connect", "Signed Pi Fleet", "Products catalogue", "SpiderClaw Standalone"]) {
      expect(screen.queryByRole("link", { name: new RegExp(label) })).toBeNull();
    }
    expect(screen.getByText("Project content")).toBeTruthy();
  });
  it("keeps Guardian Posse branding, paid positioning and ecosystem destinations", () => {
    render(<FpeShell><p>Project content</p></FpeShell>);
    expect(screen.getByAltText("Guardian Posse").getAttribute("src")).toBe("/guardian-posse-logo.png");
    expect(screen.getByText("Commercially licensed product")).toBeTruthy();
    for (const [name, href] of [
      ["PCM Chain", "/kojie-tools/audit-trail"],
      ["AI Governance Evidence", "/ai-governance-evidence/"],
    ]) expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
    for (const name of ["Trust", "Nucleus", "About", "Products"]) expect(screen.queryByRole("link", { name })).toBeNull();
    expect(screen.queryByText("Controls link nominal")).toBeNull();
    expect(screen.queryByText("OFFENSE")).toBeNull();
  });
});
