import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");
describe("Grid follows the current QS forest identity", () => {
  it("uses the shared forest grid with Inter UI and Cormorant headings", () => {
    const css = read("src/index.css");
    expect(css).toContain("@workspace/brand-tokens/forest-chrome.css");
    expect(css).toContain("family=Inter:");
    expect(css).toContain("--app-font-sans: 'Inter'");
    expect(css).toContain(".gw-display { font-family: 'Cormorant Garamond'");
    expect(css).toContain("background-image: var(--gp-forest-grid)");
    expect(css).toContain("--destructive: 0 84% 60%");
    expect(css).toMatch(/\.gp-welcome-title \{ font-family: 'Cormorant Garamond'/);
  });
  it("keeps Grid identity and removes unsupported synthetic hero claims", () => {
    const hero = read("src/components/Hero.tsx");
    expect(hero).toContain('data-testid="grid-hero"');
    expect(hero).not.toMatch(/CRTA_ROWS|18\.4 Mbps|89\.3%|See Governance Demos|SatelliteTelemetryPanel/);
    expect(read("src/components/Header.tsx")).toContain('data-testid="text-gp-wordmark"');
    expect(read("src/pages/Home.tsx")).not.toMatch(/DeploymentShowcaseModal|GpStackModal|In 24 hours/);
  });
});
