import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import {
  analyzeChannelHealth,
  extractScopeSamplesFromPackets,
  generateDiagnosticPattern,
  type DiagnosticPattern,
  type RawTelemetryPacket,
  type ScopeSample,
} from "@/lib/sensor-oscilloscope";
import type { PipelineMode } from "./NucleusPipelineSwitch";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";

const SENSOR_OSCILLOSCOPE_GATES: readonly ReadinessGateStep[] = [
  {
    id: "live-telemetry-source",
    label: "Live telemetry source active",
    requirement: "Oscilloscope is inspecting live packets from /api/telemetry/ingest rather than the synthetic simulator.",
    evidenceSource: "GET /api/telemetry/ingest",
    fieldKey: "sourceMode",
    unmetValue: "diagnostic",
    metValue: "live",
  },
  {
    id: "minimum-pulse-window",
    label: "Minimum pulse window received",
    requirement: "At least 2 valid telemetry pulses are present on the selected sensor channel.",
    evidenceSource: "sensorOscilloscope.sampleCount",
    fieldKey: "sampleCount",
    unmetValue: 0,
    metValue: 12,
  },
  {
    id: "zero-critical-faults",
    label: "No critical bad-sensor faults",
    requirement: "Channel passes flatline, pulse dropout, modulation spike (|Mi| > 3.5), and compression ratio checks.",
    evidenceSource: "analyzeChannelHealth().faults",
    fieldKey: "criticalFaultCount",
    unmetValue: 1,
    metValue: 0,
  },
];

type ScopeSourceMode = "live" | "diagnostic";
type TimebaseSec = 30 | 120 | 600;

const DIAGNOSTIC_LABELS: Record<DiagnosticPattern, string> = {
  healthy_modulated: "Healthy Modulated Sensor (~65.35% Nucleus)",
  stuck_flatline: "Bad Sensor: Stuck / Flatline ADC",
  noisy_corrupted: "Bad Sensor: Modulation Spikes + Ratio Collapse",
  intermittent_dropout: "Bad Sensor: Intermittent Pulse Dropout",
};

function statusBadgeClass(status: "healthy" | "degraded" | "fault" | "no_signal"): string {
  switch (status) {
    case "healthy":
      return "border-emerald-700/70 bg-emerald-950/50 text-emerald-300";
    case "degraded":
      return "border-amber-700/70 bg-amber-950/50 text-amber-300";
    case "fault":
      return "border-rose-600 bg-rose-950/60 text-rose-200";
    case "no_signal":
      return "border-slate-700 bg-slate-900 text-slate-400";
  }
}

