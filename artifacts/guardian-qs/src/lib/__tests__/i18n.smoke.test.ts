import { describe, it, expect } from "vitest";
import * as mod from "../i18n";
describe("i18n — module integrity", () => {
  it("exports at least one symbol", () => {
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
