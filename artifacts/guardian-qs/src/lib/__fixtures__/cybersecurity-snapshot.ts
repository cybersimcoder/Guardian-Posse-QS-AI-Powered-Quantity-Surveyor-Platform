import { createHash } from "node:crypto";
import type { LandingTelemetry } from "@workspace/api-client-react";
import { canonicalPublicSnapshot, EXPORT_SCHEMA } from "../cybersecurity-snapshot-core.mjs";

export function bindSnapshot(snapshot: LandingTelemetry) {
  const { digest: _digest, ...projection } = snapshot.projection;
  snapshot.projection.digest = createHash("sha256")
    .update(canonicalPublicSnapshot({ ...snapshot, projection }), "utf8").digest("hex");
  return snapshot;
}

export function snapshotFixture(observedAt = new Date().toISOString()): LandingTelemetry {
  return bindSnapshot({
    schemaVersion: "gp.public-telemetry.v1", generatedAt: observedAt, startedAt: observedAt,
    refreshAfterMs: 5000, windowSeconds: 900, environment: "Synthetic test fixture",
    scope: "Explicit synthetic public-metadata export test; not a production observation.",
    runtime: { uptimeSeconds: 42, memoryMiB: 81.3, observedEvents: 1 },
    sources: [
      { id: "cybersecurity", label: "Cybersecurity signals", state: "active", count: 1, lastObservedAt: observedAt, scope: "Synthetic HTTP boundary fixture" },
      { id: "governance", label: "Governance", state: "awaiting_events", count: 0, lastObservedAt: null, scope: "No synthetic governance observations" },
      { id: "rtos", label: "RTOS", state: "awaiting_events", count: 0, lastObservedAt: null, scope: "No synthetic RTOS observations" },
    ],
    events: [{
      id: "fixture-event-1", kind: "cybersecurity", occurredAt: observedAt,
      label: "Synthetic export test observation", policy: "Synthetic boundary policy",
      decision: "HTTP 403", receipt: "Synthetic fixture, not a production receipt",
      assurance: "HTTP observation only; no mitigation or publisher authentication claim.",
    }],
    projection: {
      policyId: "gp.public-metadata-only.v1", policy: "Approved public metadata only",
      decision: "APPROVED_FIELDS_ONLY", receiptKind: "SHA-256 snapshot checksum",
      digest: "", assurance: "Unsigned projection checksum, not a signed receipt",
    },
  });
}

export function exportFixture() {
  return { schema: EXPORT_SCHEMA, selectedEventId: "fixture-event-1", snapshot: snapshotFixture() };
}
