import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

describe("public API route ordering", () => {
  it("keeps the protected Agent Activity router inside the protected router", () => {
    expect(source).not.toContain("router.use(agentActivityRouter);");
    expect(source).toContain("protectedRouter.use(agentActivityRouter);");
  });

  it("keeps the protected Compliance Foundation router inside the protected router", () => {
    expect(source).not.toContain("router.use(complianceFoundationRouter);");
    expect(source).toContain("protectedRouter.use(complianceFoundationRouter);");
  });

  it("mounts KEV and Mac Hub Readiness before the browser-auth wall", () => {
    const authWall = source.indexOf("router.use(protectedRouter);");
    expect(authWall).toBeGreaterThan(0);
    expect(source.indexOf('router.use("/kev", kevRouter);')).toBeLessThan(authWall);
    expect(source.indexOf('router.use("/mac-hub-readiness", macHubReadinessRouter);')).toBeLessThan(authWall);
  });
});