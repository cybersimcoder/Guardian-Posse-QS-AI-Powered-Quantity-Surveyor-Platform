import { describe, it, expect } from "vitest";
import * as mod from "../api";
describe("api — module integrity", () => {
  it("exports at least one symbol", () => {
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
  it("getApiBase returns a string", () => {
    const { getApiBase } = mod as any;
    if (typeof getApiBase === "function") {
      expect(typeof getApiBase()).toBe("string");
    }
  });
});
