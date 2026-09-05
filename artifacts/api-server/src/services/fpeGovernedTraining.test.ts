import { describe, expect, it, vi } from "vitest";
vi.mock("@workspace/db", () => ({ pool: { query: vi.fn(async () => ({ rows: [] })) } }));

import { SHA256_HEX, emitGovernedTrainingEvent } from "./governedTrainingBridge.js";
import { activityEstimateChangedEvent, activityOutcomeRecordedEvent, simulationCompletedEvent, simulationFailedEvent } from "./fpeGovernedTraining.js";

describe("FPE governed-training event builders", () => {
  it("creates deterministic hash-only evidence for a persisted simulation", () => {
    const input = { projectId: 7, simulationId: 42, runCount: 10_000, distributionType: "pert_beta" as const, activityCount: 24, durationDays: 123 };
    const event = simulationCompletedEvent(input, "fpe-project-7", "actor");
    expect(simulationCompletedEvent(input, "fpe-project-7", "actor")).toEqual(event);
    expect(event).toMatchObject({ eventClass: "usage.completed", outcome: "success", inputSizeBucket: "eleven-to-one-hundred" });
    expect(Object.values(event).join(" ")).not.toContain("123");
    expect(event.runHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("uses a bounded failure class and does not claim verification", () => {
    const event = simulationFailedEvent(7, "fpe-project-7", "actor", "fpe.simulation.failed.123456789");
    expect(event).toMatchObject({ eventClass: "usage.failed", outcome: "failure" });
    expect(event.outputHash).not.toContain("internal");
  });

  it("records estimate changes as corrections without estimate values", () => {
    const event = activityEstimateChangedEvent(7, 19, 3, "fpe-project-7", "actor", new Date("2025-01-01T00:00:00.000Z"));
    expect(event).toMatchObject({ eventClass: "correction.submitted", outcome: "success" });
    expect(Object.values(event).join(" ")).not.toContain("2025-01-01");
  });

  it("records actual-cost persistence without asserting that it was verified", () => {
    const event = activityOutcomeRecordedEvent(7, 19, true, "fpe-project-7", "actor", new Date("2025-01-01T00:00:00.000Z"));
    expect(event).toMatchObject({ eventClass: "outcome.recorded", outcome: "success" });
    expect(JSON.stringify(event)).not.toContain("verified");
  });

  it("uses a domain-separated SHA-256 idempotency digest that the real bridge accepts", async () => {
    const events = [
      simulationCompletedEvent({ projectId: 7, simulationId: 42, runCount: 10_000, distributionType: "pert_beta", activityCount: 24, durationDays: 123 }, "tenant", "actor"),
      simulationFailedEvent(7, "tenant", "actor", "attempt-42"),
      activityEstimateChangedEvent(7, 19, 3, "tenant", "actor", new Date("2025-01-01T00:00:00.000Z")),
      activityOutcomeRecordedEvent(7, 19, true, "tenant", "actor", new Date("2025-01-01T00:00:00.000Z")),
    ];
    const transactionalQueryable = { query: vi.fn(async () => ({ rows: [] })) };
    for (const event of events) {
      expect(event.idempotencyKey).toMatch(SHA256_HEX);
      await expect(emitGovernedTrainingEvent(event, transactionalQueryable)).resolves.toMatchObject({
        idempotencyKey: event.idempotencyKey,
      });
    }
  });
});