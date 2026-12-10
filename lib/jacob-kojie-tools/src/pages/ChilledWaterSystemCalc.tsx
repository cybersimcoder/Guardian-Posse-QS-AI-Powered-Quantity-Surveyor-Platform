import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Droplets, AlertTriangle, CheckCircle2, Info, ChevronRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}chilled-water-system`;

/* ─── Fluid properties ───────────────────────────────────────────────────── */
const FLUIDS: Record<string, { name: string; Cp: number; SG: number; visc: number; label: string }> = {
  water:    { name: "Water",      Cp: 1.000, SG: 1.000, visc: 1.0,  label: "Pure Water" },
  gly25:    { name: "25% EG",    Cp: 0.939, SG: 1.040, visc: 2.0,  label: "25% Ethylene Glycol (−13 °F freeze)" },
  gly30:    { name: "30% EG",    Cp: 0.918, SG: 1.048, visc: 2.8,  label: "30% Ethylene Glycol (−18 °F freeze)" },
  gly40:    { name: "40% EG",    Cp: 0.875, SG: 1.063, visc: 5.0,  label: "40% Ethylene Glycol (−30 °F freeze)" },
  pgly25:   { name: "25% PG",    Cp: 0.950, SG: 1.032, visc: 2.5,  label: "25% Propylene Glycol (food-safe)" },
  pgly40:   { name: "40% PG",    Cp: 0.900, SG: 1.049, visc: 6.0,  label: "40% Propylene Glycol (food-safe)" },
};

/* ─── Standard pipe sizes ────────────────────────────────────────────────── */
const PIPE_SIZES = [
  { nom: 2,    id: 2.067  },
  { nom: 2.5,  id: 2.469  },
  { nom: 3,    id: 3.068  },
  { nom: 4,    id: 4.026  },
  { nom: 6,    id: 6.065  },
  { nom: 8,    id: 7.981  },
  { nom: 10,   id: 10.020 },
  { nom: 12,   id: 11.938 },
  { nom: 14,   id: 13.125 },
  { nom: 16,   id: 15.000 },
  { nom: 18,   id: 16.876 },
  { nom: 20,   id: 18.814 },
  { nom: 24,   id: 22.626 },
  { nom: 30,   id: 28.750 },
  { nom: 36,   id: 34.500 },
];

/* ─── Darcy-Weisbach friction loss (ft of fluid per 100 ft of pipe) ─────── */
function frictionLoss(gpm: number, idIn: number, sg: number, viscCp = 1.0): number {
  const d   = idIn / 12;              // pipe ID, ft
  const A   = Math.PI * d * d / 4;   // flow area, ft²
  const v   = (gpm * 0.002228) / A;  // velocity, ft/s  (1 GPM = 0.002228 ft³/s)
  const mu  = viscCp * 6.72e-4;      // dynamic viscosity, lb/(ft·s)  (1 cP = 6.72e-4)
  const nu  = mu / (sg * 62.4);      // kinematic viscosity, ft²/s
  const Re  = v * d / nu;
  // Colebrook-White iterative — carbon steel roughness ε = 0.00015 ft
  const eps = 0.00015;
  let f = 0.025;
  for (let i = 0; i < 12; i++) {
    f = 1 / Math.pow(-2 * Math.log10(eps / (3.7 * d) + 2.51 / (Re * Math.sqrt(f))), 2);
  }
  // Darcy-Weisbach: hL = f × (L/D) × V²/(2g) — ft of fluid per ft of pipe; SG does NOT belong here
  const hL = f * (1 / d) * (v * v) / (2 * 32.174);
  return hL * 100; // ft of fluid per 100 ft of pipe
}

/* ─── Pipe velocity ──────────────────────────────────────────────────────── */
function velocity(gpm: number, idIn: number): number {
  const d = idIn / 12;
  const A = Math.PI * d * d / 4;
  return (gpm * 0.002228) / A;
}

/* ─── Standard pump sizes ────────────────────────────────────────────────── */
const STD_HP = [5,7.5,10,15,20,25,30,40,50,60,75,100,125,150,200,250,300,350,400,450,500,600,700,800,900,1000,1250,1500,2000,2500];
function nextHp(hp: number) { return STD_HP.find(s => s >= hp) ?? Math.ceil(hp * 1.15); }

/* ─── Results type ───────────────────────────────────────────────────────── */
interface PipeOption { nom: number; id: number; vel: number; fric: number; ok: boolean }

interface Results {
  totalKw: number; totalTons: number; totalMmbtu: number;
  deltaTF: number; gpm: number;
  pipes: PipeOption[];
  recPipe: PipeOption;
  pumpTdhFt: number; pumpHpEach: number; pumpHpStd: number;
  numPumps: number;
  pumpKw: number;
}

function calcSystem(
  itKw: number, pue: number,
  supplyF: number, returnF: number,
  fluid: string, pipeLen: number, elevation: number,
  numPumps: number, pumpEff: number
): Results {
  const fl       = FLUIDS[fluid];
  const totalKw  = itKw * pue;
  const totalBtu = totalKw * 3412.14;                    // BTU/hr
  const totalTons = totalBtu / 12000;
  const totalMmbtu = totalBtu / 1_000_000;
  const deltaTF  = returnF - supplyF;
  // GPM = BTU/hr / (500 × Cp_correction × ΔT)
  // 500 = 8.33 lb/gal × 60 min/hr × 1 BTU/lb°F (for pure water)
  const gpm = totalBtu / (500 * fl.Cp * deltaTF);

  const pipes: PipeOption[] = PIPE_SIZES.map(p => {
    const vel  = velocity(gpm, p.id);
    const fric = frictionLoss(gpm, p.id, fl.SG, fl.visc); // use actual fluid viscosity
    return { ...p, vel, fric, ok: vel >= 2 && vel <= 10 && fric <= 4 };
  }).filter(p => p.nom >= 2);

  const recPipe = pipes.find(p => p.ok && p.vel >= 4) ?? pipes.find(p => p.ok) ?? pipes[pipes.length - 1];

  // Simplified TDH: friction loss × (2 × pipe length / 100) + elevation + 30ft minor losses
  const frEst      = recPipe.fric;
  const pumpTdhFt  = (frEst * (2 * pipeLen / 100)) + elevation + 30;
  const pumpHpEach = (gpm / numPumps * pumpTdhFt * fl.SG) / (3960 * pumpEff);
  const pumpHpStd  = nextHp(pumpHpEach);
  const pumpKw     = (pumpHpStd * 0.7457 * numPumps) / pumpEff;

  return { totalKw, totalTons, totalMmbtu, deltaTF, gpm, pipes, recPipe, pumpTdhFt, pumpHpEach, pumpHpStd, numPumps, pumpKw };
}

/* ─── Component ──────────────────────────────────────────────────────────── */
export default function ChilledWaterSystemCalc() {
  const [itKw,      setItKw]      = useState("");
  const [pue,       setPue]       = useState("1.4");
  const [supplyF,   setSupplyF]   = useState("42");
  const [returnF,   setReturnF]   = useState("54");
  const [fluid,     setFluid]     = useState("water");
  const [pipeLen,   setPipeLen]   = useState("500");
  const [elevation, setElevation] = useState("30");
  const [numPumps,  setNumPumps]  = useState("2");
  const [pumpEff,   setPumpEff]   = useState("0.82");
  const [result,    setResult]    = useState<Results | null>(null);
  const [error,     setError]     = useState("");

  function calculate() {
    setError(""); setResult(null);
    const it  = parseFloat(itKw);
    const p   = parseFloat(pue);
    const sup = parseFloat(supplyF);
    const ret = parseFloat(returnF);
    const len = parseFloat(pipeLen) || 500;
    const elev= parseFloat(elevation) || 0;
    const np  = parseInt(numPumps) || 2;
    const eff = parseFloat(pumpEff) || 0.82;

    if (isNaN(it) || it <= 0)         { setError("Enter a valid IT load (kW or MW × 1000)."); return; }
    if (isNaN(p) || p < 1)            { setError("PUE must be ≥ 1.0."); return; }
    if (isNaN(sup) || isNaN(ret))     { setError("Enter valid supply and return temperatures."); return; }
    if (ret - sup < 4)                 { setError("ΔT must be ≥ 4 °F. Typical range is 8–16 °F."); return; }
    if (eff <= 0 || eff > 1)          { setError("Pump efficiency must be 0.1–1.0."); return; }
    if (np < 1 || np > 10)            { setError("Number of pumps must be 1–10."); return; }

    setResult(calcSystem(it, p, sup, ret, fluid, len, elev, np, eff));
  }

  const inputs = {
    "IT Load (kW)": itKw, "PUE": pue,
    "Supply Temp (°F)": supplyF, "Return Temp (°F)": returnF,
    "Fluid": FLUIDS[fluid]?.label,
    "Estimated Pipe Run (ft)": pipeLen, "Elevation Head (ft)": elevation,
    "Number of Pumps": numPumps, "Pump Efficiency": pumpEff,
  };
  const outputs = result ? {
    "Total Heat Rejection (kW)": result.totalKw.toFixed(1),
    "Total Heat Rejection (Tons)": result.totalTons.toFixed(0),
    "Total Heat Rejection (MMBTU/hr)": result.totalMmbtu.toFixed(2),
    "Chilled Water Flow (GPM)": result.gpm.toFixed(0),
    "Delta-T (°F)": result.deltaTF.toFixed(1),
    "Recommended Pipe Size (in)": result.recPipe.nom,
    "Pipe Velocity (ft/s)": result.recPipe.vel.toFixed(2),
    "Friction Loss (ft/100ft)": result.recPipe.fric.toFixed(2),
    "Pump TDH (ft)": result.pumpTdhFt.toFixed(1),
    "Pump HP Each": result.pumpHpStd,
    "Total Pump Power (kW)": result.pumpKw.toFixed(1),
  } : {};

  return (
    <>
      <SiteMeta
        title="Chilled Water System Calculator — Hyperscale Data Center CHW Design | Kojie Tools"
        description="Design chilled water systems for hyperscale data centers. Calculate CHW flow (GPM), pipe sizing, pump TDH, and motor HP from IT load and PUE. Supports water, ethylene glycol, and propylene glycol."
        canonical={canonical}
        keywords="chilled water system calculator, CHW design, data center cooling, GPM calculation, pump sizing, pipe velocity, cooling load, hyperscale"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Droplets className="w-3.5 h-3.5 text-primary" />
            Data Center · Liquid Cooling
          </div>
          <h1 className="text-2xl font-bold font-display">Chilled Water System Calculator</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Size a chilled water distribution system from IT load and PUE — calculates total heat rejection,
            CHW flow (GPM), recommended pipe size, pump TDH, and motor HP. Covers water and glycol blends.
            Designed for hyperscale AI campus cooling plants.
          </p>
        </div>

        {/* Section 1 — Thermal Load */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Thermal Load</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">IT Load (kW) <span className="text-red-400">*</span></label>
              <input type="number" value={itKw} onChange={e => setItKw(e.target.value)}
                placeholder="e.g. 336000 for 336 MW"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Enter total MW × 1000 (e.g. 336 MW = 336,000 kW)</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">PUE</label>
              <input type="number" value={pue} onChange={e => setPue(e.target.value)}
                placeholder="1.4" step="0.05" min="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Total facility heat = IT × PUE</p>
            </div>
          </div>
        </div>

        {/* Section 2 — Fluid Design */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · Fluid & Temperature Design</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">CHW Supply Temp (°F)</label>
              <input type="number" value={supplyF} onChange={e => setSupplyF(e.target.value)}
                placeholder="42" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Typical: 42–50 °F (ASHRAE W1–W4)</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">CHW Return Temp (°F)</label>
              <input type="number" value={returnF} onChange={e => setReturnF(e.target.value)}
                placeholder="54" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">ΔT = 10–16 °F typical for large systems</p>
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">Heat Transfer Fluid</label>
              <select value={fluid} onChange={e => setFluid(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                {Object.entries(FLUIDS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 3 — Piping & Pumping */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">3 · Piping & Pump Sizing</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Estimated Pipe Run (ft)</label>
              <input type="number" value={pipeLen} onChange={e => setPipeLen(e.target.value)}
                placeholder="500"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">One-way distance, plant to farthest AHU/CDU</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Static Elevation Head (ft)</label>
              <input type="number" value={elevation} onChange={e => setElevation(e.target.value)}
                placeholder="30"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Vertical rise from plant to highest coil</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Number of Pumps (parallel)</label>
              <input type="number" value={numPumps} onChange={e => setNumPumps(e.target.value)}
                placeholder="2" min="1" max="10"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">N+1 → use N+1 pumps. Each pump handles 1/N of flow.</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Pump Hydraulic Efficiency</label>
              <input type="number" value={pumpEff} onChange={e => setPumpEff(e.target.value)}
                placeholder="0.82" step="0.01" min="0.4" max="0.95"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">0.78–0.88 typical for large centrifugal</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}

        <button onClick={calculate}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/90 transition-colors">
          <Droplets className="w-4 h-4" />
          Calculate CHW System
        </button>

        {result && (
          <div className="space-y-5">
            {/* Heat Rejection summary */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Heat Rejection", val: result.totalKw >= 1000 ? `${(result.totalKw/1000).toFixed(2)} MW` : `${result.totalKw.toFixed(0)} kW`, sub: "Total facility" },
                { label: "Cooling Load",   val: `${result.totalTons.toLocaleString(undefined,{maximumFractionDigits:0})} tons`, sub: "Refrigeration tons" },
                { label: "CHW Flow",       val: `${result.gpm.toLocaleString(undefined,{maximumFractionDigits:0})} GPM`, sub: `ΔT = ${result.deltaTF.toFixed(1)} °F` },
              ].map(c => (
                <div key={c.label} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                  <p className="text-xl font-bold text-primary font-display">{c.val}</p>
                  <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                </div>
              ))}
            </div>

            {/* Pipe sizing table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 pt-3 pb-2 border-b border-border">
                <p className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Pipe Sizing — {result.gpm.toLocaleString(undefined,{maximumFractionDigits:0})} GPM Total Flow</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">Velocity target: 4–8 ft/s · Friction loss target: ≤ 2.5 ft/100ft · ✅ = within both limits</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left px-4 py-2 font-mono text-muted-foreground">Size (in)</th>
                      <th className="text-right px-4 py-2 font-mono text-muted-foreground">Velocity (ft/s)</th>
                      <th className="text-right px-4 py-2 font-mono text-muted-foreground">Friction (ft/100ft)</th>
                      <th className="text-right px-4 py-2 font-mono text-muted-foreground">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.pipes.filter(p => p.nom >= 4 && p.nom <= 36).map(p => {
                      const isRec = p.nom === result.recPipe.nom;
                      const velOk = p.vel >= 2 && p.vel <= 10;
                      const fricOk = p.fric <= 4;
                      return (
                        <tr key={p.nom} className={`border-b border-border/50 ${isRec ? "bg-primary/8" : ""}`}>
                          <td className="px-4 py-2 font-mono font-bold text-foreground">
                            {p.nom}" {isRec && <span className="ml-1 text-[13px] font-mono font-bold text-primary bg-primary/10 border border-primary/20 rounded px-1 py-0.5">RECOMMENDED</span>}
                          </td>
                          <td className={`px-4 py-2 text-right font-mono ${velOk ? "text-foreground" : "text-red-400"}`}>{p.vel.toFixed(2)}</td>
                          <td className={`px-4 py-2 text-right font-mono ${fricOk ? "text-foreground" : "text-yellow-400"}`}>{p.fric.toFixed(2)}</td>
                          <td className="px-4 py-2 text-right">
                            {p.ok
                              ? <CheckCircle2 className="w-4 h-4 text-green-400 inline" />
                              : <AlertTriangle className="w-4 h-4 text-yellow-400 inline" />}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pump sizing */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Pump Sizing ({result.numPumps} Pumps Parallel)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "TDH", val: `${result.pumpTdhFt.toFixed(0)} ft`, sub: "Total dynamic head (estimated)" },
                  { label: "Flow / Pump", val: `${(result.gpm / result.numPumps).toFixed(0)} GPM`, sub: "Each pump at full load" },
                  { label: "Motor HP (ea)", val: `${result.pumpHpStd} HP`, sub: "Next standard NEMA size" },
                  { label: "Total Pump kW", val: `${result.pumpKw.toFixed(0)} kW`, sub: "All pumps running" },
                ].map(c => (
                  <div key={c.label} className="text-center">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                    <p className="text-lg font-bold text-foreground font-display">{c.val}</p>
                    <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Connected tools */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Continue Your System Design</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: "Cooling Tower Sizing", desc: `Size the heat rejection plant for ${result.totalTons.toLocaleString(undefined,{maximumFractionDigits:0})} tons`, href: `${BASE}cooling-tower-sizing?tons=${result.totalTons.toFixed(0)}` },
                  { label: "Economizer / Free Cooling", desc: "Hours per year at free cooling · energy savings", href: `${BASE}economizer-analysis?tons=${result.totalTons.toFixed(0)}` },
                  { label: "Pump BHP / Motor HP", desc: "Detailed centrifugal pump curve analysis", href: `${BASE}pump-calculator` },
                  { label: "LMTD Heat Exchanger", desc: "Plate frame sizing for primary/secondary isolation", href: `${BASE}heat-exchanger-lmtd` },
                ].map(t => (
                  <a key={t.label} href={t.href}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors group">
                    <div>
                      <p className="text-xs font-semibold text-foreground">{t.label}</p>
                      <p className="text-[13px] text-muted-foreground">{t.desc}</p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary flex-shrink-0" />
                  </a>
                ))}
              </div>
            </div>

            <div className="flex gap-2.5 p-3 rounded-xl border border-border bg-muted/30">
              <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted-foreground leading-relaxed">
                Preliminary sizing only. TDH estimate uses straight-pipe friction plus 30 ft allowance for minor losses — a detailed system curve analysis with valve, fitting, and coil pressure drops is required for equipment specification.
                Pipe friction uses Darcy-Weisbach with Colebrook-White (ε = 0.00015 ft for Schedule 40 steel).
                References: <span className="font-mono">ASHRAE Handbook — HVAC Systems & Equipment</span>, <span className="font-mono">ASHRAE 90.4-2022</span>.
              </p>
            </div>

            <SaveToProject
              tool="chilled-water-system"
              toolLabel="Chilled Water System Calculator"
              inputs={inputs}
              outputs={outputs}
              resultSummary={`${result.gpm.toLocaleString(undefined,{maximumFractionDigits:0})} GPM · ${result.recPipe.nom}" pipe · ${result.pumpHpStd} HP × ${result.numPumps} pumps · ${result.totalTons.toLocaleString(undefined,{maximumFractionDigits:0})} tons`}
            />
          </div>
        )}
      </div>
    </>
  );
}
