import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

describe("public landing telemetry is actual, bounded, metadata-only observation", () => {
  let telemetry: typeof import("./landingTelemetry.js");
  beforeEach(async () => {
    vi.resetModules();
    telemetry = await import("./landingTelemetry.js");
  });

  it("starts empty rather than inventing governance or hardware events", () => {
    const snapshot = telemetry.landingTelemetrySnapshot();
    expect(snapshot.events).toEqual([]);
    expect(snapshot.sources.map(source => source.state)).toEqual([
      "awaiting_events", "awaiting_events", "awaiting_events",
    ]);
    expect(snapshot.runtime.observedEvents).toBe(0);
    expect(snapshot.runtime.memoryMiB).toBeGreaterThan(0);
    expect(snapshot.scope).toContain("this API process");
  });

  it("observes a real response classification without publishing private path material", () => {
    telemetry.observePublicBoundary("POST", "/api/desktop/agent/private-customer-name?token=secret", 401);
    const snapshot = telemetry.landingTelemetrySnapshot();
    expect(snapshot.events).toHaveLength(1);
    expect(snapshot.events[0].decision).toBe("HTTP 401");
    expect(snapshot.events[0].policy).toBe("CYBER-OBS-AUTH-1 · Authentication-required response");
    expect(snapshot.events[0].label).toBe("Authentication required");
    expect(snapshot.events[0].receipt).toContain("unsigned");
    expect(snapshot.sources[0].state).toBe("active");
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toMatch(/private-customer-name|token=secret/);
    expect(snapshot.events[0].assurance).toContain("not an attack verdict");
  });

  it("does not turn the landing poll, health requests, unknown paths or status garbage into activity", () => {
    for (const path of ["/public/landing-telemetry", "/api/public/landing-telemetry", "/healthz",
      "/api/enclave/health", "/customer/proprietary-id", "/auth/status"]) {
      telemetry.observePublicBoundary("GET", path, 200);
    }
    telemetry.observePublicBoundary("UNKNOWN", "/auth/me", 200);
    telemetry.observePublicBoundary("POST", "/auth/login", Number.NaN);
    expect(telemetry.landingTelemetrySnapshot().events).toEqual([]);
  });

  it("publishes only finite Governor outcomes and no supplied unknown text", () => {
    telemetry.observePublicGovernorTransition("allowed");
    telemetry.observePublicGovernorTransition("private payload attacker@example.com");
    const snapshot = telemetry.landingTelemetrySnapshot();
    expect(snapshot.events).toHaveLength(1);
    expect(snapshot.events[0].kind).toBe("governance");
    expect(snapshot.events[0].decision).toBe("ALLOWED");
    expect(snapshot.events[0].receipt).toContain("Durable governance receipt");
    expect(snapshot.events[0].assurance).toContain("not public chain verification");
    expect(JSON.stringify(snapshot)).not.toContain("attacker@example.com");
  });

  it("keeps keyed RTOS task context separate from bounded hardware timing proof", () => {
    telemetry.observePublicRtosContext(true);
    const event = telemetry.landingTelemetrySnapshot().events[0];
    expect(event.kind).toBe("rtos");
    expect(event.receipt).toContain("Keyed task-context");
    expect(event.assurance).toContain("not verified");
    expect(event.decision).toBe("CONTEXT_RECORDED");
  });

  it("keeps an unkeyed context receipt unkeyed", () => {
    telemetry.observePublicRtosContext(false);
    expect(telemetry.landingTelemetrySnapshot().events[0].receipt).toContain("Unkeyed");
  });

  it("caps public event history and separates lifetime observations from retained-window counts", () => {
    for (let i = 0; i < 150; i++) telemetry.observePublicBoundary("POST", "/auth/login", 403);
    const snapshot = telemetry.landingTelemetrySnapshot();
    expect(snapshot.events).toHaveLength(20);
    expect(snapshot.sources[0].count).toBe(128);
    expect(snapshot.runtime.observedEvents).toBe(150);
    expect(new Set(snapshot.events.map(event => event.id)).size).toBe(20);
  });

  it("ages sources independently and removes events outside the fifteen-minute window", () => {
    telemetry.observePublicGovernorTransition("denied");
    const future = new Date(Date.now() + 16 * 60_000);
    const snapshot = telemetry.landingTelemetrySnapshot(future);
    expect(snapshot.events).toEqual([]);
    expect(snapshot.sources.find(source => source.id === "governance")?.state).toBe("stale");
    expect(snapshot.sources[0].state).toBe("awaiting_events");
  });

  it("binds the exact published snapshot and policy to an unsigned reproducible checksum", () => {
    const snapshot = telemetry.landingTelemetrySnapshot();
    const { digest, ...projection } = snapshot.projection;
    const unsigned = { ...snapshot, projection };
    const expected = createHash("sha256").update(telemetry.canonicalPublicTelemetry(unsigned)).digest("hex");
    expect(digest).toBe(expected);
    expect(projection.assurance).toContain("Unsigned");
    expect(projection.receiptKind).toBe("SHA-256 snapshot checksum");
    expect(createHash("sha256").update(telemetry.canonicalPublicTelemetry({
      ...unsigned, scope: "tampered",
    })).digest("hex")).not.toBe(digest);
  });
});
