/**
 * Guardian Posse — Sensor Oscilloscope & Bad-Sensor Fault Detection Engine
 *
 * Pure, deterministic signal analysis for live network/Pi sensor telemetry.
 * STRICT-HONESTY:
 * - Never fabricates live readings; missing cadence is emitted as an explicit gap.
 * - Diagnostic simulation waveforms are clearly isolated in `generateDiagnosticPattern`
 *   and tagged `source: "diagnostic-simulator"` so they can never be confused with
 *   verified live sensor telemetry.
 */

export interface ScopeSample {
  id: string;
  ts: number; // epoch ms
  nodeId: string;
  channel: string;
  /** Primary numeric sensor pulse / modulation reading */
  value: number;
  unit: string;
  /** Inter-arrival interval from previous sample on this channel (ms) */
  deltaMs: number | null;
  /** Measured Nucleus compression savings percentage (0-100, or negative if expanded), null if uncompressed */
  compressionPct: number | null;
  originalBytes: number | null;
  sequence: number | null;
  verified: boolean;
  source: "live-telemetry" | "nucleus-receipt" | "diagnostic-simulator";
}

export type SensorFaultKind =
  | "flatline"
  | "dropout"
  | "noise_spike"
  | "compression_collapse"
  | "sequence_drift";

export interface SensorFault {
  kind: SensorFaultKind;
  severity: "critical" | "warning";
  label: string;
  detail: string;
  ts: number;
}

export interface ChannelStats {
  sampleCount: number;
  latestValue: number | null;
  minValue: number | null;
  maxValue: number | null;
  meanValue: number | null;
  stdDev: number | null;
  medianDeltaMs: number | null;
  latestDeltaMs: number | null;
  avgCompressionPct: number | null;
  lastSeenAgeMs: number | null;
}

export interface ChannelHealth {
  nodeId: string;
  channel: string;
  status: "healthy" | "degraded" | "fault" | "no_signal";
  faults: SensorFault[];
  /** Indices into the sorted sample array where a spike or anomaly occurred */
  faultSampleIndices: number[];
  /** Indices into the sorted sample array where a dropout gap precedes sample[i] */
  gapBeforeIndices: number[];
  stats: ChannelStats;
}

export type DiagnosticPattern =
  | "healthy_modulated"
  | "stuck_flatline"
  | "noisy_corrupted"
  | "intermittent_dropout";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

/**
 * Analyze a chronological stream of samples for a single sensor channel and
 * flag bad-sensor indicators:
 *  - Flatline / stuck-at-rail (near-zero variance across >= 6 consecutive samples)
 *  - Pulse dropout (inter-arrival > 2.5x median cadence or stale silence > 15s)
 *  - Modulation / noise spike (Modified Z-score |M_i| > 3.5)
 *  - Compression collapse (when compression is active, ratio drops < 15% on structured telemetry)
 *  - Sequence / clock drift (non-monotonic sequence or negative deltaMs)
 */
