import { describe, expect, it } from "vitest";
import { governedCalculationHashes, governedCalculationIdempotencyKey } from "./calc-sessions.js";
import { assertValidGovernedTrainingEvent } from "../services/governedTrainingBridge.js";

describe("calc-session governed training boundary", () => {
  it("produces stable SHA-256 hashes and bounded buckets without retaining calculator values", () => {
    const one = governedCalculationHashes(42, 7, "eac", { rate: 123, hours: 8 }, { total: 984 });
    const two = governedCalculationHashes(42, 7, "eac", { hours: 8, rate: 123 }, { total: 984 });

    expect(one).toEqual(two);
    expect(one.runHash).toMatch(/^[a-f0-9]{64}$/);
    expect(one.inputHash).toMatch(/^[a-f0-9]{64}$/);
    expect(one.outputHash).toMatch(/^[a-f0-9]{64}$/);
    expect(one.contextHash).toMatch(/^[a-f0-9]{64}$/);
    expect(one.inputSizeBucket).toBe("two-to-ten");
    expect(one.outputSizeBucket).toBe("one");
    expect(Object.keys(one)).toEqual([
      "runHash", "inputHash", "outputHash", "contextHash", "correlationHash",
      "inputSizeBucket", "outputSizeBucket",
    ]);
    // This invokes the production bridge validator, rather than a mocked
    // emitter, so a future raw/non-digest idempotency key is rejected here.
    expect(() => assertValidGovernedTrainingEvent({
      eventClass: "usage.completed",
      tenantId: "guardian-qs-project:7",
      actorId: "operator-id",
      idempotencyKey: governedCalculationIdempotencyKey(42),
      toolId: "kojie-tools/eac",
      toolVersion: "v1",
      ...one,
      outcome: "success",
    })).not.toThrow();
    expect(() => assertValidGovernedTrainingEvent({
      eventClass: "usage.completed",
      tenantId: "guardian-qs-project:7",
      actorId: "operator-id",
      idempotencyKey: "calc-session:42",
      toolId: "kojie-tools/eac",
      toolVersion: "v1",
      ...one,
      outcome: "success",
    })).toThrow("Invalid governed training event");
  });
});