import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("Evidence-derived brand transfer", () => {
  const hub = read("pages/hub.tsx");
  const nav = read("components/layout/GlobalNav.tsx");
  const app = read("App.tsx");
  const directory = read("components/home/EcosystemDirectory.tsx");
  const flow = read("components/branding/SoftwareFlowGraphic.tsx");

  it("keeps Guardian Posse primary and BFS artwork with full aspect", () => {
    expect(hub).toContain("guardian-posse-logo.png");
    expect(hub).toMatch(/brown-federal-services-logo-transparent\.png[\s\S]{0,200}h-14 w-14 sm:h-20 sm:w-20 object-contain/);
    expect(nav).toContain("img-bfs-logo");
    expect(nav).toContain("brown-federal-services-logo-transparent.png");
    expect(app).toContain("brown-federal-mark.svg");
    expect(app).toContain("text-auth-brand");
  });
  it("retains operational links", () => {
    expect(hub).toContain("hero-contact-us");
    for (const id of ["hero-ai-governance-evidence", "hero-catalogue", "hero-open-hub", "hero-add-a-pi"]) expect(hub).not.toContain(id);
    expect(hub).toContain('href="/products"');
    expect(hub).toContain("<SoftwareFlowGraphic />");
    expect(hub).toContain("/ai-governance-evidence/ai-governor");
    expect(hub).toContain("<EcosystemDirectory");
    expect(directory).toContain("home-full-library");
  });
  it("retains faded PCM squares and a separate readable schematic", () => {
    expect(hub).toMatch(/landing-pcm-layer[\s\S]{0,200}PcmCellGrid/);
    expect(hub).toContain("<SoftwareFlowGraphic />");
    expect(flow).toContain("System coordination");
    expect(hub).toContain("opacity-35");
    expect(nav).toContain("PcmCellGrid");
  });
  it("scopes brand styles and keeps responsive nav", () => {
    expect(read("index.css")).toContain(".evidence-brand");
    expect(nav).toContain("evidence-brand");
    expect(nav).toContain("hidden md:flex");
    expect(nav).toContain("Menu");
  });
  it("keeps readable lower content and the extracted operational directory", () => {
    expect(hub).toContain("home-action-row");
    expect(directory).toContain("home-library-surface");
    expect(directory).toContain("bg-[#0d1830]/90");
    expect(hub).not.toContain("bg-card/40 p-7");
    expect(hub).toContain("button-toggle-library");
    expect(hub).toContain("button-request-demo");
  });
});
