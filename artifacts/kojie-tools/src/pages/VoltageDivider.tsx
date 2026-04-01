import { useState, useMemo } from "react";
import { Cpu, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type SolveFor = "Vout" | "R2" | "Vin";

export default function VoltageDivider() {
  const [solveFor, setSolveFor] = useCalcParams<SolveFor>("solveFor", "Vout");
  const [Vin, setVin] = useCalcParams("Vin", "12");
  const [R1, setR1] = useCalcParams("R1", "10");
  const [R2, setR2] = useCalcParams("R2", "4.7");
  const [Vout, setVout] = useCalcParams("Vout", "3.3");
  const [Rload, setRload] = useCalcParams("Rload", "");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const r1 = parseFloat(R1) * 1e3 || 10e3;
    const r2 = parseFloat(R2) * 1e3 || 4.7e3;
    const vin = parseFloat(Vin) || 12;
    const vout_target = parseFloat(Vout) || 3.3;
    const rl = parseFloat(Rload) * 1e3 || Infinity;
    let vout = 0, r2_calc = 0, vin_calc = 0;
    if (solveFor === "Vout") {
      const r2_eff = isFinite(rl) ? (r2 * rl) / (r2 + rl) : r2;
      vout = vin * r2_eff / (r1 + r2_eff);
      const current_mA = vin / (r1 + r2_eff) * 1000;
      const power_mW = vin * current_mA;
      return { vout, current_mA, power_mW, r2_eff: r2_eff / 1e3, r1_kOhm: r1 / 1e3, r2_kOhm: r2 / 1e3 };
    } else if (solveFor === "R2") {
      r2_calc = (vout_target * r1) / (vin - vout_target);
      const r2_eff = isFinite(rl) ? (r2_calc * rl) / (r2_calc + rl) : r2_calc;
      const vout_loaded = vin * r2_eff / (r1 + r2_eff);
      return { r2_kOhm: r2_calc / 1e3, vout_loaded, r1_kOhm: r1 / 1e3 };
    } else {
      vin_calc = vout_target * (r1 + r2) / r2;
      return { vin_calc };
    }
  }, [Vin, R1, R2, Vout, Rload, solveFor]);

  const fmt2 = (v: number) => v.toFixed(2);
  const fmt3 = (v: number) => v.toFixed(3);

  return (
    <>
      <SiteMeta
        title="Voltage Divider Calculator | Vout, R2, or Vin — Solve Any Variable — Kojie Tools"
        description="Calculate voltage divider output voltage, solve for R2, or find required Vin. Includes load resistor effect, current draw, and power dissipation. US/SI units."
        canonical={`https://kojie.works${BASE_URL}/voltage-divider`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Voltage Divider Calculator</h1>
          <p className="text-muted-foreground mt-2">Solve for output voltage, R2, or input voltage in a resistive voltage divider. Includes load effect and power dissipation.</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {([
            { key: "Vout", label: "Solve for Vout" },
            { key: "R2", label: "Solve for R2" },
            { key: "Vin", label: "Solve for Vin" },
          ] as { key: SolveFor; label: string }[]).map(({ key, label }) => (
            <button key={key} onClick={() => setSolveFor(key)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${solveFor === key ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{label}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Divider Inputs</p>
          <div className="grid grid-cols-2 gap-4">
            {solveFor !== "Vin" && (
              <div>
                <label className="text-sm font-semibold text-foreground">Input Voltage Vin (V)</label>
                <input type="number" step="0.1" value={Vin} onChange={e => setVin(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
              </div>
            )}
            <div>
              <label className="text-sm font-semibold text-foreground">R1 (kΩ) — Top resistor</label>
              <p className="text-xs text-muted-foreground mb-1">Between Vin and Vout</p>
              <input type="number" min="0.001" step="1" value={R1} onChange={e => setR1(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            {solveFor !== "R2" && (
              <div>
                <label className="text-sm font-semibold text-foreground">R2 (kΩ) — Bottom resistor</label>
                <p className="text-xs text-muted-foreground mb-1">Between Vout and GND</p>
                <input type="number" min="0.001" step="1" value={R2} onChange={e => setR2(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
              </div>
            )}
            {(solveFor === "R2" || solveFor === "Vin") && (
              <div>
                <label className="text-sm font-semibold text-foreground">Target Vout (V)</label>
                <input type="number" step="0.1" value={Vout} onChange={e => setVout(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
              </div>
            )}
            <div>
              <label className="text-sm font-semibold text-foreground">Load Resistance (kΩ) <span className="text-muted-foreground font-normal">— optional</span></label>
              <p className="text-xs text-muted-foreground mb-1">Connected across Vout. Leave blank for unloaded.</p>
              <input type="number" min="0.1" step="1" value={Rload} onChange={e => setRload(e.target.value)} placeholder="∞ (no load)" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Divider Results</p>
            <div className="grid grid-cols-2 gap-4">
              {solveFor === "Vout" && "vout" in r && (
                <>
                  <div className="col-span-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-center">
                    <p className="text-xs text-muted-foreground">Output Voltage Vout</p>
                    <p className="text-3xl font-bold text-primary mt-1">{fmt3(r.vout as number)} V</p>
                  </div>
                  {"current_mA" in r && <div className="rounded-xl border border-border bg-background p-4"><p className="text-xs text-muted-foreground">Divider Current</p><p className="text-lg font-bold text-foreground mt-1">{fmt3(r.current_mA as number)} mA</p></div>}
                  {"power_mW" in r && <div className="rounded-xl border border-border bg-background p-4"><p className="text-xs text-muted-foreground">Total Power</p><p className="text-lg font-bold text-foreground mt-1">{fmt3(r.power_mW as number)} mW</p></div>}
                </>
              )}
              {solveFor === "R2" && "r2_kOhm" in r && (
                <>
                  <div className="col-span-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-center">
                    <p className="text-xs text-muted-foreground">Required R2 (unloaded)</p>
                    <p className="text-3xl font-bold text-primary mt-1">{fmt3(r.r2_kOhm as number)} kΩ</p>
                  </div>
                  {"vout_loaded" in r && <div className="col-span-2 rounded-xl border border-border bg-background p-4"><p className="text-xs text-muted-foreground">Actual Vout with load</p><p className="text-lg font-bold text-foreground mt-1">{fmt3(r.vout_loaded as number)} V</p></div>}
                </>
              )}
              {solveFor === "Vin" && "vin_calc" in r && (
                <div className="col-span-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-center">
                  <p className="text-xs text-muted-foreground">Required Input Voltage</p>
                  <p className="text-3xl font-bold text-primary mt-1">{fmt2(r.vin_calc as number)} V</p>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Voltage Divider Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">Vout = Vin × R2 / (R1 + R2)</span> — Unloaded. When load Rl is connected: R2_eff = R2||Rl = (R2×Rl)/(R2+Rl).</p>
              <p>Rule of thumb: load impedance should be ≥10× the divider Thevenin resistance (R1||R2) to keep loading error &lt;10%. For ADC voltage references, use a buffer op-amp (voltage follower) between divider and input.</p>
              <p>E24 resistor series allows you to hit nearly any ratio. For a precise 3.3V from 5V: R1/R2 = (5−3.3)/3.3 ≈ 0.515 → R1=10kΩ, R2=20kΩ (closest E24 pair gives 3.33V).</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
