import { describe, it, expect } from "vitest";

describe("hak5-rtos route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./hak5-rtos.js");
    expect(typeof mod.hak5RtosRouter).toBe("function");
  });
});
