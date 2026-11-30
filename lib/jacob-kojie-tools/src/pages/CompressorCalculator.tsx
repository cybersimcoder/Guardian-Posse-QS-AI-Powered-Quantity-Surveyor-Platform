import { useState, useMemo } from "react";
import { Wind, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }
function fmt0(v: number) { return Math.round(v).toLocaleString(); }

// GAS PRESETS (molecular weight, γ, Z approx)
const GAS_PRESETS: Record<string, { label: string; mw: number; gamma: number; Z: number }> = {
  nat_gas:  { label: "Natural Gas (SG 0.65)",  mw: 18.8, gamma: 1.27, Z: 0.97 },
  methane:  { label: "Methane (CH₄)",          mw: 16.04, gamma: 1.31, Z: 0.99 },
  co2:      { label: "Carbon Dioxide (CO₂)",   mw: 44.01, gamma: 1.30, Z: 0.94 },
  nitrogen: { label: "Nitrogen (N₂)",           mw: 28.01, gamma: 1.40, Z: 0.99 },
  air:      { label: "Air",                     mw: 28.96, gamma: 1.40, Z: 1.00 },
  propane:  { label: "Propane (C₃H₈)",         mw: 44.10, gamma: 1.13, Z: 0.95 },
  h2:       { label: "Hydrogen (H₂)",           mw: 2.016, gamma: 1.41, Z: 1.00 },
};

