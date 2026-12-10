import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Activity } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}control-loop-response`;

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

export default function ControlLoopResponse() {
  const [zeta,   setZeta]   = useState("0.7");
  const [wn,     setWn]     = useState("0.5");
  const [stepSize, setStepSize] = useState("100");
  const [mode, setMode] = useState<"params" | "pu">("params");
  const [Ku, setKu] = useState("");
  const [Pu, setPu] = useState("");

  type Result = {
    tr: number; tp: number; ts2: number; ts5: number; overshoot: number;
    wd: number; sigma: number; zeta: number; wn: number;
    steadyState: number; stepSize: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    let z = 0, w = 0;

    if (mode === "params") {
      z = parseFloat(zeta);
      w = parseFloat(wn);
      if (isNaN(z) || z <= 0)         { setError("Damping ratio ζ must be > 0."); return; }
      if (z >= 2)                       { setError("For damping ratio ζ > 2, the system is overdamped. Use ζ < 1 for underdamped (oscillatory) response."); return; }
      if (!w || w <= 0)                { setError("Natural frequency ωn must be > 0 rad/s."); return; }
    } else {
      const ku = parseFloat(Ku);
      const pu = parseFloat(Pu);
      if (!ku || ku <= 0) { setError("Ultimate gain Ku must be > 0."); return; }
      if (!pu || pu <= 0) { setError("Ultimate period Pu must be > 0."); return; }
      // From Z-N closed-loop: ζ ≈ 0.22 (1/4 decay), ωn ≈ 2π / Pu
      z = 0.22;
      w = (2 * Math.PI) / pu;
    }

    const step = parseFloat(stepSize) || 100;
    const wd    = w * Math.sqrt(Math.abs(1 - z * z)); // damped natural frequency
    const sigma = z * w; // decay rate

    // Rise time (10%-90%): approximate formula for underdamped
    const tr  = z < 1 ? (1 - 0.4167 * z + 2.917 * z * z) / w : (1 + 1.1 * z + 1.4 * z * z) / w;
    // Peak time (first overshoot)
    const tp  = z < 1 ? Math.PI / wd : Infinity;
    // Percent overshoot
    const os  = z < 1 ? Math.exp(-Math.PI * z / Math.sqrt(1 - z * z)) * 100 : 0;
    // Settling time: ±2% and ±5%
    const ts2 = 4 / sigma;
    const ts5 = 3 / sigma;

    setResult({ tr, tp, ts2, ts5, overshoot: os, wd, sigma, zeta: z, wn: w, steadyState: step, stepSize: step });
  }

  const osColor = (v: number) => v < 5 ? "text-emerald-400" : v < 15 ? "text-yellow-400" : "text-red-400";
  const tsColor = (v: number) => v < 10 ? "text-emerald-400" : v < 30 ? "text-yellow-400" : "text-red-400";

  return (
    <>
      <SiteMeta
        title="Control Loop Step Response Calculator — Rise Time, Overshoot, Settling Time"
        description="Calculate rise time, peak time, percent overshoot, and settling time from second-order system damping ratio and natural frequency. Licensed control systems tool."
        keywords="control loop step response, rise time settling time overshoot, second order system, damping ratio, natural frequency, ISA control"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Control Loop Step Response Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Control Loop Step Response</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">Second-order closed-loop step response — rise time (10–90%), peak time, percent overshoot, and settling time (±2% and ±5%) from damping ratio ζ and natural frequency ωn. Use after PID tuning to predict closed-loop behavior.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="flex gap-2">
            {(["params", "pu"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${mode === m ? "bg-sky-400/20 text-sky-400 border border-sky-400/30" : "border border-border text-muted-foreground hover:text-foreground"}`}>
                {m === "params" ? "ζ and ωn (System Params)" : "From Ultimate Gain/Period"}
              </button>
            ))}
          </div>

          {mode === "params" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Damping Ratio ζ (zeta)</Label>
                <Input value={zeta} onChange={e => setZeta(e.target.value)} placeholder="e.g. 0.7" />
                <p className="text-xs text-muted-foreground">ζ &lt; 1 = underdamped (oscillatory) · ζ = 1 = critically damped · ζ &gt; 1 = overdamped</p>
              </div>
              <div className="space-y-1.5">
                <Label>Natural Frequency ωn (rad/s)</Label>
                <Input value={wn} onChange={e => setWn(e.target.value)} placeholder="e.g. 0.5 rad/s" />
                <p className="text-xs text-muted-foreground">Undamped natural frequency — from system identification or desired bandwidth</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Ultimate Gain Ku</Label>
                <Input value={Ku} onChange={e => setKu(e.target.value)} placeholder="e.g. 5.0" />
              </div>
              <div className="space-y-1.5">
                <Label>Ultimate Period Pu (sec)</Label>
                <Input value={Pu} onChange={e => setPu(e.target.value)} placeholder="e.g. 40 sec" />
                <p className="text-xs text-muted-foreground">Approximate Z-N closed-loop: ζ ≈ 0.22, ωn = 2π / Pu</p>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Step Size (% or engineering units)</Label>
            <Input value={stepSize} onChange={e => setStepSize(e.target.value)} placeholder="e.g. 100 (for 100% step)" />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Calculate Step Response
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Stat label="Rise Time (10–90%)" value={`${result.tr.toFixed(3)} s`} color={tsColor(result.tr)} />
              <Stat label="Peak Time (1st overshoot)" value={result.tp === Infinity ? "No overshoot" : `${result.tp.toFixed(3)} s`} />
              <Stat label="% Overshoot" value={`${result.overshoot.toFixed(2)}%`} color={osColor(result.overshoot)} />
              <Stat label="Settling Time (±2%)" value={`${result.ts2.toFixed(3)} s`} color={tsColor(result.ts2)} />
              <Stat label="Settling Time (±5%)" value={`${result.ts5.toFixed(3)} s`} color={tsColor(result.ts5)} />
              <Stat label="Steady-State Output" value={`${result.steadyState}`} sub="no steady-state error (type 1)" color="text-emerald-400" />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">System Parameters</p>
              {[
                { label: "Damping ratio ζ",         value: result.zeta.toFixed(4), note: result.zeta < 1 ? "Underdamped — oscillatory" : result.zeta === 1 ? "Critically damped" : "Overdamped" },
                { label: "Natural frequency ωn",    value: `${result.wn.toFixed(4)} rad/s`, note: `= ${(result.wn / (2 * Math.PI)).toFixed(4)} Hz` },
                { label: "Damped frequency ωd",     value: `${result.wd.toFixed(4)} rad/s`, note: "ωd = ωn × √(1 − ζ²)" },
                { label: "Decay rate σ",            value: `${result.sigma.toFixed(4)} /s`, note: "σ = ζ × ωn — envelope decay" },
                { label: "Peak overshoot value",    value: result.overshoot > 0 ? `${(result.steadyState * (1 + result.overshoot / 100)).toFixed(2)}` : "—", note: "Steady-state × (1 + OS/100)" },
              ].map(r => (
                <div key={r.label} className="flex justify-between text-xs py-1 border-b border-border/40 last:border-0 gap-4">
                  <div><p className="font-semibold text-foreground">{r.label}</p><p className="text-muted-foreground/70">{r.note}</p></div>
                  <span className="font-mono font-bold text-sm shrink-0">{r.value}</span>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-2xl p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2 mb-3">Damping Ratio Reference</p>
              <div className="space-y-1">
                {[
                  { z: "0.2",  os: "52.7%", desc: "Highly underdamped — severe oscillation" },
                  { z: "0.5",  os: "16.3%", desc: "Light damping — some overshoot acceptable" },
                  { z: "0.707",os: "4.3%",  desc: "Optimal ITAE / Butterworth — good speed + stability" },
                  { z: "1.0",  os: "0%",    desc: "Critically damped — fastest no-overshoot response" },
                  { z: ">1.0", os: "0%",    desc: "Overdamped — slow, sluggish response" },
                ].map(r => (
                  <div key={r.z} className={`flex gap-4 text-xs py-1 border-b border-border/30 last:border-0 ${Math.abs(parseFloat(r.z) - result.zeta) < 0.05 ? "text-sky-400 font-semibold" : "text-muted-foreground"}`}>
                    <span className="font-mono w-16 shrink-0">ζ = {r.z}</span>
                    <span className="w-16 shrink-0">{r.os} OS</span>
                    <span>{r.desc}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>Second-order closed-loop transfer function: Y(s)/R(s) = ωn² / (s² + 2ζωns + ωn²). Overshoot = exp(−πζ/√(1−ζ²)). Rise time approximation per Ogata, Modern Control Engineering 5th Ed. Settling time: 4/σ (±2%), 3/σ (±5%). ISA-5.9 defines closed-loop response specification metrics.</p>
            </div>
            <SaveToProject
              tool="control-loop-response"
              toolLabel="Control Loop Response Calculator"
              inputs={{ mode, zeta, wn, stepSize, Ku, Pu }}
              outputs={{ overshoot_pct: +result.overshoot.toFixed(2), riseTime_s: +result.tr.toFixed(4), settleTime2pct_s: +result.ts2.toFixed(4), zeta: +result.zeta.toFixed(3), wn: +result.wn.toFixed(4) }}
              resultSummary={`ζ=${result.zeta.toFixed(2)} ωn=${result.wn.toFixed(3)} OS=${result.overshoot.toFixed(1)}%`}
            />
          </div>
        )}
      </div>
    </>
  );
}
