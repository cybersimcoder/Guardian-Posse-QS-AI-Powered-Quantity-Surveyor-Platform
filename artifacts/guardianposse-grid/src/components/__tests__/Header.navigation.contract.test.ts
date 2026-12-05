import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GRID_NAV } from "../grid-nav";

const source = fs.readFileSync(path.resolve("src/components/Header.tsx"), "utf8");
const app = fs.readFileSync(path.resolve("src/App.tsx"), "utf8");
const qs = fs.readFileSync(path.resolve("../guardian-qs/src/App.tsx"), "utf8");
const evidence = fs.readFileSync(path.resolve("../ai-governance-evidence/src/App.tsx"), "utf8");
const retired = ["/doe-demo", "/visualizer", "/pcm-humanoid-demo"];

describe("Grid operational navigation contract", () => {
  it("resolves each operational item to an actual Grid or QS route", () => {
    for (const item of GRID_NAV.flatMap(g => g.items)) {
      if (item.external) {
        expect(item.href.startsWith("/ai-governance-evidence/"), item.href).toBe(true);
        expect(evidence, item.href).toContain(`<Route path="${item.href.slice("/ai-governance-evidence".length)}"`);
        continue;
      }
      expect(item.sibling ? qs : app, item.href).toContain(`<Route path="${item.href}"`);
      expect(retired).not.toContain(item.href);
    }
  });
  it("does not copy product/ROI catalogues or promote mock-only references", () => {
    const items = GRID_NAV.flatMap(g => g.items);
    expect(GRID_NAV.map(g => g.id)).toEqual(["command", "install", "fleet", "verify", "build", "comms"]);
    expect(items.map(i => i.href)).not.toContain("/offline-governance-proof");
    expect(items.map(i => i.href)).not.toContain("/exec-deck");
  });
  it("keeps installation links as full navigation to root-mounted QS destinations", () => {
    for (const destination of ["/full-hub-install", "/sovereign-desktop-agent"]) {
      expect(GRID_NAV.flatMap(g => g.items).find(i => i.href === destination)?.sibling).toBe(true);
    }
    expect(source).toContain("if (item.sibling)");
    expect(source).toContain("<GridSiblingLink href={item.href}");
  });
  it("retains real validators and the PQC operational entry points", () => {
    const paths = GRID_NAV.flatMap(g => g.items.map(i => i.href));
    for (const route of ["/pcm-testbed", "/bridge", "/pipeline", "/rtos-sdk", "/gp-rtos",
      "/secure-comms", "/pq-messenger", "/pqc-video-stream", "/sovereign-messenger-service", "/secure-meet", "/pqc-manifest"]) {
      expect(paths).toContain(route);
    }
  });
  it("uses one shared desktop/mobile menu and the Guardian Posse public identity", () => {
    expect(source.match(/GRID_NAV\.map/g)).toHaveLength(2);
    expect(source).toContain('href="https://guardianposse.com"');
    expect(source).toContain('href="#grid-content"');
    expect(app).toContain('id="grid-content"');
    expect(source).not.toContain("aigoverner.com");
  });
});
