import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRODUCTS } from "../Products";

function workspaceRoot() {
  let current = process.cwd();
  while (current !== dirname(current)) {
    if (existsSync(join(current, "pnpm-workspace.yaml"))) return current;
    current = dirname(current);
  }
  throw new Error("Could not locate workspace root");
}

const root = workspaceRoot();
const guardianQsApp = readFileSync(join(root, "artifacts/guardian-qs/src/App.tsx"), "utf8");
const guardianPlatformApp = readFileSync(join(root, "artifacts/guardianposse-grid/src/App.tsx"), "utf8");
const kojieToolsApp = readFileSync(join(root, "artifacts/kojie-tools/src/App.tsx"), "utf8");

const artifactRoots = new Map([
  ["/ai-governance-evidence/", "artifacts/ai-governance-evidence"],
  ["/guardian-crm/", "artifacts/guardian-crm"],
  ["/forward-plan-engine/", "artifacts/forward-plan-engine"],
  ["/sovereign-wl-composer", "artifacts/sovereign-wl-composer"],
  ["/sovereign-wl-composer/", "artifacts/sovereign-wl-composer"],
]);

function expectRegisteredRoute(href: string) {
  expect(href, "customer-facing links must be absolute paths").toMatch(/^\//);
  expect(href.toLowerCase(), "retired or third-party artifact prefix").not.toContain("atombeam");
  expect(href, "retired Guardian Posse artifact spelling").not.toContain("/guardian-posse-grid/");

  if (href.startsWith("/guardianposse-grid/")) {
    const route = href.slice("/guardianposse-grid".length);
    expect(guardianPlatformApp, `missing Guardian Posse platform route ${route}`).toContain(`path="${route}"`);
    return;
  }

  if (href.startsWith("/kojie-tools/")) {
    const route = href.slice("/kojie-tools".length);
    if (route === "/") return;
    expect(kojieToolsApp, `missing Kojie Tools route ${route}`).toContain(`path="${route}"`);
    return;
  }

  const artifact = [...artifactRoots.entries()].find(([prefix]) => {
    const base = prefix.replace(/\/$/, "");
    return href === prefix || href.startsWith(`${base}/`);
  });
  if (artifact) {
    const [prefix, artifactDir] = artifact;
    const manifest = readFileSync(join(root, artifactDir, ".replit-artifact/artifact.toml"), "utf8");
    const base = prefix.replace(/\/$/, "");
    const registeredPath = `${base}/`;
    expect(manifest.includes(`previewPath = "${registeredPath}"`) || manifest.includes(`previewPath = "/legacy-preview/${base.slice(1)}/"`), `artifact ${artifactDir} does not own ${href}`).toBe(true);
    const route = href.slice(base.length);
    if (route && route !== "/") {
      const app = readFileSync(join(root, artifactDir, "src/App.tsx"), "utf8");
      expect(app, `missing sibling artifact route ${route}`).toContain(`path="${route}"`);
    }
    return;
  }

  expect(guardianQsApp, `missing Guardian QS route ${href}`).toContain(`"${href}"`);
}

describe("Products catalog links", () => {
  it("checks a sibling deep link against its owning artifact rather than Guardian QS", () => {
    expectRegisteredRoute("/sovereign-wl-composer/launch");
  });
  it("rejects nonexistent sibling routes and similarly named unregistered prefixes", () => {
    expect(() => expectRegisteredRoute("/sovereign-wl-composer/missing-route")).toThrow(/missing sibling artifact route/);
    expect(() => expectRegisteredRoute("/sovereign-wl-composer-unregistered/launch")).toThrow(/missing Guardian QS route/);
  });
  it.each(PRODUCTS.map((product) => [product.name, product.ctaHref]))(
    "%s resolves to a registered product route",
    (_name, href) => {
      expectRegisteredRoute(href);
    },
  );
});