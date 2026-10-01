import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isPublicOverwatchCatalogPath } from "./publicOverwatchCatalogPath.js";

describe("public SpiderClaw Overwatch catalog Clerk bypass", () => {
  it.each([
    "/api/spiderclaw/overwatch/catalog",
    "/api/spiderclaw/native/overwatch/catalog",
    "/api-server/api/spiderclaw/overwatch/catalog?source=preview",
    "/api-server/api/spiderclaw/native/overwatch/catalog?source=preview",
  ])("allows the exact public catalog GET %s", (path) => {
    expect(isPublicOverwatchCatalogPath("GET", path)).toBe(true);
  });

  it.each([
    ["POST", "/api/spiderclaw/overwatch/catalog"],
    ["PUT", "/api/spiderclaw/native/overwatch/catalog"],
    ["GET", "/api/spiderclaw/overwatch/catalog/"],
    ["GET", "/api/spiderclaw/overwatch/catalog/extra"],
    ["GET", "/api-server/api/spiderclaw/native/overwatch/catalog/extra"],
    ["GET", "/api/spiderclaw/overwatch/observe"],
    ["POST", "/api/spiderclaw/overwatch/observe"],
    ["GET", "/api/spiderclaw/overwatch/observe/host.processes"],
    ["GET", "/spiderclaw/overwatch/catalog"],
  ])("does not bypass %s %s", (method, path) => {
    expect(isPublicOverwatchCatalogPath(method, path)).toBe(false);
  });

  it("keeps the exact public-catalog guard in both app Clerk passes", () => {
    const appSource = readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    const guards = appSource.match(
      /if \(isPublicOverwatchCatalogPath\(req\.method, req\.originalUrl\)\)/g,
    );
    expect(guards).toHaveLength(2);
  });
});