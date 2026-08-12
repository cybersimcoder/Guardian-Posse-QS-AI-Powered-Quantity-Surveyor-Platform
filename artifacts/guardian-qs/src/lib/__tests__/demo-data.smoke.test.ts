import { describe, it, expect } from "vitest";
import * as mod from "../demo-data";
describe("demo-data — module integrity", () => {
  it("exports at least one symbol", () => {
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
