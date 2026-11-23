import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PROJECT_PATH, MARSSIM_SCOPE_NOTE, BRAND_BASELINE } from "@workspace/brand-tokens/brand-baseline";

const root = resolve(__dirname, "../../../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

describe("shared nuclear-yellow brand baseline (opt-in)", () => {
  const css = read("lib/brand-tokens/src/nuclear-baseline.css");
  it("keeps LSOA green and adds nuclear yellow tokens", () => {
    expect(css).toContain("--gp-lsoa-green: #00c8a0");
    expect(css).toContain("--gp-nuclear-yellow: #ffd23f");
    expect(BRAND_BASELINE.minBodyPx).toBeGreaterThanOrEqual(16);
  });
  it("is scoped: every non-token rule targets a gp- class or a media block", () => {
    const body = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:root\s*\{[^}]*\}/, "");
    const selectors = [...body.matchAll(/(^|\})\s*([^@{}][^{}]*)\{/g)].map(m => m[2].trim());
    for (const sel of selectors.filter(x => !x.startsWith("@"))) expect(sel).toMatch(/\.gp-/);
  });
  it("enforces a 16px body floor and visible focus inside the scope", () => {
    expect(css).toMatch(/\.gp-nuclear-brand :where\(p, li[^)]*\)\s*\{\s*font-size: max\(16px/);
    expect(css).toMatch(/:focus-visible\s*\{\s*outline: 3px solid var\(--gp-nuclear-yellow\)/);
    expect(css).toContain("prefers-reduced-motion");
  });
  it("trefoil is a brand mark, not a warning", () => {
    const t = read("lib/brand-tokens/src/Trefoil.tsx");
    const code = t.replace(/\/\*\*[\s\S]*?\*\//, "");
    expect(code).not.toMatch(/caution|warning|certif/i);
    expect(t).toContain('aria-hidden');
  });
  it("is exported without replacing existing tenant palettes", () => {
    const pkg = JSON.parse(read("lib/brand-tokens/package.json"));
    expect(pkg.exports["./palette.css"]).toBeDefined();
    expect(pkg.exports["./nuclear-baseline.css"]).toBe("./src/nuclear-baseline.css");
    expect(read("lib/brand-tokens/src/palette.css")).toContain("--gp-neon-cyan: #00e5ff");
  });
});

describe("project-first content", () => {
  it("intake preserves start-project intent and delivery is labelled a demo", async () => {
    const { START_PROJECT_HREF: qsHref } = await import("@/lib/startProjectIntent");
    const intake = PROJECT_PATH.find(s => s.id === "intake")!;
    expect(intake.href).toBe(qsHref);
    expect(read("lib/brand-tokens/src/ProjectPath.tsx")).toContain('s.id === "intake" ? onIntake');
    expect(read("artifacts/guardian-qs/src/pages/hub.tsx")).toContain("onIntake={rememberStartProjectIntent}");
    const delivery = PROJECT_PATH.find(s => s.id === "delivery")!;
    expect(delivery.linkLabel).toMatch(/demo/i);
    expect(delivery.body).toMatch(/not a production export/);
  });
  it("five-step grid reflows to one column at 320px", () => {
    expect(read("lib/brand-tokens/src/nuclear-baseline.css")).toContain("minmax(min(100%, 13rem), 1fr)");
  });
  it("scopes green identity tokens and readable floors to the opt-in class", () => {
    const css = read("lib/brand-tokens/src/nuclear-baseline.css");
    expect(css).toMatch(/\.gp-nuclear-brand \{[^}]*--primary: 168 100% 39%/);
    expect(css).toMatch(/font-size: max\(14px/);
    expect(css).toMatch(/min-height: 44px/);
    expect(read("lib/brand-tokens/src/palette.css")).not.toContain("gp-nuclear-brand");
  });
  it("orders intake, requirements, tools, review, delivery with real routes", () => {
    expect(PROJECT_PATH.map(s => s.id)).toEqual(["intake", "requirements", "tools", "review", "delivery"]);
    for (const s of PROJECT_PATH) expect(s.href.startsWith("/")).toBe(true);
    const app = read("artifacts/guardian-qs/src/App.tsx");
    for (const r of ["/dashboard", "/cyber-doc-upload", "/products", "/office-governance-demo"]) expect(app).toContain(`"${r}"`);
  });
  it("MARSSIM/MARSAME note separates software support from authority", () => {
    for (const w of ["MARSSIM", "MARSAME", "do not approve a site", "calibrate", "release authority", "certify"]) expect(MARSSIM_SCOPE_NOTE).toContain(w);
  });
  it("QS hub, office demo and KojieHub opt in; links preserved", () => {
    const hub = read("artifacts/guardian-qs/src/pages/hub.tsx");
    expect(hub).toContain("evidence-brand gp-nuclear-brand");
    expect(hub).toContain('"gp-nuclear-brand relative min-h-screen');
    expect(hub).toContain("<ProjectPath hrefs={{ intake: START_PROJECT_HREF }}");
    expect(hub).toContain('data-testid="hero-start-project"');
    expect(hub).toContain("text-availability");
    const office = read("artifacts/guardian-qs/src/pages/office-governance-demo.tsx");
    expect(office).toContain("gp-nuclear-brand");
    expect(office).toContain("MARSSIM_SCOPE_NOTE");
    expect(office).toContain('data-testid="button-run-demo"');
    expect(read("artifacts/guardian-qs/src/pages/KojieHub.tsx")).toContain("gp-nuclear-brand");
  });
  it("Grid opts in and keeps the QS brand anchors", () => {
    const home = read("artifacts/guardianposse-grid/src/pages/Home.tsx");
    expect(home).toContain("<ProjectPath");
    expect(home).toContain("LOCAL_HUB_MODE ?");
    const hero = read("artifacts/guardianposse-grid/src/components/Hero.tsx");
    expect(hero).toContain("gp-nuclear-brand");
    expect(hero).toContain('href="#markets"');
    expect(read("artifacts/guardianposse-grid/src/index.css")).toContain("nuclear-baseline.css");
    expect(home).toContain("gp-qs-brand gp-qs-surface gp-nuclear-brand");
    const header = read("artifacts/guardianposse-grid/src/components/Header.tsx");
    expect(header).toContain("gp-qs-brand gp-nuclear-brand fixed");
    expect(header).toContain("header-green-rule");
    expect(header).toContain('data-testid="text-gp-wordmark"');
    expect(header).toContain("gp-control-icon");
  });
});