export function analyzeChannelHealth(
  rawSamples: ScopeSample[],
  options: {
    nowMs?: number;
    compressionExpected?: boolean;
    staleThresholdMs?: number;
  } = {},
): ChannelHealth {
  const nowMs = options.nowMs ?? Date.now();
  const staleThresholdMs = options.staleThresholdMs ?? 30_000;
  const compressionExpected = options.compressionExpected ?? true;

  if (rawSamples.length === 0) {
    return {
      nodeId: "unknown",
      channel: "unknown",
      status: "no_signal",
      faults: [],
      faultSampleIndices: [],
      gapBeforeIndices: [],
      stats: {
        sampleCount: 0,
        latestValue: null,
        minValue: null,
        maxValue: null,
        meanValue: null,
        stdDev: null,
        medianDeltaMs: null,
        latestDeltaMs: null,
        avgCompressionPct: null,
        lastSeenAgeMs: null,
      },
    };
  }

  const samples = [...rawSamples].sort((a, b) => a.ts - b.ts);
  const first = samples[0]!;
  const latest = samples[samples.length - 1]!;
  const values = samples.map((s) => s.value);
  const n = values.length;
  const mean = values.reduce((acc, v) => acc + v, 0) / n;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);

  const deltas: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i]!.ts - samples[i - 1]!.ts;
    if (Number.isFinite(dt) && dt > 0) deltas.push(dt);
  }
  const medDelta = deltas.length > 0 ? median(deltas) : null;
  const latestDelta = samples.length >= 2 ? samples[samples.length - 1]!.ts - samples[samples.length - 2]!.ts : null;

  const compVals = samples
    .map((s) => s.compressionPct)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgComp = compVals.length > 0 ? compVals.reduce((a, b) => a + b, 0) / compVals.length : null;
  const lastSeenAgeMs = Math.max(0, nowMs - latest.ts);

  const faults: SensorFault[] = [];
  const faultSampleIndices = new Set<number>();
  const gapBeforeIndices: number[] = [];

  // 1. Sequence / clock drift
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1]!;
    const cur = samples[i]!;
    if (
      prev.sequence !== null &&
      cur.sequence !== null &&
      cur.sequence <= prev.sequence
    ) {
      faultSampleIndices.add(i);
      if (!faults.some((f) => f.kind === "sequence_drift")) {
        faults.push({
          kind: "sequence_drift",
          severity: "warning",
          label: "SEQ DRIFT",
          detail: `Non-monotonic sequence (${prev.sequence} -> ${cur.sequence}); check node clock or duplicate transmitter.`,
          ts: cur.ts,
        });
      }
    }
  }

  // 2. Pulse dropout / cadence gap
  const gapCutoffMs = medDelta ? Math.max(medDelta * 2.5, 2500) : 10_000;
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i]!.ts - samples[i - 1]!.ts;
    if (dt > gapCutoffMs) {
      gapBeforeIndices.push(i);
      faultSampleIndices.add(i);
    }
  }
  if (gapBeforeIndices.length > 0) {
    const worstIdx = gapBeforeIndices[gapBeforeIndices.length - 1]!;
    const worstGap = samples[worstIdx]!.ts - samples[worstIdx - 1]!.ts;
    faults.push({
      kind: "dropout",
      severity: "critical",
      label: "PULSE DROPOUT",
      detail: `${gapBeforeIndices.length} cadence gap(s) detected (latest ${(worstGap / 1000).toFixed(1)}s vs ${(medDelta ? medDelta / 1000 : 0).toFixed(1)}s nominal).`,
      ts: samples[worstIdx]!.ts,
    });
  } else if (lastSeenAgeMs > staleThresholdMs) {
    faults.push({
      kind: "dropout",
      severity: "critical",
      label: "NO SIGNAL",
      detail: `No pulse received for ${(lastSeenAgeMs / 1000).toFixed(1)}s.`,
      ts: nowMs,
    });
  }

  // 3. Flatline / stuck-at-rail (last 6+ samples nearly identical)
  if (n >= 6) {
    const tail = values.slice(-6);
    const tailMean = tail.reduce((a, b) => a + b, 0) / tail.length;
    const tailVar = tail.reduce((a, b) => a + (b - tailMean) ** 2, 0) / tail.length;
    if (tailVar < 1e-6) {
      for (let i = n - 6; i < n; i++) faultSampleIndices.add(i);
      faults.push({
        kind: "flatline",
        severity: "critical",
        label: "FLATLINE / STUCK",
        detail: `Last ${tail.length} readings frozen at ${tailMean.toFixed(3)} ${latest.unit} (variance ≈ 0). Possible dead probe or stuck ADC.`,
        ts: latest.ts,
      });
    }
  }

  // 4. Modulation / noise spike via Modified Z-score (|M_i| > 3.5)
  if (n >= 5) {
    const med = median(values);
    const absDevs = values.map((v) => Math.abs(v - med));
    const mad = median(absDevs);
    if (mad > 1e-9) {
      let spikeCount = 0;
      let worstSpikeIdx = -1;
      let worstZ = 0;
      for (let i = 0; i < n; i++) {
        const modZ = Math.abs((0.6745 * (values[i]! - med)) / mad);
        if (modZ > 3.5) {
          spikeCount++;
          faultSampleIndices.add(i);
          if (modZ > worstZ) {
            worstZ = modZ;
            worstSpikeIdx = i;
          }
        }
      }
      if (spikeCount > 0 && worstSpikeIdx >= 0) {
        faults.push({
          kind: "noise_spike",
          severity: spikeCount >= 3 || worstZ > 6 ? "critical" : "warning",
          label: "MODULATION SPIKE",
          detail: `${spikeCount} outlier pulse(s) breached |Mᵢ| > 3.5 (peak |Mᵢ| = ${worstZ.toFixed(1)} at ${values[worstSpikeIdx]!.toFixed(2)} ${latest.unit}).`,
          ts: samples[worstSpikeIdx]!.ts,
        });
      }
    }
  }

  // 5. Nucleus compression collapse (unstructured/corrupted sensor noise loses codeword structure)
  if (compressionExpected && compVals.length >= 4) {
    const recentComp = compVals.slice(-4);
    const recentAvgComp = recentComp.reduce((a, b) => a + b, 0) / recentComp.length;
    if (recentAvgComp < 15) {
      faults.push({
        kind: "compression_collapse",
        severity: "critical",
        label: "ENTROPY / RATIO COLLAPSE",
        detail: `Recent Nucleus compression dropped to ${recentAvgComp.toFixed(1)}% (healthy structured telemetry ~65%). Strong indicator of noisy, uncalibrated, or failing sensor.`,
        ts: latest.ts,
      });
    }
  }

  let status: ChannelHealth["status"] = "healthy";
  if (lastSeenAgeMs > staleThresholdMs && n === 0) {
    status = "no_signal";
  } else if (faults.some((f) => f.severity === "critical")) {
    status = "fault";
  } else if (faults.length > 0) {
    status = "degraded";
  }

  return {
    nodeId: first.nodeId,
    channel: first.channel,
    status,
    faults,
    faultSampleIndices: [...faultSampleIndices].sort((a, b) => a - b),
    gapBeforeIndices,
    stats: {
      sampleCount: n,
      latestValue: latest.value,
      minValue,
      maxValue,
      meanValue: mean,
      stdDev,
      medianDeltaMs: medDelta,
      latestDeltaMs: latestDelta,
      avgCompressionPct: avgComp,
      lastSeenAgeMs,
    },
  };
}

