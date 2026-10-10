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
    expect(screen.getByRole("link", { name: /Baseline Studio/ }).getAttribute("href")).toBe("/baseline-studio");
    expect(screen.getByRole("link", { name: "SovereignPi" }).getAttribute("href")).toBe("/upgrades");
    for (const label of ["Pen Testing Pi", "Sovereign Pi Connect", "Signed Pi Fleet", "Products catalogue", "SpiderClaw Standalone"]) {
      expect(screen.queryByRole("link", { name: new RegExp(label) })).toBeNull();
    }
    expect(screen.getByText("Project content")).toBeTruthy();
  });
});
