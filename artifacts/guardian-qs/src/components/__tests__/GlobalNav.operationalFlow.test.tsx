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
      "② Assess Field Compliance",
      "③ Calculate & Plan Work",
      "④ Run Specialist Tools",
      "Observe current systems",
      "Governed installation",
      "Command",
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
      "NRC Compliance Review",
      "Start Secure Video Call",
      "Pi Fleet Telemetry",
      "Package Installer",
    ]) {
      expect(navSource).toContain(retainedEntry);
    }
  });

  it("removes obsolete Fleet Commissioning without removing live fleet monitoring", () => {
    expect(navSource).not.toContain("Fleet Commissioning");
    expect(navSource).not.toContain("/fleet-commissioning");
    const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    expect(appSource).not.toContain("FleetCommissioning");
    expect(appSource).not.toContain('path="/fleet-commissioning"');
    expect(appSource).toContain('path="/fleet-live"');
    expect(appSource).toContain('path="/pi-telemetry"');
  });

  it("surfaces Governance WhiteLabel in Apps without confusing it with the CMMC tester product", () => {
    expect(navSource).toContain(
      '{ name: "Governance WhiteLabel",    path: "/sovereign-wl-composer/",     icon: Layers,       external: true }',
    );
    expect(navSource.slice(navSource.indexOf('const COMMAND_MENU:'), navSource.indexOf('// ── Dropdown anchor'))).not.toContain('Governance WhiteLabel');
  });

  it("includes Hub Governance among the requested Command destinations", () => {
    const command = navSource.slice(navSource.indexOf('const COMMAND_MENU:'), navSource.indexOf('// ── Dropdown anchor'));
    expect([...command.matchAll(/\{ name: "([^"]+)",\s*path: "([^"]+)"/g)].map(([, name, path]) => [name, path])).toEqual([
      ["Site Command Center", "/site-command-center"],
      ["Kojie Hub", "/kojie"],
      ["Hub Governance", "/hub-governance"],
      ["CRTA Certificates", "/crta-certificates"],
      ["GP Relay Telemetry", "/hub-governance"],
      ["Governance Chains", "/governance-chains"],
      ["VeriGate Admission Prep", "/verigate-admission"],
      ["Live Telemetry", "/hub-governance"],
      ["PCM & Codebooks", "/pcm4-stack"],
      ["Fleet Telemetry", "/fleet-live"],
      ["Site Composer", "/sovereign-site-composer"],
      ["Settings", "/settings"],
    ]);
  });

  it("removes the Guardian QS Products menu and lists evidence routes under Sovereignty", () => {
    expect(navSource).not.toContain('label: "Products"');
    expect(navSource).not.toContain('PRODUCTS_MENU');
    expect(navSource).toContain('path: "/evidence-collection-center"');
    expect(navSource).toContain('path: "/siem-bridge"');
    expect(navSource).not.toContain('key: "spiderclaw"');
    expect(navSource).not.toContain('path: "/guardianposse-grid/get-spiderclaw"');
  });

  it("keeps Edge Control Center focused on observation and governed installation", () => {
    const deploy = navSource.slice(navSource.indexOf("const DEPLOY_MENU:"), navSource.indexOf("const SECURE_COMMS_MENU:"));
    expect(deploy).toContain('label: "Edge Control Center"');
    expect(deploy).not.toContain('path: "/mac-hub-readiness"');
    expect(deploy).not.toContain('path: "/hub-governance"');
    expect(deploy).toContain('path: "/sovereign-hub"');
    expect(deploy).toContain('path: "/pi-telemetry"');
    expect(deploy).toContain('path: "/sovereign-package-install"');
    expect(navSource).not.toContain("ROBOT_GOVERNANCE_GROUPS");
    expect(navSource).not.toContain('label: "Robot Governance"');
    expect(navSource).not.toContain('label: "④ Review & Govern"');
    expect(navSource).not.toContain('key: "cybersec"');
  });
});