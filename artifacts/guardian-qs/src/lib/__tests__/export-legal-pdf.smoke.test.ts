import { describe, it, expect } from "vitest";
import * as mod from "../export-legal-pdf";
describe("export-legal-pdf — module integrity", () => {
  it("exports at least one symbol", () => {
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
