import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync(path.resolve("src/components/Header.tsx"), "utf8");

describe("Header navigation contract", () => {
  it("removes the Compliance menu and retired navigation entries", () => {
    expect(source).not.toContain("id: 'compliance'");
    expect(source).not.toContain("label: 'Compliance'");
    expect(source).not.toContain("label: 'Virtual Switch Proof'");
    expect(source).not.toContain("label: 'Sovereign Platform Mesh'");
  });

  it("keeps the PQC suite under Tools", () => {
    const toolsStart = source.indexOf("id: 'tools'");
    const piStart = source.indexOf("id: 'pi'");
    const tools = source.slice(toolsStart, piStart);

    expect(toolsStart).toBeGreaterThan(-1);
    expect(piStart).toBeGreaterThan(toolsStart);
    expect(tools).toContain("heading: 'PQC Secure Comms'");
    expect(tools).toContain("href: '/secure-comms'");
    expect(tools).toContain("href: '/pq-messenger'");
    expect(tools).toContain("href: '/pqc-video-stream'");
    expect(tools).toContain("href: '/sovereign-messenger-service'");
    expect(tools).toContain("href: '/secure-meet'");
    expect(tools).toContain("href: '/pqc-manifest'");
  });

  it("describes Defense Case as synthetic telemetry rather than a document handout", () => {
    const defenseCase = source.split("\n").find(line => line.includes("href: '/pi-fleet/defense-case'"));
    expect(defenseCase).toContain("Synthetic Pi Fleet control-path telemetry replay");
    expect(defenseCase).toContain("no live enforcement claim");
    expect(defenseCase).not.toMatch(/handout|authenticated|user-authored|uploaded.document/i);
  });

  it("removes Products and ROI nav, features the Full Hub install", () => {
    expect(source).not.toContain("id: 'products'");
    expect(source).not.toContain('PRODUCTS ↗');
    expect(source).not.toContain("heading: 'ROI Calculators'");
    expect(source).not.toContain("heading: 'Vertical ROI'");
    expect(source).not.toContain("href: '/ato-roi-calculator'");
    expect(source).toContain("label: 'Full Hub Install & Verify'");
    expect(source).toMatch(/href: '\/kojie-hub',\s*external: true/);
    expect(source).toMatch(/href: '\/lsoa'.*external: true/);
  });
});
