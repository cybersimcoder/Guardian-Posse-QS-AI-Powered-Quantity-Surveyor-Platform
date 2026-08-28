import { describe, expect, it } from "vitest";
import { normalizeEvidenceObservations, observationAuthHeaders } from "./complianceObservation";

describe("compliance observation adjudication boundary", () => {
  it("uses a Clerk token only as a bearer transport header", async () => {
    const getToken = async () => "test-session-token";
    await expect(observationAuthHeaders(getToken)).resolves.toEqual({ Authorization: "Bearer test-session-token" });
    await expect(observationAuthHeaders(async () => null)).resolves.toEqual({});
  });

  it("never promotes guidance-only or pending observations to SAT", () => {
    expect(normalizeEvidenceObservations({ observations: [] })).toEqual([]);
    const [pending] = normalizeEvidenceObservations({
      observations: [{ id: "pending", framework: "CMMC L2", control: "AC.L2-3.1.1", verdict: "SAT", reviewState: "pending" }],
    });
    expect(pending.adjudication).toBe("PENDING ADJUDICATION");
  });

  it("does not infer SAT from an accepted observation without a predicate verdict", () => {
    const [accepted] = normalizeEvidenceObservations({
      observations: [{ id: "accepted", framework: "CMMC", control_id: "AC.L2-3.1.1", review_state: "accepted", expires_at: "2030-01-01T00:00:00.000Z" }],
    }, new Date("2029-01-01T00:00:00.000Z"));
    expect(accepted.adjudication).toBe("PENDING ADJUDICATION");
  });

  it("normalizes the formal predicate API's raw snake_case observation payload", () => {
    const [observation] = normalizeEvidenceObservations({
      observations: [{
        id: "7ed0bfcd-03f7-46b4-9d6f-cf7d5f8067f7", framework: "NIST-800-171", control_id: "3.1.1",
        source: "signed collector", scope: "production CUI enclave", captured_at: "2028-01-01T00:00:00.000Z",
        expires_at: "2030-01-01T00:00:00.000Z", content_digest: "a".repeat(64),
        canonical_digest: "b".repeat(64), collection_method: "agent", status: "observed", review_state: "accepted",
      }],
    }, new Date("2029-01-01T00:00:00.000Z"));
    expect(observation).toMatchObject({
      framework: "NIST-800-171", control: "3.1.1", source: "signed collector", scope: "production CUI enclave",
      digest: "a".repeat(64), collectionMethod: "agent", reviewState: "accepted", adjudication: "PENDING ADJUDICATION",
    });
    expect(observation.freshness).toContain("current");
  });

  it("exposes stale, rejected, and wrong-scope reasons without creating SAT", () => {
    const observations = normalizeEvidenceObservations({
      observations: [
        { id: "stale", reviewState: "accepted", verdict: "SAT", stale: true },
        { id: "rejected", reviewState: "rejected", verdict: "SAT" },
        { id: "scope", reviewState: "accepted", verdict: "SAT", scopeValid: false },
      ],
    });
    expect(observations.map((item) => item.adjudication)).toEqual(["PENDING ADJUDICATION", "PENDING ADJUDICATION", "PENDING ADJUDICATION"]);
    expect(observations[0].unsatReason).toContain("stale");
    expect(observations[1].unsatReason).toContain("rejected");
    expect(observations[2].unsatReason).toContain("scope");
  });
});