/**
 * Extract numeric ScopeSamples from raw `/api/telemetry/packets` rows.
 * Inspects known numeric sensor/telemetry keys in `payload` without inventing data.
 */
const NUMERIC_TELEMETRY_KEYS: Array<{ key: string; label: string; unit: string }> = [
  { key: "sensor_value", label: "Sensor Reading", unit: "u" },
  { key: "value", label: "Signal Value", unit: "u" },
  { key: "dose_rate_mr_hr", label: "Dose Rate", unit: "mR/hr" },
  { key: "cpm", label: "Radiation CPM", unit: "CPM" },
  { key: "temp_c", label: "Temperature", unit: "°C" },
  { key: "cpu_temp_c", label: "CPU Temp", unit: "°C" },
  { key: "cpu_percent", label: "CPU Load", unit: "%" },
  { key: "mem_percent", label: "Memory", unit: "%" },
  { key: "voltage_v", label: "Voltage", unit: "V" },
  { key: "pressure_kpa", label: "Pressure", unit: "kPa" },
  { key: "vibration_g", label: "Vibration", unit: "g" },
  { key: "latency_ms", label: "Latency", unit: "ms" },
  { key: "rssi_dbm", label: "RF RSSI", unit: "dBm" },
];

export interface RawTelemetryPacket {
  id: number | string;
  node_id: string;
  epoch_seq?: string | number | null;
  payload?: Record<string, unknown> | null;
  verified?: boolean;
  received_at: string;
}

