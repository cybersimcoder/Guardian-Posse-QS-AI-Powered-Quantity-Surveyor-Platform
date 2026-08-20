import { describe, expect, it } from "vitest";

describe("fpe-harvest-demo router", () => {
  it("loads the dedicated governed control router", async () => {
    const module = await import("./fpe-harvest-demo.js");
    expect(module.fpeHarvestDemoRouter).toBeTypeOf("function");
  });
});