function ScopeTraceSvg({
  samples,
  gapBeforeIndices,
  faultSampleIndices,
  trace,
  stroke,
  unit,
  referenceLine,
}: {
  samples: ScopeSample[];
  gapBeforeIndices: number[];
  faultSampleIndices: number[];
  trace: "value" | "deltaMs" | "compressionPct";
  stroke: string;
  unit: string;
  referenceLine?: { value: number; label: string };
}) {
  const W = 680;
  const H = 110;
  const padX = 8;
  const padY = 10;

  const points = samples
    .map((s, idx) => {
      const yVal =
        trace === "value" ? s.value : trace === "deltaMs" ? s.deltaMs : s.compressionPct;
      return { idx, yVal, ts: s.ts };
    })
    .filter((p): p is { idx: number; yVal: number; ts: number } => typeof p.yVal === "number" && Number.isFinite(p.yVal));

  if (points.length < 2) {
    return (
      <div className="flex h-[110px] items-center justify-center rounded border border-slate-800/80 bg-[#030b14] font-mono text-xs text-slate-500">
        NO SIGNAL — awaiting at least 2 telemetry pulses on this channel
      </div>
    );
  }

  const vals = points.map((p) => p.yVal);
  if (referenceLine) vals.push(referenceLine.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(rawMax - rawMin, 1e-3);
  const lo = rawMin - span * 0.12;
  const hi = rawMax + span * 0.12;

  const xFor = (i: number) => padX + (i / Math.max(samples.length - 1, 1)) * (W - padX * 2);
  const yFor = (v: number) => padY + (1 - (v - lo) / (hi - lo)) * (H - padY * 2);

  const gapSet = new Set(gapBeforeIndices);
  const faultSet = new Set(faultSampleIndices);

  // Split polyline into continuous segments across dropout gaps
  const segments: Array<Array<{ x: number; y: number; idx: number }>> = [];
  const gapRects: Array<{ x1: number; x2: number }> = [];
  let current: Array<{ x: number; y: number; idx: number }> = [];

  for (const p of points) {
    const pt = { x: xFor(p.idx), y: yFor(p.yVal), idx: p.idx };
    if (gapSet.has(p.idx) && current.length > 0) {
      gapRects.push({ x1: current[current.length - 1]!.x, x2: pt.x });
      segments.push(current);
      current = [pt];
    } else {
      current.push(pt);
    }
  }
  if (current.length > 0) segments.push(current);

  const latest = points[points.length - 1]!;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="h-[110px] w-full rounded border border-slate-800/90 bg-[#030b14]"
      role="img"
      aria-label={`Oscilloscope ${trace} trace`}
    >
      {/* Phosphor graticule grid */}
      {[0.2, 0.4, 0.6, 0.8].map((frac) => (
        <line
          key={`h-${frac}`}
          x1={padX}
          y1={padY + frac * (H - padY * 2)}
          x2={W - padX}
          y2={padY + frac * (H - padY * 2)}
          stroke="rgba(56, 189, 248, 0.10)"
          strokeWidth={0.7}
          strokeDasharray="3 4"
        />
      ))}
      {[0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].map((frac) => (
        <line
          key={`v-${frac}`}
          x1={padX + frac * (W - padX * 2)}
          y1={padY}
          x2={padX + frac * (W - padX * 2)}
          y2={H - padY}
          stroke="rgba(56, 189, 248, 0.07)"
          strokeWidth={0.7}
        />
      ))}

      {/* Optional reference baseline (e.g. 65.35% Nucleus target) */}
      {referenceLine && (
        <>
          <line
            x1={padX}
            y1={yFor(referenceLine.value)}
            x2={W - padX}
            y2={yFor(referenceLine.value)}
            stroke="rgba(52, 211, 153, 0.45)"
            strokeWidth={1}
            strokeDasharray="5 4"
          />
          <text
            x={padX + 4}
            y={Math.max(12, yFor(referenceLine.value) - 3)}
            fill="rgba(52, 211, 153, 0.8)"
            fontSize="9"
            fontFamily="monospace"
          >
            {referenceLine.label}
          </text>
        </>
      )}

      {/* Explicit NO SIGNAL dropout bands */}
      {gapRects.map((g, idx) => (
        <g key={`gap-${idx}`}>
          <rect
            x={g.x1}
            y={padY}
            width={Math.max(6, g.x2 - g.x1)}
            height={H - padY * 2}
            fill="rgba(244, 63, 94, 0.16)"
          />
          <line
            x1={g.x1}
            y1={H / 2}
            x2={g.x2}
            y2={H / 2}
            stroke="#fb7185"
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />
        </g>
      ))}

      {/* Continuous waveform segments */}
      {segments.map((seg, idx) => (
        <polyline
          key={`seg-${idx}`}
          points={seg.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")}
          fill="none"
          stroke={stroke}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      ))}

      {/* Fault sample markers */}
      {points
        .filter((p) => faultSet.has(p.idx))
        .map((p) => (
          <circle
            key={`fault-${p.idx}`}
            cx={xFor(p.idx)}
            cy={yFor(p.yVal)}
            r={3.2}
            fill="#f43f5e"
            stroke="#fff"
            strokeWidth={0.7}
          />
        ))}

      {/* Latest live cursor dot + readout */}
      <circle cx={xFor(latest.idx)} cy={yFor(latest.yVal)} r={3.5} fill={stroke} />
      <text x={W - padX - 4} y={14} textAnchor="end" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
        {latest.yVal.toFixed(2)} {unit} (min {rawMin.toFixed(1)} · max {rawMax.toFixed(1)})
      </text>
    </svg>
  );
}

export function SensorOscilloscopePanel({
  pipelineMode = "on",
}: {
  pipelineMode?: PipelineMode;
}) {
  const auth = useAuth();
  const apiBase = getApiBase();
  const ready = auth.isLoaded && auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const credentials: RequestCredentials = operatorAuthSource(auth) === "platform" ? "omit" : "include";

  const [sourceMode, setSourceMode] = useState<ScopeSourceMode>("live");
  const [diagPattern, setDiagPattern] = useState<DiagnosticPattern>("healthy_modulated");
  const [timebaseSec, setTimebaseSec] = useState<TimebaseSec>(120);
  const [frozen, setFrozen] = useState(false);
  const [liveSamples, setLiveSamples] = useState<ScopeSample[]>([]);
  const [selectedChannelKey, setSelectedChannelKey] = useState<string>("");
  const [feedStatus, setFeedStatus] = useState<string>("Idle");
  const [tickNow, setTickNow] = useState<number>(() => Date.now());

  const pollLivePackets = useCallback(async () => {
    if (!ready || frozen || sourceMode !== "live") return;
    try {
      const token = await auth.getApiToken?.();
      const res = await fetch(`${apiBase}/api/telemetry/packets?limit=120`, {
        method: "GET",
        credentials,
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        setFeedStatus(`Telemetry packet feed HTTP ${res.status}`);
        return;
      }
      const json = (await res.json()) as { packets?: RawTelemetryPacket[] };
      const extracted = extractScopeSamplesFromPackets(json.packets ?? []);
      setLiveSamples(extracted);
      setTickNow(Date.now());
      setFeedStatus(
        extracted.length > 0
          ? `Live · ${extracted.length} pulse sample(s) loaded`
          : "Live · connected, awaiting numeric sensor pulses",
      );
    } catch {
      setFeedStatus("Telemetry feed unreachable");
    }
  }, [apiBase, auth, credentials, frozen, ready, sourceMode]);

  useEffect(() => {
    if (sourceMode !== "live" || !ready) return;
    void pollLivePackets();
    const id = window.setInterval(() => {
      void pollLivePackets();
    }, 3000);
    return () => window.clearInterval(id);
  }, [pollLivePackets, ready, sourceMode]);

  // Advance diagnostic clock smoothly when in diagnostic simulator mode
  useEffect(() => {
    if (sourceMode !== "diagnostic" || frozen) return;
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [frozen, sourceMode]);

  const activeSamples = useMemo(() => {
    if (sourceMode === "diagnostic") {
      return generateDiagnosticPattern(diagPattern, 48, tickNow);
    }
    const cutoff = tickNow - timebaseSec * 1000;
    const withinWindow = liveSamples.filter((s) => s.ts >= cutoff);
    return withinWindow.length > 0 ? withinWindow : liveSamples.slice(-60);
  }, [diagPattern, liveSamples, sourceMode, tickNow, timebaseSec]);

  const channels = useMemo(() => {
    const map = new Map<string, { key: string; nodeId: string; channel: string; samples: ScopeSample[] }>();
    for (const s of activeSamples) {
      const key = `${s.nodeId}::${s.channel}`;
      const existing = map.get(key);
      if (existing) existing.samples.push(s);
      else map.set(key, { key, nodeId: s.nodeId, channel: s.channel, samples: [s] });
    }
    return [...map.values()];
  }, [activeSamples]);

  const currentChannel =
    channels.find((c) => c.key === selectedChannelKey) ?? channels[0] ?? null;

  const health = useMemo(
    () =>
      analyzeChannelHealth(currentChannel?.samples ?? [], {
        nowMs: tickNow,
        compressionExpected: pipelineMode === "on",
      }),
    [currentChannel, pipelineMode, tickNow],
  );

  return (
    <section
      data-testid="sensor-oscilloscope-panel"
      className="rounded-xl border border-cyan-800/60 bg-[#050f1d] p-4 md:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-300">
            Live Sensor Oscilloscope · Pulse, Modulation &amp; Bad-Sensor Diagnostics
          </p>
          <h3 className="mt-1 text-base font-semibold text-slate-100">
            Network Sensor Waveform &amp; Fault Analyzer
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Inspect raw sensor modulations, inter-arrival pulse jitter (Δt), and Nucleus compression ratio side-by-side to catch flatlined, noisy, or dropping sensors immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="scope-health-badge"
            className={`rounded border px-2.5 py-1 font-mono text-xs uppercase font-semibold ${statusBadgeClass(health.status)}`}
          >
            {health.status === "healthy"
              ? "Sensor Healthy"
              : health.status === "fault"
                ? "Bad Sensor Fault"
                : health.status === "degraded"
                  ? "Sensor Degraded"
                  : "No Signal"}
          </span>
          <button
            type="button"
            onClick={() => setFrozen((f) => !f)}
            data-testid="scope-freeze-toggle"
            className={`rounded border px-2.5 py-1 font-mono text-xs ${
              frozen
                ? "border-amber-500 bg-amber-950/60 text-amber-200"
                : "border-cyan-700 bg-cyan-950/40 text-cyan-200 hover:bg-cyan-900/50"
            }`}
          >
            {frozen ? "FROZEN (Resume)" : "RUN (Freeze)"}
          </button>
        </div>
      </div>

      {/* Controls bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs">
        <div className="flex rounded border border-slate-700 overflow-hidden font-mono">
          <button
            type="button"
            data-testid="scope-source-live"
            onClick={() => setSourceMode("live")}
            className={`px-2.5 py-1 ${
              sourceMode === "live" ? "bg-cyan-800 text-white" : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            Live Network Sensors
          </button>
          <button
            type="button"
            data-testid="scope-source-diagnostic"
            onClick={() => setSourceMode("diagnostic")}
            className={`px-2.5 py-1 ${
              sourceMode === "diagnostic" ? "bg-amber-700 text-white" : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            Bad-Sensor Simulator
          </button>
        </div>

        {sourceMode === "diagnostic" ? (
          <select
            aria-label="Diagnostic fault pattern"
            data-testid="scope-diagnostic-select"
            value={diagPattern}
            onChange={(e) => setDiagPattern(e.target.value as DiagnosticPattern)}
            className="rounded border border-amber-700/70 bg-slate-900 px-2.5 py-1 font-mono text-xs text-amber-200"
          >
            {(Object.keys(DIAGNOSTIC_LABELS) as DiagnosticPattern[]).map((k) => (
              <option key={k} value={k}>
                {DIAGNOSTIC_LABELS[k]}
              </option>
            ))}
          </select>
        ) : (
          <select
            aria-label="Sensor channel"
            value={currentChannel?.key ?? ""}
            onChange={(e) => setSelectedChannelKey(e.target.value)}
            className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-200"
          >
            {channels.length === 0 ? (
              <option value="">No active live sensor channels</option>
            ) : (
              channels.map((ch) => (
                <option key={ch.key} value={ch.key}>
                  {ch.nodeId} · {ch.channel} ({ch.samples.length})
                </option>
              ))
            )}
          </select>
        )}

        <div className="ml-auto flex items-center gap-1.5 font-mono">
          <span className="text-slate-500">Timebase:</span>
          {([30, 120, 600] as TimebaseSec[]).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setTimebaseSec(sec)}
              className={`rounded border px-2 py-0.5 text-[11px] ${
                timebaseSec === sec
                  ? "border-cyan-500 bg-cyan-950/60 text-cyan-200"
                  : "border-slate-800 bg-slate-900 text-slate-400"
              }`}
            >
              {sec < 60 ? `${sec}s` : `${sec / 60}m`}
            </button>
          ))}
        </div>
      </div>

      {sourceMode === "diagnostic" && (
        <div
          data-testid="scope-diagnostic-banner"
          className="rounded border border-amber-700/60 bg-amber-950/30 px-3 py-2 font-mono text-[11px] text-amber-200"
        >
          DIAGNOSTIC TEST SIGNAL — NOT LIVE SENSOR DATA. Use this mode to verify bad-sensor detection thresholds without hardware faults.
        </div>
      )}

      {/* Three synchronized scope channels */}
      <div className="space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
            <span className="text-cyan-300">CH1 · Sensor Pulse &amp; Modulation ({currentChannel?.channel ?? "—"})</span>
            <span className="text-slate-400">
              {health.stats.meanValue !== null
                ? `μ=${health.stats.meanValue.toFixed(2)} · σ=${(health.stats.stdDev ?? 0).toFixed(2)}`
                : feedStatus}
            </span>
          </div>
          <ScopeTraceSvg
            samples={currentChannel?.samples ?? []}
            gapBeforeIndices={health.gapBeforeIndices}
            faultSampleIndices={health.faultSampleIndices}
            trace="value"
            stroke="#22d3ee"
            unit={currentChannel?.samples[0]?.unit ?? "u"}
          />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
              <span className="text-amber-300">CH2 · Pulse Cadence / Jitter (Δt ms)</span>
              <span className="text-slate-400">
                {health.stats.medianDeltaMs !== null ? `median ${health.stats.medianDeltaMs.toFixed(0)} ms` : "—"}
              </span>
            </div>
            <ScopeTraceSvg
              samples={currentChannel?.samples ?? []}
              gapBeforeIndices={health.gapBeforeIndices}
              faultSampleIndices={health.gapBeforeIndices}
              trace="deltaMs"
              stroke="#fbbf24"
              unit="ms"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
              <span className="text-emerald-300">CH3 · Nucleus Codeword Compression (%)</span>
              <span className="text-slate-400">
                {health.stats.avgCompressionPct !== null
                  ? `avg ${health.stats.avgCompressionPct.toFixed(2)}%`
                  : pipelineMode === "on"
                    ? "awaiting ratio"
                    : `pipeline ${pipelineMode.toUpperCase()}`}
              </span>
            </div>
            <ScopeTraceSvg
              samples={currentChannel?.samples ?? []}
              gapBeforeIndices={health.gapBeforeIndices}
              faultSampleIndices={[]}
              trace="compressionPct"
              stroke="#34d399"
              unit="%"
              referenceLine={{ value: 65.35, label: "65.35% Nucleus ref" }}
            />
          </div>
        </div>
      </div>

      {/* Bad-sensor fault diagnostics strip */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2" data-testid="scope-fault-list">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase text-slate-400">
          <span>Automated Bad-Sensor Diagnostics</span>
          <span>{health.stats.sampleCount} sample(s) analyzed</span>
        </div>
        {health.faults.length === 0 ? (
          <p className="text-xs text-slate-300">
            {health.stats.sampleCount > 0
              ? "No flatlines, dropouts, modulation spikes (|Mᵢ| > 3.5), or compression collapses detected on this channel."
              : "Connect a live Pi / network sensor publishing to /api/telemetry/ingest (or switch to Bad-Sensor Simulator) to inspect live pulses."}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {health.faults.map((f, idx) => (
              <li
                key={`${f.kind}-${idx}`}
                className={`flex flex-wrap items-start gap-2 rounded border px-2.5 py-1.5 text-xs ${
                  f.severity === "critical"
                    ? "border-rose-700/70 bg-rose-950/40 text-rose-100"
                    : "border-amber-700/70 bg-amber-950/30 text-amber-100"
                }`}
              >
                <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                  {f.label}
                </span>
                <span className="flex-1">{f.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ReadinessGateSwitch
        id="sensor-oscilloscope"
        kind="NOT_VERIFIED"
        subject="Live Sensor Oscilloscope"
        gates={SENSOR_OSCILLOSCOPE_GATES}
      />
    </section>
  );
}
