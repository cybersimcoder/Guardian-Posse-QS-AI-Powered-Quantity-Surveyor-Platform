import { useState, useMemo } from "react";
import { Activity, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const R_UNITS = ["Ω", "kΩ", "MΩ"];
const C_UNITS = ["pF", "nF", "µF", "mF"];
const R_MULT: Record<string, number> = { Ω: 1, kΩ: 1e3, MΩ: 1e6 };
const C_MULT: Record<string, number> = { pF: 1e-12, nF: 1e-9, µF: 1e-6, mF: 1e-3 };

function fmtTime(sec: number): string {
  if (sec < 1e-9) return `${(sec * 1e12).toFixed(2)} ps`;
  if (sec < 1e-6) return `${(sec * 1e9).toFixed(2)} ns`;
  if (sec < 1e-3) return `${(sec * 1e6).toFixed(2)} µs`;
  if (sec < 1) return `${(sec * 1e3).toFixed(2)} ms`;
  return `${sec.toFixed(4)} s`;
}

export default function RCTimeConstant() {
  const [R, setR] = useCalcParams("R", "10");
  const [rUnit, setRUnit] = useCalcParams("rUnit", "kΩ");
  const [C, setC] = useCalcParams("C", "100");
  const [cUnit, setCUnit] = useCalcParams("cUnit", "µF");
  const [Vs, setVs] = useCalcParams("Vs", "5");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const Rv = (parseFloat(R) || 0) * (R_MULT[rUnit] ?? 1);
    const Cv = (parseFloat(C) || 0) * (C_MULT[cUnit] ?? 1e-6);
    const V = parseFloat(Vs) || 5;
    if (!Rv || !Cv) return null;
    const tau = Rv * Cv;
    const fc = 1 / (2 * Math.PI * tau);
    const points = [1, 2, 3, 4, 5].map(n => ({
      n, time: n * tau, pct: (1 - Math.exp(-n)) * 100, voltage: V * (1 - Math.exp(-n)),
    }));
    return { tau, fc, points, V };
  }, [R, rUnit, C, cUnit, Vs]);

  return (
    <>
      <SiteMeta
        title="RC Time Constant Calculator | Charging Time, Cutoff Frequency — Kojie Tools"
        description="Calculate RC circuit time constant τ = RC, charging/discharging time at 63.2% and 99.3% (5τ), and -3dB cutoff frequency. Supports pF to mF and Ω to MΩ."
        canonical={`https://kojie.works${BASE_URL}/rc-time-constant`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">RC Time Constant</h1>
          <p className="text-muted-foreground mt-2">Time constant τ, charging/discharging curve (1–5τ), and low-pass filter cutoff frequency from resistance and capacitance.</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">RC Circuit Inputs</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Resistance R</label>
              <div className="flex gap-2 mt-1">
                <input type="number" min="0.001" step="any" value={R} onChange={e => setR(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                <select value={rUnit} onChange={e => setRUnit(e.target.value)} className="rounded-xl border border-border bg-background px-2 py-2 text-sm">
                  {R_UNITS.map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Capacitance C</label>
              <div className="flex gap-2 mt-1">
                <input type="number" min="0.001" step="any" value={C} onChange={e => setC(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                <select value={cUnit} onChange={e => setCUnit(e.target.value)} className="rounded-xl border border-border bg-background px-2 py-2 text-sm">
                  {C_UNITS.map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div className="col-span-2">
              <label className="text-sm font-semibold text-foreground">Supply Voltage Vs (V)</label>
              <input type="number" min="0.1" step="0.1" value={Vs} onChange={e => setVs(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
            </div>
          </div>
        </div>

        {r && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-xl border border-border bg-card p-4 text-center">
                <p className="text-xs text-muted-foreground">Time Constant τ</p>
                <p className="text-xl font-bold text-primary mt-1">{fmtTime(r.tau)}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4 text-center">
                <p className="text-xs text-muted-foreground">5τ (99.3% charged)</p>
                <p className="text-xl font-bold text-primary mt-1">{fmtTime(r.tau * 5)}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4 text-center">
                <p className="text-xs text-muted-foreground">Cutoff freq fc</p>
                <p className="text-xl font-bold text-primary mt-1">{r.fc >= 1e6 ? `${(r.fc / 1e6).toFixed(2)} MHz` : r.fc >= 1e3 ? `${(r.fc / 1e3).toFixed(2)} kHz` : `${r.fc.toFixed(2)} Hz`}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Charging Curve (V_c = Vs × (1 − e^(−t/τ)))</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border">
                    <th className="px-4 py-2 text-left text-xs text-muted-foreground">Time</th>
                    <th className="px-4 py-2 text-left text-xs text-muted-foreground">% Charged</th>
                    <th className="px-4 py-2 text-left text-xs text-muted-foreground">Voltage</th>
                    <th className="px-4 py-2 text-left text-xs text-muted-foreground"></th>
                  </tr></thead>
                  <tbody>
                    {r.points.map(pt => (
                      <tr key={pt.n} className="border-b border-border/50">
                        <td className="px-4 py-2 font-mono text-foreground">{pt.n}τ = {fmtTime(pt.time)}</td>
                        <td className="px-4 py-2 text-primary font-semibold">{pt.pct.toFixed(1)}%</td>
                        <td className="px-4 py-2 font-mono">{pt.voltage.toFixed(3)} V</td>
                        <td className="px-4 py-2">
                          <div className="h-2 rounded-full bg-primary/20 w-32">
                            <div className="h-2 rounded-full bg-primary" style={{ width: `${pt.pct}%` }} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> RC Circuit Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">V_c(t) = Vs × (1 − e^(−t/τ))</span> — Charging. <span className="text-foreground font-mono">V_c(t) = V₀ × e^(−t/τ)</span> — Discharging from initial V₀.</p>
              <p><span className="text-foreground font-mono">fc = 1/(2π RC)</span> — Low-pass filter −3 dB cutoff (voltage is 70.7% of passband at fc). Above fc: −20 dB/decade attenuation.</p>
              <p>Applications: debounce filter (τ ≈ 10–50 ms), power supply decoupling, integrator, differentiator, sample-and-hold, ADC anti-aliasing. For sharper cutoff: use active filters (Butterworth, Chebyshev) or digital filtering.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
