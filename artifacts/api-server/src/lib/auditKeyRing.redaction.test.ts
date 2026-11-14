import { describe, expect, it, vi } from "vitest";
import { parseKeyRing } from "./auditKeyRing.js";
describe("secret-bearing key ring diagnostics", () => {
  it("does not print JSON parser snippets or private source values", () => {
    const output = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const marker = "public-fixture-secret-must-not-be-logged";
      expect(parseKeyRing(`[{"keyId":"old","key":"${marker}",BROKEN]`).size).toBe(0);
      expect(output).toHaveBeenCalled();
      expect(JSON.stringify(output.mock.calls)).not.toContain(marker);
    } finally { output.mockRestore(); }
  });
});
