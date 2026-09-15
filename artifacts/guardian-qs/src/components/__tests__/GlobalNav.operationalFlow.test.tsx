import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const navSource = readFileSync(
  resolve(process.cwd(), "src/components/layout/GlobalNav.tsx"),
  "utf8",
);

describe("GlobalNav — operational flow curation", () => {
  it("puts the remaining workflow menus in an operator-first order", () => {
    for (const group of [
      "① Orient & Set Up",
      "② Control the Schedule",
      "③ Control Cost & Risk",
      "② Assess Field Compliance",
      "③ Calculate & Plan Work",
      "④ Run Specialist Tools",
      "① Configure Agent Operations",
      "② Run Local AI Tools",
      "① Run Local Operations",
      "② Govern Fleet & Sites",
      "③ Administer & Audit",
    ]) {
      expect(navSource).toContain(`label: "${group}"`);
    }
  });

  it("keeps reference, demo, and duplicate launch material out of primary workflow menus", () => {
    for (const removedEntry of [
      "BFS Partner Capstone",
      "Robot Governance Overview",
      "Cybersecurity Demo Station",
      "SovereignPi Demo",
      "Pi ROI Calculator",
      "Live Demo Dashboard",
      'name: "SpiderClaw V2"',
      'name: "GP Friends™"',
      'name: "VeriGate Receipts"',
    ]) {
      expect(navSource).not.toContain(removedEntry);
    }
  });

  it("retains the direct operational entry points that replace removed duplicates", () => {
    for (const retainedEntry of [
      "PM & Controls Hub",
      "NRC Compliance Review",
      "Initial Hub Setup",
      "Configure Codebook",
      "Start Secure Video Call",
      "Evidence Collection",
      "Sovereign Desktop Agent",
    ]) {
      expect(navSource).toContain(retainedEntry);
    }
  });

  it("surfaces the standalone Sovereign WL Composer in Apps and fleet governance", () => {
    expect(navSource).toContain(
      '{ name: "Sovereign WL Composer",    path: "/sovereign-wl-composer/",     icon: Layers,       external: true }',
    );
    expect(navSource).toContain(
      '{ name: "Sovereign WL Composer",  path: "/sovereign-wl-composer/",     icon: Layers, external: true }',
    );
  });

  it("exposes the commercial catalogue without replacing operational SpiderClaw tools", () => {
    expect(navSource).toContain('label: "Products"');
    expect(navSource).toContain('path: "/products"');
    expect(navSource).toContain(
      '{ name: "SpiderClaw Standalone",        path: "/guardianposse-grid/spiderclaw-standalone",     icon: Shield,      external: true }',
    );
    expect(navSource).toContain('path: "/spiderclaw-agent-hub"');
    expect(navSource).not.toContain('path: "/guardianposse-grid/get-spiderclaw"');
  });
});