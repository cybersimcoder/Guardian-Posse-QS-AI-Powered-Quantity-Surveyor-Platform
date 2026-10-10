// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolveHubUrl } from "./hubUrl";
afterEach(() => vi.unstubAllGlobals());
describe("Mac Hub sibling navigation", () => {
  it.each(["localhost", "127.0.0.1", "192.168.1.15"])("routes apps off the Hub port on %s", hostname => {
    vi.stubGlobal("window", { location: { hostname } });
    expect(resolveHubUrl("/talent-scout/")).toBe(`http://${hostname}:5181/talent-scout/`);
    expect(resolveHubUrl("/guardian-crm/offline-recruiting")).toBe(`http://${hostname}:5177/guardian-crm/offline-recruiting`);
    expect(resolveHubUrl("https://gpwriter.com")).toBe("https://gpwriter.com");
  });
  it("keeps cloud paths relative", () => {
    vi.stubGlobal("window", { location: { hostname: "example.com" } });
    expect(resolveHubUrl("/talent-scout/")).toBe("/talent-scout/");
  });
  it("all Hub card paths use the resolver and the supported Scout prefix", () => {
    const source = readFileSync("src/pages/hub.tsx", "utf8");
    expect(source).not.toContain('href: "/kojie-talent-scout/');
    expect(source).not.toMatch(/href=\{(?:app|p|a|l|e)\.href\}/);
    expect(source).not.toContain('href="/talent-scout/');
    expect(source).not.toMatch(/href="\/(?:kojie-tools|guardianposse-grid|forward-plan-engine|sovereign-wl-composer)(?:\/|")/);
  });
});
