import { describe, expect, it } from "vitest";
import { governedOutcomePayload } from "./governedOutcomeEmitter.js";

describe("governed persisted outcome payloads", () => {
  const event = {
    tenantId: "talent-scout",
    actorId: "recruiter@example.test",
    toolId: "talent-scout" as const,
    action: "candidate.shortlisted",
    entityType: "candidate" as const,
    entityId: 41,
    relatedId: 9,
    outcome: "accepted" as const,
    contextBucket: "shortlisted",
  };

  it("is stable and exposes hashes plus bounded labels only", () => {
    const one = governedOutcomePayload(event);
    const two = governedOutcomePayload(event);
    expect(one).toEqual(two);
    expect(one.idempotencyKey).toMatch(/^[a-f0-9]{64}$/);
    for (const value of [one.runHash, one.inputHash, one.outputHash, one.contextHash, one.correlationHash]) {
      expect(value).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(Object.keys(one)).not.toContain("metadata");
    expect(JSON.stringify(one)).not.toContain("raw prompt");
  });

  it("rejects arbitrary action and context labels", () => {
    expect(() => governedOutcomePayload({ ...event, action: "candidate bad" })).toThrow();
    expect(() => governedOutcomePayload({ ...event, contextBucket: "raw prompt" })).toThrow();
  });
});