export function extractScopeSamplesFromPackets(packets: RawTelemetryPacket[]): ScopeSample[] {
  const out: ScopeSample[] = [];
  const sorted = [...packets].sort(
    (a, b) => Date.parse(a.received_at) - Date.parse(b.received_at),
  );
  const lastTsByKey = new Map<string, number>();

  for (const pkt of sorted) {
    const ts = Date.parse(pkt.received_at);
    if (!Number.isFinite(ts)) continue;
    const payload = pkt.payload && typeof pkt.payload === "object" ? pkt.payload : {};

    const rawComp =
      typeof payload.compression_pct === "number"
        ? payload.compression_pct
        : typeof payload.compressionRatio === "number" && payload.compressionRatio > 0
          ? (1 - 1 / payload.compressionRatio) * 100
          : null;
    const origBytes =
      typeof payload.original_bytes === "number"
        ? payload.original_bytes
        : typeof payload.originalBytes === "number"
          ? payload.originalBytes
          : null;
    const seq =
      pkt.epoch_seq !== undefined && pkt.epoch_seq !== null && Number.isFinite(Number(pkt.epoch_seq))
        ? Number(pkt.epoch_seq)
        : null;

    let matched = false;
    for (const def of NUMERIC_TELEMETRY_KEYS) {
      const val = payload[def.key];
      if (typeof val === "number" && Number.isFinite(val)) {
        matched = true;
        const chKey = `${pkt.node_id}::${def.key}`;
        const prevTs = lastTsByKey.get(chKey);
        const deltaMs = prevTs !== undefined ? ts - prevTs : null;
        lastTsByKey.set(chKey, ts);
        out.push({
          id: `${pkt.id}-${def.key}`,
          ts,
          nodeId: pkt.node_id,
          channel: def.label,
          value: val,
          unit: def.unit,
          deltaMs,
          compressionPct: rawComp,
          originalBytes: origBytes,
          sequence: seq,
          verified: Boolean(pkt.verified),
          source: "live-telemetry",
        });
      }
    }

    // If packet had no named sensor key, still plot any top-level finite numeric reading
    if (!matched) {
      for (const [k, v] of Object.entries(payload)) {
        if (
          typeof v === "number" &&
          Number.isFinite(v) &&
          !["timestamp", "ts", "seq", "sequence", "compression_pct", "compressionRatio", "original_bytes", "originalBytes"].includes(k)
        ) {
          const chKey = `${pkt.node_id}::${k}`;
          const prevTs = lastTsByKey.get(chKey);
          const deltaMs = prevTs !== undefined ? ts - prevTs : null;
          lastTsByKey.set(chKey, ts);
          out.push({
            id: `${pkt.id}-${k}`,
            ts,
            nodeId: pkt.node_id,
            channel: k,
            value: v,
            unit: "u",
            deltaMs,
            compressionPct: rawComp,
            originalBytes: origBytes,
            sequence: seq,
            verified: Boolean(pkt.verified),
            source: "live-telemetry",
          });
          break;
        }
      }
    }
  }
  return out;
}

/**
 * Deterministic diagnostic simulator for verifying bad-sensor detection UI
 * without hardware failures. Every sample is tagged `diagnostic-simulator`.
 */
export function generateDiagnosticPattern(
  pattern: DiagnosticPattern,
  count = 48,
  nowMs = Date.now(),
): ScopeSample[] {
  const stepMs = 1000;
  const startTs = nowMs - (count - 1) * stepMs;
  const samples: ScopeSample[] = [];
  let cursorTs = startTs;

  for (let i = 0; i < count; i++) {
    let dt = stepMs;
    if (pattern === "intermittent_dropout" && (i === 18 || i === 34)) {
      dt = 4500;
    }
    if (i > 0) cursorTs += dt;

    let value = 50 + 12 * Math.sin(i * 0.45) + 3 * Math.cos(i * 1.1);
    let compressionPct = 65.35 + 1.4 * Math.sin(i * 0.3);

    if (pattern === "stuck_flatline" && i >= count - 10) {
      value = 42.0;
      compressionPct = 98.4;
    } else if (pattern === "noisy_corrupted") {
      // Deterministic pseudo-noise + spikes + collapsed compression ratio
      const pseudo = Math.sin(i * 12.9898) * 43758.5453;
      const frac = pseudo - Math.floor(pseudo);
      value = 50 + (frac - 0.5) * 28 + (i === 22 || i === 35 || i === 41 ? 85 : 0);
      compressionPct = i >= count - 12 ? 8.2 + frac * 5 : 64.5;
    }

    samples.push({
      id: `diag-${pattern}-${i}`,
      ts: cursorTs,
      nodeId: `sim-${pattern}`,
      channel: "Diagnostic Sensor CH1",
      value: Number(value.toFixed(3)),
      unit: "mV",
      deltaMs: i === 0 ? null : dt,
      compressionPct: Number(compressionPct.toFixed(2)),
      originalBytes: 1024,
      sequence: i + 1,
      verified: false,
      source: "diagnostic-simulator",
    });
  }
  return samples;
}
