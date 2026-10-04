import { describe, expect, it } from "vitest";
import { operatorAuthSource } from "./hub-operator-auth-source";

describe("native operator provider compatibility", () => {
  it("accepts the baseline provider without an authSource property", () => {
    expect(operatorAuthSource({ userId: "fixture-user", apiSessionStatus: "ready" })).toBe("unknown");
  });
  it("preserves explicit current-provider cache partitions", () => {
    expect(operatorAuthSource({ authSource: "clerk" })).toBe("clerk");
    expect(operatorAuthSource({ authSource: "platform" })).toBe("platform");
  });
  it("does not derive authority or a provider from an email or unsupported hint", () => {
    expect(operatorAuthSource({ userId: "fixture@example.invalid", email: "fixture@example.invalid" })).toBe("unknown");
    expect(operatorAuthSource({ authSource: "admin" })).toBe("unknown");
    expect(operatorAuthSource(null)).toBe("unknown");
  });
});