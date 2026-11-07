import { describe, expect, it } from "vitest";
import { encodeNC2, decodeNC2 } from "@guardian-posse/nucleus-sdk";
import { decodePiNucleusTelemetry } from "./piNucleusTelemetry.js";
// Standalone delivered agent; source-only interoperability test, not a Pi run.
// @ts-ignore standalone .mjs script intentionally has no declaration package.
import { compressPiOwnTelemetry, encodePiTelemetryBytes } from "../../../../scripts/pi-telemetry/pi-fleet-agent.mjs";

describe("Pi source encoder / Hub decoder NC2 interoperability", () => {
  it.each([
    Buffer.from("telemetry telemetry telemetry ".repeat(60)),
    Buffer.from([0, 1, 254, 255, 0, 42]),
    Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 37) % 256)),
  ])("matches the canonical SDK bytes and restores exact input", input => {
    const wire = encodePiTelemetryBytes(input), canonical = encodeNC2(input);
    expect(wire.strategy).toBe(canonical.strategy);
    expect(wire.bytes.equals(canonical.bytes)).toBe(true);
    expect(decodeNC2(wire.bytes, wire.strategy, input.length).equals(input)).toBe(true);
  });
  it("decodes own telemetry while preserving separate survey custody", () => {
    const payload = { role: "sovereign", label: "Pi 1", health: "ok",
      networkGovernance: { status: "observed", counters: "bounded ".repeat(100) },
      calculatorMeasurements: { source: { sha256: "a".repeat(64) }, pending: true } };
    const wire = compressPiOwnTelemetry(payload);
    const result = decodePiNucleusTelemetry(wire)!;
    expect(result.payload).toEqual(payload);
    expect(result.observation.status).toBe("verified-lossless");
    expect(result.observation.originalSha256).toBe(result.observation.restoredSha256);
    expect(wire.calculatorMeasurements).toEqual(payload.calculatorMeasurements);
  });
  it("supports old uncompressed signed receipts without inventing Pi 1 compression", () => {
    expect(decodePiNucleusTelemetry({ role: "sovereign", health: "ok" })).toBeNull();
    expect(() => compressPiOwnTelemetry({ role: "pentest" })).toThrow();
  });
  it.each(["packed", "originalSha256", "encodedSha256", "originalBytes", "profile", "strategy"])(
    "rejects altered %s instead of declaring a round trip", field => {
      const wire = compressPiOwnTelemetry({ role: "sovereign", label: "Pi 1", health: "ok" });
      wire.nucleusTelemetry[field] = field === "originalBytes" ? 10_000_000 : "invalid";
      expect(() => decodePiNucleusTelemetry(wire)).toThrow();
    });
  it("binds the decoded role and source metadata", () => {
    const wire = compressPiOwnTelemetry({ role: "sovereign", label: "Pi 1", health: "ok" });
    expect(() => decodePiNucleusTelemetry({ ...wire, label: "Different device" })).toThrow();
    expect(() => decodePiNucleusTelemetry({ ...wire, role: "pentest" })).toThrow();
  });
  it("retains explicit passthrough and measured overhead rather than positive savings guarantees", () => {
    const result = decodePiNucleusTelemetry(compressPiOwnTelemetry({
      role: "sovereign", label: "Pi 1", health: "ok",
    }))!;
    expect(result.observation.netEnvelopeSavingsPercent).toBeLessThan(0);
    expect(result.observation.envelopeBytes).toBeGreaterThan(result.observation.originalBytes);
  });
});
