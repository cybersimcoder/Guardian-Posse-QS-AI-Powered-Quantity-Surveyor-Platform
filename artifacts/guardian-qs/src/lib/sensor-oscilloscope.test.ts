import { describe, it, expect } from "vitest";
import {
  analyzeChannelHealth,
  extractScopeSamplesFromPackets,
  generateDiagnosticPattern,
  type ScopeSample,
} from "./sensor-oscilloscope";

describe("sensor-oscilloscope fault detection", () => {
  it("reports healthy for a normal modulated sensor holding ~65.35% Nucleus compression", () => {
    const now = 1_700_000_000_000;
    const samples = generateDiagnosticPattern("healthy_modulated", 40, now);
    const health = analyzeChannelHealth(samples, { nowMs: now, compressionExpected: true });
    expect(health.status).toBe("healthy");
    expect(health.faults).toHaveLength(0);
    expect(health.stats.avgCompressionPct).toBeGreaterThan(60);
  });

  it("flags FLATLINE / STUCK when a sensor freezes on identical readings", () => {
    const now = 1_700_000_000_000;
    const samples = generateDiagnosticPattern("stuck_flatline", 40, now);
    const health = analyzeChannelHealth(samples, { nowMs: now, compressionExpected: true });
    expect(health.status).toBe("fault");
    expect(health.faults.some((f) => f.kind === "flatline")).toBe(true);
  });

  it("flags MODULATION SPIKE (|M_i| > 3.5) and COMPRESSION COLLAPSE for a noisy bad sensor", () => {
    const now = 1_700_000_000_000;
    const samples = generateDiagnosticPattern("noisy_corrupted", 48, now);
    const health = analyzeChannelHealth(samples, { nowMs: now, compressionExpected: true });
    expect(health.status).toBe("fault");
    expect(health.faults.some((f) => f.kind === "noise_spike")).toBe(true);
    expect(health.faults.some((f) => f.kind === "compression_collapse")).toBe(true);
  });

  it("flags PULSE DROPOUT and marks explicit gapBeforeIndices for missing cadence", () => {
    const now = 1_700_000_000_000;
    const samples = generateDiagnosticPattern("intermittent_dropout", 48, now);
    const health = analyzeChannelHealth(samples, { nowMs: now, compressionExpected: true });
    expect(health.status).toBe("fault");
    expect(health.faults.some((f) => f.kind === "dropout")).toBe(true);
    expect(health.gapBeforeIndices.length).toBeGreaterThanOrEqual(2);
  });

  it("flags SEQ DRIFT on non-monotonic sequence numbers", () => {
    const now = 1_700_000_000_000;
    const samples: ScopeSample[] = [1, 2, 3, 2, 5, 6].map((seq, i) => ({
      id: `s-${i}`,
      ts: now - (6 - i) * 1000,
      nodeId: "pi-1",
      channel: "Temp",
      value: 22 + Math.sin(i) * 2,
      unit: "°C",
      deltaMs: i === 0 ? null : 1000,
      compressionPct: 65,
      originalBytes: 512,
      sequence: seq,
      verified: true,
      source: "live-telemetry",
    }));
    const health = analyzeChannelHealth(samples, { nowMs: now });
    expect(health.faults.some((f) => f.kind === "sequence_drift")).toBe(true);
  });

  it("extracts numeric sensor samples cleanly from raw telemetry packets", () => {
    const extracted = extractScopeSamplesFromPackets([
      {
        id: 1,
        node_id: "sovereign-pi-1",
        epoch_seq: "10",
        payload: { cpu_temp_c: 48.2, compression_pct: 65.35, original_bytes: 1024 },
        verified: true,
        received_at: "2026-12-16T10:00:00.000Z",
      },
      {
        id: 2,
        node_id: "sovereign-pi-1",
        epoch_seq: "11",
        payload: { cpu_temp_c: 49.1, compression_pct: 66.1, original_bytes: 1024 },
        verified: true,
        received_at: "2026-12-16T10:00:02.000Z",
      },
    ]);
    expect(extracted).toHaveLength(2);
    expect(extracted[1]!.deltaMs).toBe(2000);
    expect(extracted[1]!.compressionPct).toBe(66.1);
    expect(extracted[1]!.source).toBe("live-telemetry");
  });
});
