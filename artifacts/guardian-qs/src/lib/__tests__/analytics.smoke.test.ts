import { describe, it, expect } from "vitest";
import * as mod from "../analytics";
describe("analytics — module integrity", () => {
  it("exports at least one symbol", () => {
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
