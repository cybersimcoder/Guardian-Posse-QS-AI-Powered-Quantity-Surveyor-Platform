import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveHubUrl } from "../hubUrl";

afterEach(() => vi.unstubAllGlobals());
const siblings: [string, number][] = [
  ["/forward-plan-engine", 5174], ["/guardianposse-grid", 5176],
  ["/guardian-crm", 5177], ["/verified-legal-ai", 5178],
  ["/ai-governance-evidence", 5179], ["/kojie-tools", 5180],
  ["/talent-scout", 5181], ["/sovereign-wl-composer", 5182],
  ["/lsoa-desktop-agent", 5183], ["/autospec", 5184],
];
describe("full Hub cross-application links", () => {
  it.each(["localhost", "192.168.20.10", "10.0.0.2"])("resolves every native platform at %s", hostname => {
    vi.stubGlobal("window", { location: { hostname } });
    for (const [prefix, port] of siblings) {
      expect(resolveHubUrl(prefix + "/")).toBe(`http://${hostname}:${port}${prefix}/`);
      expect(resolveHubUrl(prefix + "/app?q=1#receipt")).toBe(`http://${hostname}:${port}${prefix}/app?q=1#receipt`);
      expect(resolveHubUrl(prefix + "#details")).toBe(`http://${hostname}:${port}${prefix}#details`);
      expect(resolveHubUrl(prefix + "-other/")).toBe(prefix + "-other/");
    }
    expect(resolveHubUrl("/hub-governance")).toBe("/hub-governance");
    expect(resolveHubUrl("/bfs-recruiter-guide-reference/")).toBe("/bfs-recruiter-guide-reference/");
    expect(resolveHubUrl("https://external.example.test/path")).toBe("https://external.example.test/path");
  });
  it("preserves all hosted artifact paths", () => {
    vi.stubGlobal("window", { location: { hostname: "hub.example.test" } });
    for (const [prefix] of siblings) expect(resolveHubUrl(prefix + "/app")).toBe(prefix + "/app");
  });
});