export default function CompressorCalculator() {
  const params = useCalcParams();
  const [gasKey, setGasKey]     = useState(params.gas ?? "nat_gas");
  const [flowIn, setFlowIn]     = useState(params.flow ?? "");        // MMSCFD
  const [P1, setP1]             = useState(params.p1 ?? "");          // psia suction
  const [P2, setP2]             = useState(params.p2 ?? "");          // psia discharge
  const [T1, setT1]             = useState(params.t1 ?? "80");         // °F suction
  const [effComp, setEffComp]   = useState(params.eff ?? "80");        // % adiabatic eff
  const [mechEff, setMechEff]   = useState(params.mech_eff ?? "95");  // % mech eff
  const [customGamma, setCustomGamma] = useState(params.gamma ?? "");
  const [customZ, setCustomZ]   = useState(params.z ?? "");
  const [showRef, setShowRef]   = useState(false);

  const gas = GAS_PRESETS[gasKey];
  const gamma = parseFloat(customGamma) || gas.gamma;
  const Z     = parseFloat(customZ)     || gas.Z;

  const r = useMemo(() => {
    const Q_mmscfd = parseFloat(flowIn) || 0;   // MMSCFD
    const p1 = parseFloat(P1) || 0;              // psia
    const p2 = parseFloat(P2) || 0;              // psia
    const t1 = (parseFloat(T1) || 80) + 459.67; // °R
    const eff = (parseFloat(effComp) || 80) / 100;
    const me  = (parseFloat(mechEff) || 95) / 100;

    if (Q_mmscfd <= 0 || p1 <= 0 || p2 <= 0 || p2 <= p1) return null;

    const ratio = p2 / p1;
    // Stages — standard practice: compression ratio per stage ≤ 3.5–4
    const stages = ratio > 4 ? (ratio > 16 ? 3 : 2) : 1;
    const ratioPerStage = Math.pow(ratio, 1 / stages);

    // Adiabatic head (ft·lbf/lbm) per stage
    // H_ad = (Z × R × T1 / mw) × (γ/γ-1) × ((P2/P1)^((γ-1)/γ) - 1)
    // R = 1545 ft·lbf/(lb-mol·°R)
    const R = 1545;
    const mw = gas.mw;
    const k = gamma;
    const exp = (k - 1) / k;

    const H_ad_per_stage = (Z * R * t1 / mw) * (k / (k - 1)) * (Math.pow(ratioPerStage, exp) - 1); // ft·lbf/lbm
    const H_ad_total = H_ad_per_stage * stages;

    // Mass flow (lb/min) — Q in MMSCFD, standard conditions (14.73 psia, 60°F = 520°R)
    // Scf × (P_std/R_std) × (mw/R) → lb/min
    const Q_scfm = Q_mmscfd * 1e6 / (24 * 60); // std ft³/min
    const rho_std = 14.73 * mw / (1545 * 520 / 144); // lb/ft³ at std cond (approx)
    const mdot    = Q_scfm * rho_std; // lb/min

    // Power
    const bhp_adiabatic = (mdot * H_ad_total) / (33000 * eff);    // HP
    const bhp_shaft     = bhp_adiabatic / me;
    const kW_shaft      = bhp_shaft * 0.7457;

    // Discharge temp (adiabatic per stage)
    const T2_per_stage = t1 * Math.pow(ratioPerStage, exp);   // °R
    const T2_F = T2_per_stage - 459.67;

    // Intercooler required between stages
    const needCooler = stages > 1;

    // ACFM at suction conditions (actual ft³/min — needed for impeller sizing)
    // ACFM = SCFM × (P_std/P1) × (T1/T_std) × Z
    const acfm = Q_scfm * (14.73 / p1) * (t1 / 520) * Z;

    return { ratio, stages, ratioPerStage, H_ad_total, bhp_adiabatic, bhp_shaft, kW_shaft, T2_F, needCooler, mdot, acfm };
  }, [flowIn, P1, P2, T1, effComp, mechEff, gamma, Z, gas]);

  return (
    <>
      <SiteMeta
        title="Compressor Power Calculator — Adiabatic / Centrifugal Gas | Kojie.works"
        description="Calculate gas compressor BHP, shaft power, stage count, and discharge temperature using adiabatic compression equations. Supports natural gas, CO₂, air, nitrogen, propane. Licensed O&G tool."
        canonical={`${BASE_URL}/compressor-calculator`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Wind className="w-3.5 h-3.5 text-primary" />
              Oil & Gas / Process
            </div>
            <h1 className="text-3xl font-bold">Compressor Power Calculator</h1>
            <p className="text-muted-foreground">Adiabatic compression power for centrifugal and reciprocating gas compressors. Calculates BHP, shaft kW, stage count, and discharge temperature.</p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Gas & Conditions</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium">Gas Type</label>
                <select value={gasKey} onChange={e => setGasKey(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                  {Object.entries(GAS_PRESETS).map(([k, g]) => (
                    <option key={k} value={k}>{g.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Flow Rate (MMSCFD)</label>
                <p className="text-xs text-muted-foreground">Million standard cubic feet per day</p>
                <input value={flowIn} onChange={e => setFlowIn(e.target.value)} placeholder="e.g. 50"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Suction Pressure (psia)</label>
                <input value={P1} onChange={e => setP1(e.target.value)} placeholder="e.g. 100"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Discharge Pressure (psia)</label>
                <input value={P2} onChange={e => setP2(e.target.value)} placeholder="e.g. 1000"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Suction Temperature (°F)</label>
                <input value={T1} onChange={e => setT1(e.target.value)} placeholder="80"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Adiabatic Efficiency (%)</label>
                <p className="text-xs text-muted-foreground">Centrifugal: 75–85%; Reciprocating: 80–90%</p>
                <input value={effComp} onChange={e => setEffComp(e.target.value)} placeholder="80"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Mechanical Efficiency (%)</label>
                <p className="text-xs text-muted-foreground">Bearing/seal losses: direct-coupled 97–99%; gear-driven 97%; belt-driven 90–95%</p>
                <input value={mechEff} onChange={e => setMechEff(e.target.value)} placeholder="95"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Override k (γ) [optional]</label>
                <p className="text-xs text-muted-foreground">Gas preset: {gas.gamma.toFixed(2)}</p>
                <input value={customGamma} onChange={e => setCustomGamma(e.target.value)} placeholder={`${gas.gamma}`}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Override Z [optional]</label>
                <p className="text-xs text-muted-foreground">Compressibility factor. Preset: {gas.Z.toFixed(2)}</p>
                <input value={customZ} onChange={e => setCustomZ(e.target.value)} placeholder={`${gas.Z}`}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
            </div>
          </div>

          {r && (
            <div className="space-y-4">
              {r.stages > 1 && (
                <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-400 flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0" />
                  Compression ratio {fmt1(r.ratio)}:1 requires {r.stages} stages ({fmt2(r.ratioPerStage)}:1 per stage). Intercoolers recommended between stages to return gas to suction temperature.
                </div>
              )}
              {r.ratio > 16 && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Wind className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span><strong>Compression ratio {fmt1(r.ratio)}:1 exceeds 16:1.</strong> The 3-stage automatic staging shown here is a simplification. A ratio this high typically requires a detailed staging study — optimal inter-stage pressures, intercooler sizing, and pulsation analysis (reciprocating) are all required before equipment selection. Consult a compressor OEM.</span>
                </div>
              )}
              {r.T2_F > 300 && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300 flex gap-2">
                  <Wind className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span><strong>Discharge temperature {fmt1(r.T2_F)}°F exceeds 300°F.</strong> API 617/618 limits discharge temperature to protect valve integrity, lubrication, and seals. Most hydrocarbon compressors require intercooling when discharge exceeds 300°F per stage. Verify with the OEM and adjust staging or inter-stage cooling accordingly.</span>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: "Shaft Power", value: `${fmt0(r.bhp_shaft)} HP`, sub: `${fmt1(r.kW_shaft)} kW (incl. mech. losses)`, big: true },
                  { label: "Adiabatic BHP", value: `${fmt0(r.bhp_adiabatic)} HP`, sub: "Compression duty before mech. losses", big: false },
                  { label: "Compression Ratio", value: `${fmt2(r.ratio)}:1`, sub: `${r.stages} stage${r.stages > 1 ? "s" : ""} @ ${fmt2(r.ratioPerStage)}:1 each`, big: false },
                  { label: "Discharge Temp", value: `${fmt1(r.T2_F)}°F`, sub: "Per stage (adiabatic, before intercooling)", big: false },
                  { label: "Adiabatic Head", value: `${fmt0(r.H_ad_total)} ft·lbf/lbm`, sub: "Total all stages", big: false },
                  { label: "ACFM (at suction)", value: `${fmt0(r.acfm)} ACFM`, sub: "Actual ft³/min — use for impeller sizing", big: false },
                  { label: "Mass Flow", value: `${fmt1(r.mdot)} lb/min`, sub: "At standard conditions (SCFM basis)", big: false },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border bg-card p-4 ${m.big ? "border-primary/30 bg-primary/5" : "border-border"}`}>
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${m.big ? "text-2xl text-primary" : "text-lg text-foreground"}`}>{m.value}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="compressor-calculator"
                toolLabel="Compressor Power Calculator"
                inputs={{ flowIn, P1, P2, T1, effComp, mechEff, gas: gas.label }}
                outputs={{ bhp_shaft: r.bhp_shaft, kW_shaft: r.kW_shaft, stages: r.stages, T2_F: r.T2_F }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Compressor Engineering Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-2">
                <p><span className="text-foreground font-mono">W_ad = (Z·R·T₁/MW) × (k/k-1) × ((P₂/P₁)^((k-1)/k) - 1)</span></p>
                <p>Adiabatic efficiency η_ad = W_ideal / W_actual. Multi-staging reduces discharge temperature and improves efficiency when compression ratio &gt;4. Intercooler target: cool to suction temperature between stages.</p>
                <p>Standards: ASME PTC 10 (Compressor Performance), API 617 (Centrifugal Compressors), API 618 (Reciprocating Compressors). Always apply 10% service factor on final driver selection.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
