/**
 * Module-integrity smoke test — guardianposse-grid NucleusTelemetry
 * Page uses HTMLCanvasElement/async timers that fire post-teardown.
 * Module-integrity-only to avoid unhandled jsdom canvas errors.
 */
import { describe, it, expect } from "vitest";
import nucleusSource from "../NucleusTelemetry.tsx?raw";

describe("guardianposse-grid NucleusTelemetry — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../NucleusTelemetry");
    expect(typeof mod.default).toBe("function");
  });

  it("labels generated telemetry as synthetic and separates demo metrics from production readiness", () => {
    expect(nucleusSource).toContain("SOURCE: SYNTHETIC");
    expect(nucleusSource).toContain("No live sensors, instrument readings, hardware target, or production readiness determination.");
    expect(nucleusSource).toContain("Synthetic Demo Metrics · Not Production Readiness");
    expect(nucleusSource).not.toContain("Hardware-Enforced Telemetry Testbed");
    expect(nucleusSource).not.toContain("Telemetry pipeline operating at this tier");
  });

  it("describes PUF and port isolation as unimplemented demo concepts, not physical attestations", () => {
    expect(nucleusSource).toContain("PUF-Inspired Demo Key Fingerprint");
    expect(nucleusSource).toContain("does not reflect fabrication variance or provide hardware key custody.");
    expect(nucleusSource).toContain("Hypothetical hardware design concept:");
    expect(nucleusSource).toContain("neither implements nor attests physical port isolation.");
    expect(nucleusSource).toContain("does not establish device-local custody or non-repudiation.");

    expect(nucleusSource).not.toContain("fabrication-variance CRTA seed");
    expect(nucleusSource).not.toContain("Non-extractable from interface");
    expect(nucleusSource).not.toContain("physically isolated at silicon");
    expect(nucleusSource).not.toContain("attestation implicit in card presence");
  });
});
