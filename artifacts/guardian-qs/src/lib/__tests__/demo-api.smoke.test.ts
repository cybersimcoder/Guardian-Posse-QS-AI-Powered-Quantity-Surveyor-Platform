import { describe, it, expect } from "vitest";
import * as mod from "../demo-api";
describe("demo-api — module integrity", () => {
  it("exports at least one symbol", () => {
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
