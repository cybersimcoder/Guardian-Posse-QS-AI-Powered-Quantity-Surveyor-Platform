import { useState, useMemo } from "react";
import { Droplets, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParam } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

export default function HydraulicCylinderCalculator() {
  const [units, setUnits] = useCalcParam("units", "US");
  const [bore, setBore] = useCalcParam("bore", "4");
  const [rod, setRod] = useCalcParam("rod", "2");
  const [pressure, setPressure] = useCalcParam("pressure", "2000");
  const [stroke, setStroke] = useCalcParam("stroke", "12");
  const [cycleTime, setCycleTime] = useCalcParam("cycleTime", "5");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const B = parseFloat(bore) || 0;
    const R = parseFloat(rod) || 0;
    const PSI = parseFloat(pressure) || 0;
    const S = parseFloat(stroke) || 0;
    const CT = parseFloat(cycleTime) || 0;
    if (!B || !PSI || !S || !CT) return null;
    const isUS = units === "US";
    const bore_in = isUS ? B : B / 25.4;
    const rod_in = isUS ? R : R / 25.4;
    const psi = isUS ? PSI : PSI * 14.5038; // 1 bar = 14.5038 psi (not 145.038)
    const stroke_in = isUS ? S : S / 25.4;
    const A_bore = Math.PI * bore_in ** 2 / 4;
    const A_rod = Math.PI * rod_in ** 2 / 4;
    const A_annulus = A_bore - A_rod;
    const F_extend = A_bore * psi;
    const F_retract = A_annulus * psi;
    const vol_extend_gal = (A_bore * stroke_in) / 231;
    const vol_retract_gal = (A_annulus * stroke_in) / 231;
    const flow_gpm = (vol_extend_gal + vol_retract_gal) / (CT / 60);
    const power_hp = (flow_gpm * psi) / 1714;
    return {
      F_extend_lbf: F_extend, F_extend_kN: F_extend / 224.809,
      F_retract_lbf: F_retract, F_retract_kN: F_retract / 224.809,
      flow_gpm, flow_lpm: flow_gpm * 3.785,
      power_hp, power_kW: power_hp * 0.7457,
      A_bore, A_annulus,
    };
  }, [bore, rod, pressure, stroke, cycleTime, units]);

  const fmt0 = (v: number) => v.toFixed(0);
  const fmt2 = (v: number) => v.toFixed(2);
  const isUS = units === "US";

  return (
    <>
      <SiteMeta
        title="Hydraulic Cylinder Force & Flow Calculator | GPM, Force, HP — Kojie Tools"
        description="Calculate hydraulic cylinder extension and retraction force, flow rate (GPM or L/min), and system power (HP or kW) from bore, rod diameter, pressure, stroke, and cycle time."
        canonical={`https://kojie.works${BASE_URL}/hydraulic-cylinder-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Hydraulic Cylinder Calculator</h1>
          <p className="text-muted-foreground mt-2">Extension and retraction force, flow rate, and power for hydraulic cylinders. Includes rod side vs. cap side area difference.</p>
        </div>

        <div className="flex gap-2">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (in, PSI, GPM, HP)" : "SI (mm, bar, L/min, kW)"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Cylinder Parameters</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Bore Diameter ({isUS ? "in" : "mm"})</label>
              <p className="text-xs text-muted-foreground mb-1">Inside bore diameter (cap end area)</p>
              <input type="number" min="0.5" step="0.25" value={bore} onChange={e => setBore(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Rod Diameter ({isUS ? "in" : "mm"})</label>
              <p className="text-xs text-muted-foreground mb-1">Piston rod diameter (rod end area reduction)</p>
              <input type="number" min="0" step="0.25" value={rod} onChange={e => setRod(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">System Pressure ({isUS ? "PSI" : "bar"})</label>
              <p className="text-xs text-muted-foreground mb-1">Hydraulic system working pressure</p>
              <input type="number" min="100" step="50" value={pressure} onChange={e => setPressure(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Stroke Length ({isUS ? "in" : "mm"})</label>
              <p className="text-xs text-muted-foreground mb-1">Total cylinder stroke distance</p>
              <input type="number" min="1" step="1" value={stroke} onChange={e => setStroke(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Full Cycle Time (sec)</label>
              <p className="text-xs text-muted-foreground mb-1">Total extend + retract time per cycle</p>
              <input type="number" min="0.5" step="0.5" value={cycleTime} onChange={e => setCycleTime(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Cylinder Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Extension Force", value: isUS ? `${fmt0(r.F_extend_lbf)} lbf` : `${fmt2(r.F_extend_kN)} kN`, sub: "Cap end — full bore area" },
                { label: "Retraction Force", value: isUS ? `${fmt0(r.F_retract_lbf)} lbf` : `${fmt2(r.F_retract_kN)} kN`, sub: "Rod end — annulus area" },
                { label: "Flow Required", value: isUS ? `${fmt2(r.flow_gpm)} GPM` : `${fmt2(r.flow_lpm)} L/min`, sub: "Both strokes per cycle" },
                { label: "System Power", value: isUS ? `${fmt2(r.power_hp)} HP` : `${fmt2(r.power_kW)} kW`, sub: "Hydraulic power demand" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
            <SaveToProject
              tool="hydraulic-cylinder-calculator"
              toolLabel="Hydraulic Cylinder Calculator"
              inputs={{ bore, rod, pressure, stroke, cycleTime, units }}
              outputs={{ F_extend: fmt0(r.F_extend_lbf), F_retract: fmt0(r.F_retract_lbf), flow_gpm: fmt2(r.flow_gpm), power_hp: fmt2(r.power_hp) }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Hydraulics Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">F = P × A</span> — Force = pressure × area. Cap side: A = πD²/4. Rod side: A = π(D²−d²)/4.</p>
              <p><span className="text-foreground font-mono">Q (GPM) = (A × stroke) / 231 × (60 / time)</span> — Flow rate per stroke in US gallons.</p>
              <p><span className="text-foreground font-mono">HP = Q × P / 1714</span> — Hydraulic horsepower. Add 10–20% for pump efficiency losses. Typical system efficiency: 75–90%. Standards: ISO 4413, SAE J517 (hose), ASME B31.3 (piping).</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary sizing and planning only. Hydraulic system design must account for pump efficiency, line losses, heat generation, seal ratings, and safety relief valves. Production hydraulic systems must be designed and reviewed by a licensed Mechanical or Hydraulic PE.
          </div>
        </div>
      </div>
    </>
  );
}
