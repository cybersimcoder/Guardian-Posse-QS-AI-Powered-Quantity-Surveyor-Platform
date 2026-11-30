import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Activity, Info, AlertTriangle } from "lucide-react";

const PRESETS = [
  { label: "100Mbps WAN, 50ms RTT", speed: "100", rtt: "50", window: "65" },
  { label: "1Gbps LAN, 1ms RTT", speed: "1000", rtt: "1", window: "1024" },
  { label: "10Gbps DC, 0.5ms RTT", speed: "10000", rtt: "0.5", window: "8192" },
  { label: "50Mbps Satellite, 600ms RTT", speed: "50", rtt: "600", window: "65" },
];

export default function TCPThroughputCalculator() {
  const [speedMbps, setSpeed] = useState("1000");
  const [rttMs, setRtt] = useState("10");
  const [windowKB, setWindow] = useState("64");
  const [windowScaling, setWindowScaling] = useState(false);
  const [scalingFactor, setScalingFactor] = useState("7");

  const r = useMemo(() => {
    const S = parseFloat(speedMbps);
    const R = parseFloat(rttMs);
    const W = parseFloat(windowKB) * 1024; // bytes
    if (!S || !R || !W || R <= 0) return null;

    const effectiveWindow = windowScaling ? W * Math.pow(2, parseInt(scalingFactor) || 0) : W;
    const bdp = (S * 1e6 / 8) * (R / 1000); // bytes
    const windowLimited = effectiveWindow / (R / 1000); // bytes/sec
    const linkLimited = S * 1e6 / 8; // bytes/sec
    const actualBps = Math.min(windowLimited, linkLimited);
    const actualMbps = actualBps * 8 / 1e6;
    const utilization = Math.min(100, (actualMbps / S) * 100);
    const windowSufficient = effectiveWindow >= bdp;
    const neededWindowKB = Math.ceil(bdp / 1024);
    const neededScaleExp = bdp > 65536 ? Math.ceil(Math.log2(bdp / 65536)) : 0;

    return {
      bdpKB: bdp / 1024,
      bdpMB: bdp / 1048576,
      windowLimitedMbps: windowLimited * 8 / 1e6,
      actualMbps,
      utilization,
      windowSufficient,
      neededWindowKB,
      neededScaleExp,
      effectiveWindowKB: effectiveWindow / 1024,
      isWindowBottleneck: windowLimited < linkLimited,
    };
  }, [speedMbps, rttMs, windowKB, windowScaling, scalingFactor]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="TCP Throughput Calculator — Bandwidth-Delay Product & Window Size | Kojie Tools"
        description="Calculate TCP maximum throughput from link speed, RTT, and window size. Understand bandwidth-delay product, window scaling, and why your WAN transfer is slower than expected. Free."
        keywords="tcp throughput calculator, bandwidth delay product, tcp window size calculator, tcp window scaling, why is my wan slow, network throughput, bdp calculator, tcp optimization"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-violet-500/10 border border-violet-500/20">
              <Activity className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">TCP Throughput Calculator</h1>
              <p className="text-sm text-muted-foreground">Bandwidth-Delay Product · Window Size · Wire-rate efficiency</p>
            </div>
          </div>
          <div className="bg-card border border-violet-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
            <span>TCP throughput = min(link speed, window size / RTT). On long-fat networks (high bandwidth × high latency), the TCP receive window is the bottleneck — not the link itself. This is why a 1Gbps link with a 600ms satellite RTT and a 64KB window maxes out at ~0.85 Mbps.</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap gap-2 mb-2">
            {PRESETS.map(p => (
              <button key={p.label} onClick={() => { setSpeed(p.speed); setRtt(p.rtt); setWindow(p.window); }}
                className="text-xs px-2.5 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-400 hover:bg-violet-500/20 font-mono transition-colors">
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: "Link Speed (Mbps)", val: speedMbps, set: setSpeed, ph: "1000" },
              { label: "Round-Trip Time — RTT (ms)", val: rttMs, set: setRtt, ph: "10" },
              { label: "TCP Receive Window (KB)", val: windowKB, set: setWindow, ph: "64" },
            ].map(f => (
              <div key={f.label}>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">{f.label}</label>
                <input type="number" value={f.val} onChange={e => f.set(e.target.value)} placeholder={f.ph}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <input type="checkbox" id="ws" checked={windowScaling} onChange={e => setWindowScaling(e.target.checked)}
              className="rounded border-border" />
            <label htmlFor="ws" className="text-sm text-foreground cursor-pointer">TCP Window Scaling enabled (RFC 1323)</label>
            {windowScaling && (
              <div className="flex items-center gap-2 ml-4">
                <label className="text-xs text-muted-foreground">Scale exponent (0–14):</label>
                <input type="number" value={scalingFactor} onChange={e => setScalingFactor(e.target.value)}
                  min="0" max="14" className="w-16 bg-background border border-border rounded-lg px-2 py-1 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
                <span className="text-xs text-muted-foreground">× {Math.pow(2, parseInt(scalingFactor) || 0).toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {r && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Max TCP Throughput", value: r.actualMbps >= 1000 ? `${(r.actualMbps/1000).toFixed(2)} Gbps` : `${r.actualMbps.toFixed(1)} Mbps`, color: r.utilization > 80 ? "text-green-400" : r.utilization > 40 ? "text-yellow-400" : "text-red-400" },
                { label: "Link Utilization", value: `${r.utilization.toFixed(1)}%`, color: r.utilization > 80 ? "text-green-400" : r.utilization > 40 ? "text-yellow-400" : "text-red-400" },
                { label: "Bandwidth-Delay Product", value: r.bdpMB >= 1 ? `${r.bdpMB.toFixed(2)} MB` : `${r.bdpKB.toFixed(1)} KB`, color: "text-foreground" },
                { label: "Effective Window", value: r.effectiveWindowKB >= 1024 ? `${(r.effectiveWindowKB/1024).toFixed(1)} MB` : `${r.effectiveWindowKB.toFixed(0)} KB`, color: r.windowSufficient ? "text-green-400" : "text-red-400" },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border rounded-xl p-3">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                  <p className={`text-lg font-mono font-bold ${k.color}`}>{k.value}</p>
                </div>
              ))}
            </div>

            {r.isWindowBottleneck && (
              <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 text-sm space-y-1">
                <div className="flex items-center gap-2 text-yellow-300 font-semibold">
                  <AlertTriangle className="w-4 h-4" /> TCP Window is the bottleneck — not the link
                </div>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Your link can carry <strong className="text-foreground">{parseFloat(speedMbps).toLocaleString()} Mbps</strong> but TCP's window size limits you to <strong className="text-yellow-300">{r.windowLimitedMbps.toFixed(1)} Mbps</strong>. The BDP is <strong className="text-foreground">{r.bdpKB.toFixed(0)} KB</strong> — your window must be at least this large to fill the pipe.
                  {!windowScaling && r.neededScaleExp > 0 && (
                    <> Enable TCP Window Scaling (RFC 1323) with exponent ≥ <strong className="text-foreground">{r.neededScaleExp}</strong> to reach wire rate. On Linux: <code className="text-green-400 bg-black/30 px-1 rounded">sysctl -w net.core.rmem_max=33554432</code>.</>
                  )}
                  {windowScaling && (
                    <> With scaling you need an effective window of <strong className="text-foreground">{r.neededWindowKB.toLocaleString()} KB</strong>.</>
                  )}
                </p>
              </div>
            )}

            {!r.isWindowBottleneck && (
              <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-sm flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-400 shrink-0" />
                <span className="text-green-300">Window size is sufficient to saturate the link. Throughput is link-limited, not window-limited.</span>
              </div>
            )}

            <div className="bg-card border border-border rounded-xl p-4 space-y-2 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground/80 text-sm">The math</p>
              <p>BDP = {parseFloat(speedMbps)} Mbps × {parseFloat(rttMs)} ms / 8 = <strong className="text-foreground">{r.bdpKB.toFixed(1)} KB</strong> — this is how much data is "in flight" on the wire at any moment.</p>
              <p>TCP max throughput = window size / RTT = {r.effectiveWindowKB.toFixed(0)} KB × 8 / {parseFloat(rttMs)}ms = <strong className="text-foreground">{r.windowLimitedMbps.toFixed(1)} Mbps</strong></p>
              <p>Actual throughput = min(link speed, window-limited rate) = min({parseFloat(speedMbps)}, {r.windowLimitedMbps.toFixed(1)}) = <strong className="text-foreground">{r.actualMbps.toFixed(1)} Mbps</strong></p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
