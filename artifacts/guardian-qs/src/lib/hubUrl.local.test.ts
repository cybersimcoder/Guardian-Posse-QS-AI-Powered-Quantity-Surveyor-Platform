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
  it("links the landing page to the registered Talent Scout codebase, not its directory name", () => {
    const source = readFileSync("src/pages/hub.tsx", "utf8");
    const registration = readFileSync("../kojie-talent-scout/.replit-artifact/artifact.toml", "utf8");
    const registeredPath = registration.match(/^previewPath\s*=\s*"([^"]+)"/m)?.[1];
    const landingPath = source.match(/label: "Talent Scout", href: "([^"]+)"/)?.[1];
    expect(registeredPath).toBe("/talent-scout/");
    expect(landingPath).toBe(registeredPath);
    vi.stubGlobal("window", { location: { hostname: "preview.replit.dev" } });
    expect(resolveHubUrl(landingPath!)).toBe("/talent-scout/");
    vi.stubGlobal("window", { location: { hostname: "10.0.0.2" } });
    expect(resolveHubUrl(landingPath!)).toBe("http://10.0.0.2:5181/talent-scout/");
  });
});
