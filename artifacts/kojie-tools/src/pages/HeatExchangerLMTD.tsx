import { useState, useMemo } from "react";
import { Thermometer, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

export default function HeatExchangerLMTD() {
  const [units, setUnits] = useCalcParams<"US" | "SI">("units", "US");
  const [flowArrangement, setFlowArrangement] = useCalcParams<"counter" | "parallel">("flow", "counter");
  const [Th1, setTh1] = useCalcParams("Th1", "250");
  const [Th2, setTh2] = useCalcParams("Th2", "150");
  const [Tc1, setTc1] = useCalcParams("Tc1", "60");
  const [Tc2, setTc2] = useCalcParams("Tc2", "120");
  const [U, setU] = useCalcParams("U", "50");
  const [Q, setQ] = useCalcParams("Q", "");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const th1 = parseFloat(Th1) || 0;
    const th2 = parseFloat(Th2) || 0;
    const tc1 = parseFloat(Tc1) || 0;
    const tc2 = parseFloat(Tc2) || 0;
    const u = parseFloat(U) || 0;
    const isUS = units === "US";
    if (!th1 || !th2 || !tc1 || !tc2) return null;
    let dT1: number, dT2: number;
    if (flowArrangement === "counter") {
      dT1 = th1 - tc2;
      dT2 = th2 - tc1;
    } else {
      dT1 = th1 - tc1;
      dT2 = th2 - tc2;
    }
    if (dT1 <= 0 || dT2 <= 0) return null;
    const LMTD = Math.abs(dT1 - dT2) < 0.01 ? dT1 : (dT1 - dT2) / Math.log(dT1 / dT2);
    const Q_val = parseFloat(Q) || 0;
    const area = Q_val && u ? Q_val / (u * LMTD) : null;
    const eff = (th1 - th2) / (th1 - tc1);
    return { dT1, dT2, LMTD, area, eff: eff * 100 };
  }, [Th1, Th2, Tc1, Tc2, U, Q, flowArrangement, units]);

  const fmt2 = (v: number) => v.toFixed(2);
  const isUS = units === "US";
  const tempUnit = isUS ? "°F" : "°C";
  const uUnit = isUS ? "BTU/(hr·ft²·°F)" : "W/(m²·°C)";
  const areaUnit = isUS ? "ft²" : "m²";

  return (
    <>
      <SiteMeta
        title="LMTD Heat Exchanger Calculator | Counter-Flow & Parallel — Kojie Tools"
        description="Calculate Log Mean Temperature Difference (LMTD), heat exchanger effectiveness, and required surface area for counter-flow and parallel-flow shell-and-tube or plate heat exchangers."
        canonical={`https://kojie.works${BASE_URL}/heat-exchanger-lmtd`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Heat Exchanger LMTD</h1>
          <p className="text-muted-foreground mt-2">Log Mean Temperature Difference and heat exchanger area for counter-flow and parallel-flow configurations from four terminal temperatures.</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (°F, BTU)" : "SI (°C, W/m²)"}</button>
          ))}
          {(["counter", "parallel"] as const).map(f => (
            <button key={f} onClick={() => setFlowArrangement(f)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${flowArrangement === f ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{f === "counter" ? "Counter-Flow" : "Parallel-Flow"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Terminal Temperatures ({tempUnit})</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Hot Fluid Inlet Th1</label>
              <input type="number" step="1" value={Th1} onChange={e => setTh1(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Hot Fluid Outlet Th2</label>
              <input type="number" step="1" value={Th2} onChange={e => setTh2(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Cold Fluid Inlet Tc1</label>
              <input type="number" step="1" value={Tc1} onChange={e => setTc1(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Cold Fluid Outlet Tc2</label>
              <input type="number" step="1" value={Tc2} onChange={e => setTc2(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Overall U ({uUnit})</label>
              <p className="text-xs text-muted-foreground mb-1">Shell-and-tube: 50–150 BTU/(hr·ft²·°F). Plate: 150–300.</p>
              <input type="number" min="1" step="5" value={U} onChange={e => setU(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Heat Duty Q ({isUS ? "BTU/hr" : "W"}) <span className="text-muted-foreground font-normal">(optional)</span></label>
              <p className="text-xs text-muted-foreground mb-1">If provided, calculates required area A = Q/(U × LMTD)</p>
              <input type="number" min="0" step="1000" value={Q} onChange={e => setQ(e.target.value)} placeholder="e.g. 500000" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">LMTD Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "ΔT₁ (hot end)", value: `${fmt2(r.dT1)} ${tempUnit}`, sub: flowArrangement === "counter" ? "Th1 − Tc2" : "Th1 − Tc1" },
                { label: "ΔT₂ (cold end)", value: `${fmt2(r.dT2)} ${tempUnit}`, sub: flowArrangement === "counter" ? "Th2 − Tc1" : "Th2 − Tc2" },
                { label: "LMTD", value: `${fmt2(r.LMTD)} ${tempUnit}`, sub: "(ΔT₁ − ΔT₂) / ln(ΔT₁/ΔT₂)" },
                { label: "Thermal Effectiveness", value: `${fmt2(r.eff)} %`, sub: "(Th1−Th2)/(Th1−Tc1)" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
              {r.area !== null && (
                <div className="col-span-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <p className="text-xs text-muted-foreground">Required Heat Transfer Area A = Q / (U × LMTD)</p>
                  <p className="text-2xl font-bold text-primary mt-1">{fmt2(r.area)} {areaUnit}</p>
                </div>
              )}
            </div>
            <SaveToProject
              tool="heat-exchanger-lmtd"
              toolLabel="Heat Exchanger LMTD Calculator"
              inputs={{ Th1, Th2, Tc1, Tc2, U, Q, flowArrangement, units }}
              outputs={{ LMTD: fmt2(r.LMTD), eff: fmt2(r.eff), area: r.area !== null ? fmt2(r.area) : "N/A" }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Heat Exchanger Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">LMTD = (ΔT₁ − ΔT₂) / ln(ΔT₁/ΔT₂)</span> — Log Mean Temperature Difference driving force.</p>
              <p><span className="text-foreground font-mono">Q = U × A × LMTD × F</span> — F = correction factor for non-pure counterflow (1-2 or 2-4 pass shells). F from TEMA charts — typically 0.85–0.95 for typical shell-and-tube.</p>
              <p>Counter-flow always has higher LMTD (more efficient) than parallel-flow for same terminal temperatures. For cross-flow or multi-pass configurations, apply F-correction factor from TEMA standards. Standards: TEMA, ASME Section VIII, API 660.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary sizing and educational reference only. Actual heat exchanger performance depends on fouling factors, flow maldistribution, phase changes, and multi-pass correction. Heat exchanger specifications for process plants must be reviewed by a licensed Process or Mechanical PE per TEMA and ASME requirements.
          </div>
        </div>
      </div>
    </>
  );
}
