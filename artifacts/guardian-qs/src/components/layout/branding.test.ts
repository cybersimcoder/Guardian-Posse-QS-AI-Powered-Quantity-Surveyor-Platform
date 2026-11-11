import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
const nav = readFileSync("src/components/layout/GlobalNav.tsx", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
describe("Guardian Posse branding", () => {
  it("header keeps GP primary and full BFS wordmark", () => {
    expect(nav).toContain("guardian-posse-logo.png");
    expect(nav).toContain("brown-federal-services-logo-transparent.png");
    expect(nav).toContain('data-testid="text-gp-wordmark"');
    expect(nav).not.toContain("brown-federal-mark.svg");
    expect(nav).toMatch(/img-bfs-logo"[\s\S]{0,100}className="w-7 h-7 object-contain"/);
  });
  it("default sign-in leads with Guardian Posse; BFS flow keeps own brand", () => {
    expect(app).toContain('data-testid="text-auth-brand"');
    expect(app).toMatch(/text-2xl[^>]*>Guardian Posse™/);
    expect(app).toContain("brownFederal");
  });
});
