// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolveHubUrl, hubAppOrigin, isOfflineHub } from "./hubUrl";
import { DESTINATION_GROUPS } from "../components/home/ecosystemData";
afterEach(() => vi.unstubAllGlobals());
describe("Mac Hub sibling navigation", () => {
  it.each(["localhost", "127.0.0.1", "[::1]", "192.168.1.15", "kojie-mac.local"])("routes apps off the Hub port on %s", hostname => {
    vi.stubGlobal("window", { location: { hostname } });
    expect(isOfflineHub()).toBe(true);
    expect(resolveHubUrl("/talent-scout/")).toBe(`http://${hostname}:5181/talent-scout/`);
    expect(resolveHubUrl("/guardian-crm/offline-recruiting")).toBe(`http://${hostname}:5177/guardian-crm/offline-recruiting`);
    expect(resolveHubUrl("https://gpwriter.com")).toBe("https://gpwriter.com");
  });
  it("routes every Apps workspace and preserves paths, query and fragment on a Mac hostname", () => {
    vi.stubGlobal("window", { location: { hostname: "kojie-mac.local" } });
    const apps = [
      ["guardianposse-grid", 5176], ["forward-plan-engine", 5174],
      ["sovereign-wl-composer", 5182], ["guardian-crm", 5177],
      ["verified-legal-ai", 5178], ["ai-governance-evidence", 5179],
      ["kojie-tools", 5180], ["talent-scout", 5181], ["lsoa-desktop-agent", 5183],
    ] as const;
    for (const [app, port] of apps) {
      expect(resolveHubUrl(`/${app}/?view=local#status`))
        .toBe(`http://kojie-mac.local:${port}/${app}/?view=local#status`);
      expect(hubAppOrigin(`/${app}`)).toBe(`http://kojie-mac.local:${port}`);
    }
    expect(hubAppOrigin("/guardian-crm-unrelated")).toBe("");
    expect(resolveHubUrl("/guardian-crm-unrelated/")).toBe("/guardian-crm-unrelated/");
  });
  it.each(["example.com", "mac.local.example.com", "notlocal", "local"])("does not treat %s as a Mac local hostname", hostname => {
    vi.stubGlobal("window", { location: { hostname } });
    expect(isOfflineHub()).toBe(false);
    expect(resolveHubUrl("/guardian-crm/")).toBe("/guardian-crm/");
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
    const source = readFileSync("src/components/home/EcosystemDirectory.tsx", "utf8");
    expect(source).toContain("href={resolveHubUrl(d.href)}");
    const registration = readFileSync("../kojie-talent-scout/.replit-artifact/artifact.toml", "utf8");
    const registeredPath = registration.match(/^previewPath\s*=\s*"([^"]+)"/m)?.[1];
    const landingPath = DESTINATION_GROUPS.flatMap(group => group.items)
      .find(item => item.label === "Talent Scout")?.href;
    expect(registeredPath).toBe("/talent-scout/");
    expect(landingPath).toBe(registeredPath);
    vi.stubGlobal("window", { location: { hostname: "preview.replit.dev" } });
    expect(resolveHubUrl(landingPath!)).toBe("/talent-scout/");
    vi.stubGlobal("window", { location: { hostname: "10.0.0.2" } });
    expect(resolveHubUrl(landingPath!)).toBe("http://10.0.0.2:5181/talent-scout/");
  });
});
