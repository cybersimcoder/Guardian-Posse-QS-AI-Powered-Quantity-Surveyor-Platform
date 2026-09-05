import { describe, expect, it } from "vitest";
import {
  SHA256_HEX,
  assertValidGovernedTrainingEvent,
} from "../services/governedTrainingBridge.js";
import { evidenceMappingReviewTrainingEvent } from "./cmmc-evidence-hub.js";

describe("CMMC evidence mapping governed-training receipt", () => {
  it("binds a completed review to the immutable evidence fingerprint only", () => {
    const fingerprint = "a".repeat(64);
    const event = evidenceMappingReviewTrainingEvent({
      actorId: "reviewer@example.invalid",
      linkId: 42,
      artifactId: "d0d3a39c-fc2b-4d78-ae2c-2c4ec4ff137e",
      artifactSha256: fingerprint,
      controlId: "AC.L2-3.1.1",
      priorState: "suggested",
      decision: "accepted",
    });

    expect(event.eventClass).toBe("approval.reviewed");
    expect(event.outcome).toBe("accepted");
    expect(event.idempotencyKey).toMatch(SHA256_HEX);
    expect(() => assertValidGovernedTrainingEvent(event)).not.toThrow();
    for (const hash of [event.runHash, event.inputHash, event.outputHash, event.contextHash]) {
      expect(hash).toMatch(SHA256_HEX);
    }
    expect(JSON.stringify(event)).not.toContain("review rationale");
    expect(JSON.stringify(event)).not.toContain("document body");
  });

  it("uses a distinct bounded outcome for a rejected review", () => {
    const event = evidenceMappingReviewTrainingEvent({
      actorId: "reviewer@example.invalid",
      linkId: 42,
      artifactId: "d0d3a39c-fc2b-4d78-ae2c-2c4ec4ff137e",
      artifactSha256: "b".repeat(64),
      controlId: "AC.L2-3.1.1",
      priorState: "suggested",
      decision: "rejected",
    });

    expect(event.outcome).toBe("rejected");
    expect(event.outputHash).toMatch(SHA256_HEX);
  });
});