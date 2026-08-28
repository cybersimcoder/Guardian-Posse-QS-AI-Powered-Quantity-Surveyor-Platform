import { describe, expect, it } from "vitest";
import { packageEvidence, receiptBackedAgents, receiptBackedWatchback, renderableEvents } from "../operational-convergence.js";

describe("operational convergence honesty", () => {
  it("does not turn an unreceipted watchdog audit event into HiveMind activity", () => {
    const signal = receiptBackedWatchback([
      { id: 7, event_type: "watchdog_completed", created_at: new Date(), metadata: {} },
    ]);
    expect(signal.provenance).toBe("unavailable");
    expect(signal).not.toHaveProperty("events");
  });

  it("reports only the persisted receipt-backed event without assigning an agent", () => {
    const signal = receiptBackedWatchback([
      { id: 8, event_type: "hivemind_watchback", created_at: new Date(), metadata: { crta_hash: "abc" } },
      { id: 9, event_type: "hivemind_watchback", created_at: new Date(), metadata: {} },
    ]);
    expect(signal.receiptBackedEventCount).toBe(1);
    expect(signal.events).toEqual([{
      eventId: 8, eventType: "hivemind_watchback", observedAt: expect.any(String), receiptReference: "abc",
    }]);
    expect(JSON.stringify(signal)).not.toMatch(/agent/i);
  });

  it("uses the newest receipt-backed watchback timestamp", () => {
    const signal = receiptBackedWatchback([
      { id: 1, event_type: "watchback", created_at: "2024-01-01T00:00:00Z", metadata: { crta_hash: "old" } },
      { id: 2, event_type: "watchback", created_at: "2024-02-01T00:00:00Z", metadata: { crta_hash: "new" } },
    ]);
    expect(signal.observedAt).toBe("2024-02-01T00:00:00.000Z");
  });

  it("renders tenant events and agents only with stored identity and recognized receipt-backed agent IDs", () => {
    const events = [
      { id: 1, event_type: "hivemind_watchback", user_email: "tenant@example.test", created_at: new Date(), metadata: { crta_hash: "r1", agentId: "GPGV-01" } },
      { id: 2, event_type: "audit", user_email: "tenant@example.test", created_at: new Date(), metadata: { crta_hash: "r2", agentId: "made-up-agent" } },
      { id: 3, event_type: "hivemind_watchback", user_email: null, created_at: new Date(), metadata: { crta_hash: "r3", agentId: "GPGV-08" } },
      { id: 4, event_type: "generic_audit", user_email: "tenant@example.test", created_at: new Date(), metadata: { crta_hash: "r4", agentId: "GPGV-02" } },
      { id: 5, event_type: "hivemind_watchback", user_email: "tenant@example.test", created_at: new Date(), metadata: { agentId: "GPGV-03" } },
    ];
    expect(renderableEvents(events)).toHaveLength(3);
    expect(renderableEvents(events).every(event => typeof event.receipt === "string")).toBe(true);
    expect(receiptBackedAgents(events)).toEqual([expect.objectContaining({ agentId: "GPGV-01", eventId: 1, receipt: "r1" })]);
  });

  it("verifies shared-runtime components against the manifest trust-root record", () => {
    const signal = packageEvidence();
    const artifacts = signal.artifacts as Array<Record<string, unknown>>;
    const calculatorArtifacts = artifacts.filter(artifact => artifact.componentId === "calculator-runtime");
    expect(signal.sharedRuntimeIntegrityRecord).toEqual(expect.objectContaining({ trustRootVerified: true }));
    expect(calculatorArtifacts.length).toBeGreaterThan(0);
    expect(calculatorArtifacts.every(artifact => artifact.integrity === "verified")).toBe(true);
    expect(calculatorArtifacts.map(artifact => artifact.path)).not.toContain(
      "artifacts/api-server/dist/app-VHBNJDZL.mjs",
    );
  });
});