import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("root route ordering for the public Overwatch catalog", () => {
  it("mounts the Overwatch router before the first root-mounted child router", () => {
    const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    const rootRouterStart = source.indexOf("const router: IRouter = Router();");
    expect(rootRouterStart).toBeGreaterThanOrEqual(0);

    const rootRouterSource = source.slice(rootRouterStart);
    const firstRootMount = rootRouterSource.match(/\nrouter\.use\(/);
    const catalogMount = rootRouterSource.match(/\nrouter\.use\("\/spiderclaw", scCommandAgentRouter\);/);

    expect(firstRootMount).not.toBeNull();
    expect(catalogMount).not.toBeNull();
    expect(catalogMount?.index).toBe(firstRootMount?.index);
  });
});