import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { HUB_TOOL_MENUS } from "../hub-tool-navigation";
import { CATEGORIES, HUB_TOOL_CATEGORIES, KOJIE_NAV_CATEGORIES } from "@workspace/kojie-tools/navigation";
import { NAV_PANEL, NAV_TRIGGER_IDLE, NAV_TRIGGER_ACTIVE } from "@workspace/brand-tokens/nav-theme";

describe("Hub-owned tool navigation", () => {
  it("moves exactly the two requested categories, leaving the full index and other domains intact", () => {
    expect(HUB_TOOL_MENUS.map(m => m.label)).toEqual(["Cybersecurity", "Laser & Photonics"]);
    expect(HUB_TOOL_CATEGORIES.map(c => c.key)).toEqual(["cybersecurity", "laser"]);
    expect(KOJIE_NAV_CATEGORIES.some(c => ["cybersecurity", "laser"].includes(c.key))).toBe(false);
    expect(KOJIE_NAV_CATEGORIES.length + HUB_TOOL_CATEGORIES.length).toBe(CATEGORIES.length);
    expect(KOJIE_NAV_CATEGORIES.some(c => c.key === "nuclear")).toBe(true);
  });
  it("retains every non-header destination and explicit Hub override without an invented /calc mirror", () => {
    for (const category of HUB_TOOL_CATEGORIES) {
      const source = (category.tools as { label?: string; path?: string; href?: string }[])
        .filter(t => t.label && t.path);
      const items = HUB_TOOL_MENUS.find(m => m.key === category.key)!.groups.flatMap(g => g.items);
      expect(items).toHaveLength(source.length);
      const hubOwned = ["/pentest-pi", "/pentest-hub", "/pi-enclave", "/pi-calculator-bridge", "/pcap-analyzer"];
      expect(items.map(i => i.path)).toEqual(source.map(t =>
        hubOwned.includes(t.path!) ? t.path : t.href ?? `/kojie-tools${t.path}`));
      expect(items.every(i => i.external === !hubOwned.includes(i.path))).toBe(true);
      expect(items.every(i => !i.path.startsWith("/calc/"))).toBe(true);
    }
  });
  it("keeps the destination pages routable in their existing application", () => {
    const app = readFileSync(resolve(process.cwd(), "../kojie-tools/src/App.tsx"), "utf8");
    const routes = new Set([...app.matchAll(/<Route\s+path="([^"]+)"/g)].map(m => m[1]));
    for (const item of HUB_TOOL_MENUS.flatMap(m => m.groups.flatMap(g => g.items))) {
      if (item.path.startsWith("/kojie-tools/")) expect(routes.has(item.path.slice("/kojie-tools".length)), item.path).toBe(true);
    }
  });
  it("registers both Pi roles and their operational companions behind the Hub gate", () => {
    const hub = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const gated = hub.slice(hub.indexOf("function GatedRouter()"), hub.indexOf("function Router()"));
    for (const [path, component] of Object.entries({
      "/sovereign-pi-demo": "SovereignPiDemo", "/pentest-pi": "PentestPi",
      "/pentest-hub": "PentestHub", "/pi-enclave": "HubPiEnclave",
      "/pi-calculator-bridge": "HubPiCalculatorBridge", "/pcap-analyzer": "PcapAnalyzer",
    })) expect(gated).toContain(`<Route path="${path}" component={${component}} />`);
    expect(gated).toContain("<ClerkGate>");
  });
  it("uses opaque branded triggers and panels with explicit Tailwind shared-source coverage", () => {
    expect(NAV_PANEL).toContain("bg-card ");
    expect(NAV_PANEL).not.toMatch(/bg-card\/|backdrop-blur/);
    expect(NAV_TRIGGER_IDLE).toContain("bg-[#06182b]");
    expect(NAV_TRIGGER_ACTIVE).toContain("bg-[#0aa6f1]");
    expect(NAV_TRIGGER_ACTIVE).toContain("[--gp-link-hover:#06182b]");
    for (const relative of ["src/index.css", "../kojie-tools/src/index.css"]) {
      const css = readFileSync(resolve(process.cwd(), relative), "utf8");
      expect(css).toContain('@source "../../../lib/brand-tokens/src";');
      expect(css).toContain("--color-popover:");
      expect(css).toContain("--color-popover-foreground:");
    }
  });
});
