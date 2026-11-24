import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const f = (p: string) => readFileSync(p, "utf8");

describe("Grid carries the approved Guardian QS identity", () => {
  const css = f("src/index.css");
  it("defines a scoped QS brand with sans headings and theme-owned surfaces", () => {
    expect(css).toContain("Space+Grotesk");
    expect(css).toMatch(/\.gp-qs-brand :where\(h1,h2,h3,h4\)/);
    expect(css).toMatch(/\.gp-qs-surface \{ background-color: hsl\(var\(--background\)\)/);
    expect(css).toMatch(/\.gp-qs-card \{ background-color: hsl\(var\(--card\)\)/);
    expect(css).not.toMatch(/\.gp-qs-brand[^{]*\{[^}]*Cormorant/);
  });
  it("header animates the theme surface and keeps its wordmark, PCM layer and nav", () => {
    const h = f("src/components/Header.tsx");
    expect(h).toContain("gp-qs-brand");
    expect(h).toContain('backgroundColor: "hsl(var(--background))"');
    expect(h).toContain("opacity: backgroundOpacity");
    expect(h).not.toContain("rgba(15,23,42,1)");
    expect(h).toContain('data-testid="text-gp-wordmark"');
    expect(h).toContain("guardian-posse-logo.png");
    expect(h).toContain("pcm-header-bg");
    expect(h).toContain("NAV_MENUS.map");
    expect(h).not.toMatch(/brown-federal/i);
  });
  it("hero is QS-styled, keeps PCM grid and the original CTA anchors", () => {
    const hero = f("src/components/Hero.tsx");
    expect(hero).toContain("gp-qs-brand gp-qs-surface");
    expect(hero).toContain("PcmCellGrid");
    expect(hero).toContain('href="#markets"');
    expect(hero).toContain('href="#calculator"');
    expect(hero).toContain("cyber-ai-governance");
    expect(hero).not.toMatch(/brown-federal/i);
  });
  it("bridge keeps its opaque theme-owned cards", () => {
    const b = f("src/components/PiOperationsBridge.tsx");
    expect(b).toContain("gp-qs-surface");
    expect(b).toContain("gp-qs-card");
    expect(b).not.toMatch(/bg-card\/40/);
    expect(f("src/pages/Home.tsx")).toContain("gp-qs-brand gp-qs-surface");
  });
});
