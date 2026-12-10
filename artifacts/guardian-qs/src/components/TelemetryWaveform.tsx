import { useEffect, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { telemetryWaveform, type TelemetryObservation } from "@/lib/telemetryWaveform";

export function TelemetryWaveform({ samples, transport, sampled = false }: {
  samples: TelemetryObservation[];
  transport: "connected" | "connecting" | "disconnected" | "polling";
  sampled?: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const wave = telemetryWaveform(samples, now);
  const available = transport === "connected" || transport === "polling";
  const status = !available
    ? `${transport === "connecting" ? "Connecting" : "Source disconnected"} · retained observations only`
    : !wave.recent
      ? `${transport === "polling" ? "Polling source" : "Stream connected"} · waiting for recent samples`
      : `${transport === "polling" ? "Polling source" : "Stream connected"} · receiving samples`;
  return <section aria-label="Telemetry activity waveform" className="rounded-xl border border-white/10 bg-[#060B14] p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <h3 className="font-semibold text-slate-200">Received telemetry waveform</h3>
      <span role="status" data-testid="telemetry-wave-status" className={available && wave.recent ? "text-cyan-300" : "text-slate-400"}>{status}</span>
    </div>
    <p className="mt-2 text-xs text-slate-400">
      {wave.observations.length} observed receipts in the last 5 minutes
      {wave.latest > 0 && <> · latest {new Date(wave.latest).toLocaleTimeString()}</>}
    </p>
    {wave.observations.length ? <div role="img" aria-label="Observed receipts per five-second time bucket" className="mt-3 h-[180px] w-full min-w-0">
      <ResponsiveContainer width="100%" height={180} minWidth={0}>
        <AreaChart data={wave.points} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
          <XAxis dataKey="time" type="number" domain={["dataMin", "dataMax"]} scale="time"
            tickFormatter={value => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            stroke="#94a3b8" minTickGap={40} />
          <YAxis allowDecimals={false} domain={[0, "auto"]} width={30} stroke="#94a3b8" />
          <Tooltip labelFormatter={value => `${new Date(Number(value)).toLocaleTimeString()} · 5-second bucket`}
            formatter={value => [Number(value).toLocaleString(), "Observed receipts"]}
            contentStyle={{ background: "#0A0F1E", borderColor: "#475569", color: "#fff" }} />
          <Area type="linear" dataKey="count" stroke="#61A9BD" fill="#61A9BD" fillOpacity={0.15}
            strokeWidth={2} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div> : <p className="flex h-[180px] items-center justify-center text-center text-sm text-slate-400" data-testid="telemetry-wave-empty">
      No recent samples in this authorized source. A connected stream alone cannot draw telemetry.
    </p>}
    <p className="mt-2 text-[11px] text-slate-400">Actual received timestamps, grouped into 5-second buckets; the current bucket is partial.
      Up to 50 buffered observations; gaps mean no buffered observation, not proven device silence.
      {sampled && " Snapshot polling can omit intermediate receipts."}
      {" "}Activity is not signature verification or proof of device liveness. No simulated signal.</p>
  </section>;
}
