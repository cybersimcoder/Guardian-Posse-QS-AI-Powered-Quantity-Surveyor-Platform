import { describe, it, expect } from "vitest";
import * as mod from "../nuclear-dd-skills";
describe("nuclear-dd-skills — module integrity", () => {
  it("exports at least one symbol", () => {
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
