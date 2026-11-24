import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NAV_PANEL, NAV_TRIGGER_BASE, NAV_MOBILE_TRIGGER } from "@workspace/brand-tokens/nav-theme";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("shared Hub and Kojie Tools typography", () => {
  it("keeps portaled menus inside the same UI-font scope", () => {
    expect(NAV_PANEL).toContain("gp-navigation");
    expect(NAV_TRIGGER_BASE).toContain("font-sans");
    expect(NAV_MOBILE_TRIGGER).toContain("font-sans");
    expect(NAV_TRIGGER_BASE + NAV_MOBILE_TRIGGER).not.toContain("font-mono");
  });
  it("uses the same two typography tokens in both applications", () => {
    for (const file of ["../index.css", "../../../kojie-tools/src/index.css"]) {
      const css = source(file);
      expect(css).toContain('@import "@workspace/brand-tokens/typography.css"');
      expect(css).toContain("--font-sans: var(--gp-font-ui)");
      expect(css).toContain("--font-display: var(--gp-font-display)");
    }
  });
  it("does not inject a third label typeface into the calculator menu", () => {
    const menu = source("../../../kojie-tools/src/components/ToolsMenu.tsx");
    expect(menu).toContain('className="gp-navigation"');
    expect(menu).not.toMatch(/Raleway|JetBrains Mono|Space Mono/);
  });
  it("sets one explicit, left-aligned display family for the landing sections", () => {
    const css = source("../components/home/landing.css");
    expect(css).toContain(".qs-landing .qs-landing-inner :is(h1, h2, h3)");
    expect(css).toContain('font-family: "Cormorant Garamond", Georgia, serif');
    expect(css).toContain("text-align: left");
  });
});
