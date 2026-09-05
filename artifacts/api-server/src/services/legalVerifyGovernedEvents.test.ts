import { describe, expect, it } from "vitest";
import { SHA256_HEX } from "./governedTrainingBridge.js";
import { legalGovernedIdempotencyKey, legalRunHashes } from "./legalVerifyGovernedEvents.js";

describe("legalRunHashes", () => {
  it("creates stable hash-only values from a persisted legal run", () => {
    const input = {
      runId: "run_123", inputHash: "a".repeat(64), outputHash: "b".repeat(64),
      source: "ai" as const, verdict: "verified" as const, citationCount: 3,
    };
    expect(legalRunHashes(input)).toEqual(legalRunHashes(input));
    expect(legalRunHashes(input)).toMatchObject({
      inputHash: input.inputHash, outputHash: input.outputHash, citationCountBucket: "two-to-ten",
    });
    expect(SHA256_HEX.test(legalRunHashes(input).runHash)).toBe(true);
    expect(SHA256_HEX.test(legalRunHashes(input).contextHash)).toBe(true);
  });

  it("uses bounded context buckets rather than citation content", () => {
    const common = { runId: "run_123", inputHash: "a".repeat(64), outputHash: "b".repeat(64), source: "curated" as const, verdict: "caveated" as const };
    expect(legalRunHashes({ ...common, citationCount: 0 }).citationCountBucket).toBe("zero");
    expect(legalRunHashes({ ...common, citationCount: 101 }).citationCountBucket).toBe("over-one-hundred");
  });

  it("uses a domain-separated SHA-256 idempotency key for emissions and failures", () => {
    const completed = legalGovernedIdempotencyKey({
      action: "verification", runId: "run_123", eventClass: "usage.completed", outcome: "success",
    });
    const failure = legalGovernedIdempotencyKey({
      action: "verification", runId: "run_123", eventClass: "usage.failed", outcome: "failure",
      failureKind: "ledger_unavailable",
    });
    expect(SHA256_HEX.test(completed)).toBe(true);
    expect(SHA256_HEX.test(failure)).toBe(true);
    expect(completed).not.toBe(failure);
  });
});