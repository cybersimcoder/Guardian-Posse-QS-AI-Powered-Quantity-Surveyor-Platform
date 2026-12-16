import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync, existsSync } from "node:fs";
import RetiredDemo from "../RetiredDemo";
vi.mock("@/components/PageMeta", () => ({ PageMeta: () => null }));
afterEach(cleanup);

describe("retired synthetic demonstrations", () => {
  it("explains old bookmarks without fabricating records or performing work", () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    render(<RetiredDemo />);
    expect(screen.getByRole("heading", { name: "This demonstration has been retired." })).toBeTruthy();
    expect(screen.getByText(/No device, historical receipt or installation record was deleted/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Pi Fleet" }).getAttribute("href")).toBe("/pi-fleet");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("handles every retired URL explicitly without importing deleted modules", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    for (const [route, page] of [
      ["/doe-demo", "DoeDemoPage"], ["/visualizer", "Visualizer"], ["/pcm-humanoid-demo", "HumanoidDemo"],
    ]) {
      expect(app).toContain(`<Route path="${route}" component={RetiredDemo} />`);
      expect(app).not.toContain(`import("@/pages/${page}")`);
      expect(existsSync(`src/pages/${page}.tsx`)).toBe(false);
      for (const source of ["src/components/Header.tsx", "src/components/Hero.tsx", "src/components/grid-nav.ts",
        "src/pages/Home.tsx", "src/pages/PcmBot.tsx", "src/pages/PcmBotRoi.tsx"]) {
        expect(readFileSync(source, "utf8"), source).not.toContain(route);
      }
    }
  });
  it("preserves real validators and enrollment entry points", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    for (const [route, page] of [
      ["/bridge", "BridgeDemo"], ["/pipeline", "LivePipeline"], ["/pcm-testbed", "NucleusTestbed"],
      ["/pcm-c2", "NucleusC2Demo"], ["/pi-fleet", "PiFleetDashboard"], ["/installer-pi", "InstallerPiPage"],
      ["/receipts", "ReceiptLedger"], ["/pi-fleet/defense-case", "DefenseCase"],
    ]) expect(app).toContain(`<Route path="${route}" component={${page}} />`);
    const fleet = readFileSync("src/pages/PiFleetDashboard.tsx", "utf8");
    expect(fleet).toContain("<AddPiWizard");
  });
});
