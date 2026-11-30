import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Duct Static Pressure Loss Calculator ────────────────────────────────────
// Reference: SMACNA HVAC Duct Design Manual · ACCA Manual D · ASHRAE Fundamentals Ch 21
// Total static pressure = straight duct friction loss + fitting equivalent lengths
// Friction loss = ΔP_rate × L_total / 100   (in. w.g.)
// Velocity pressure: VP = (V/4005)²  (for standard air)
//
// Fitting equivalent lengths (SMACNA Table 4-5, round duct, approximate):

interface Fitting {
  id:     number;
  name:   string;
  eqLen:  number;  // feet (round duct, typical)
  count:  number;
}

const FITTING_LIBRARY: Omit<Fitting, "id" | "count">[] = [
  { name: "90° elbow — smooth (R/D=1.5)",   eqLen: 14 },
  { name: "90° elbow — standard (R/D=1.0)", eqLen: 22 },
  { name: "90° elbow — tight (R/D=0.75)",   eqLen: 35 },
  { name: "90° square elbow (no vanes)",    eqLen: 65 },
  { name: "90° square elbow (2-vane)",      eqLen: 20 },
  { name: "45° elbow (R/D=1.0)",            eqLen: 10 },
  { name: "45° elbow, tight",               eqLen: 16 },
  { name: "Wye (supply branch takeoff)",    eqLen: 30 },
  { name: "Tee — straight-through",         eqLen: 10 },
  { name: "Tee — branch (90°)",             eqLen: 55 },
  { name: "Gradual reducer (7° taper)",     eqLen:  5 },
  { name: "Abrupt transition / reducer",    eqLen: 18 },
  { name: "Transition — supply plenum",     eqLen: 25 },
  { name: "Floor diffuser box",             eqLen: 50 },
  { name: "Ceiling diffuser boot",          eqLen: 40 },
  { name: "Register boot (90°)",            eqLen: 55 },
  { name: "Flexible duct connector (3 ft)", eqLen: 30 },
  { name: "Damper — open",                  eqLen:  8 },
  { name: "Fire damper",                    eqLen: 20 },
  { name: "Turning vane section",           eqLen:  8 },
];

function frictionFromDiameter(cfm: number, D: number): number {
  return 0.109136 * Math.pow(cfm, 1.852) / Math.pow(D, 4.973);
}

function velocityFPM(cfm: number, D: number): number {
  return cfm * 576 / (Math.PI * D * D);
}

function velocityPressure(fpm: number): number {
  return Math.pow(fpm / 4005, 2);
}

let nextId = 1;

export default function HVACDuctPressureDrop() {
  const [cfm,       setCfm]       = useState(400);
  const [diameter,  setDiameter]  = useState(10);
  const [runFt,     setRunFt]     = useState(60);
  const [fittings,  setFittings]  = useState<Fitting[]>([
    { id: nextId++, name: "90° elbow — standard (R/D=1.0)", eqLen: 22, count: 2 },
    { id: nextId++, name: "Register boot (90°)",            eqLen: 55, count: 1 },
  ]);
  const [selFitting, setSelFitting] = useState(0);

  const frictionRate = useMemo(() => frictionFromDiameter(cfm, diameter), [cfm, diameter]);
  const velFPM       = useMemo(() => velocityFPM(cfm, diameter), [cfm, diameter]);
  const VP           = useMemo(() => velocityPressure(velFPM), [velFPM]);

  const totalEqLen   = useMemo(() => fittings.reduce((s, f) => s + f.eqLen * f.count, 0), [fittings]);
  const totalLen     = runFt + totalEqLen;
  const totalSP      = frictionRate * totalLen / 100;
  const straightSP   = frictionRate * runFt / 100;
  const fittingSP    = frictionRate * totalEqLen / 100;

  function addFitting() {
    const lib = FITTING_LIBRARY[selFitting];
    setFittings(prev => [...prev, { id: nextId++, ...lib, count: 1 }]);
  }
  function removeFitting(id: number) {
    setFittings(prev => prev.filter(f => f.id !== id));
  }
  function updateCount(id: number, count: number) {
    setFittings(prev => prev.map(f => f.id === id ? { ...f, count } : f));
  }

  const DIAMETERS = [4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20];

  return (
    <>
      <SiteMeta
        title="Duct Static Pressure Loss Calculator — SMACNA Equivalent Lengths | Kojie Tools"
        description="HVAC duct static pressure loss calculator. Friction loss for straight duct plus fitting equivalent lengths. SMACNA Table 4-5 fittings. Total static pressure for system design."
        slug="hvac-duct-pressure-drop"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <span className="text-xs font-mono tracking-widest text-orange-400 uppercase">Sheet Metal & HVAC</span>
          <h1 className="text-3xl font-bold font-display mt-2">Duct Static Pressure Loss</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Friction loss · fitting equivalent lengths · total static pressure — SMACNA / ACCA Manual D
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Duct inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Duct & Run</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Airflow (CFM)</label>
              <input type="number" min={10} max={50000} step={10} value={cfm}
                onChange={e => setCfm(Number(e.target.value))}
                className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Round Duct Diameter (inches)</label>
              <div className="flex flex-wrap gap-1.5">
                {DIAMETERS.map(d => (
                  <button key={d} onClick={() => setDiameter(d)}
                    className={`text-xs px-2 py-1 rounded border font-mono transition-colors ${
                      d === diameter ? "bg-orange-500/20 border-orange-500/50 text-orange-300" : "bg-background border-border text-foreground/60"
                    }`}>{d}"</button>
                ))}
              </div>
              <input type="number" min={2} max={60} step={1} value={diameter}
                onChange={e => setDiameter(Number(e.target.value))}
                className="mt-2 w-20 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Straight Duct Run Length (ft)</label>
              <input type="number" min={1} max={500} step={1} value={runFt}
                onChange={e => setRunFt(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-zinc-800/30 border border-border rounded-lg p-3">
              <div>
                <p className="text-foreground/60">Friction rate</p>
                <p className="font-mono text-orange-300">{frictionRate.toFixed(4)} in/100 ft</p>
              </div>
              <div>
                <p className="text-foreground/60">Velocity</p>
                <p className="font-mono text-foreground">{velFPM.toFixed(0)} FPM</p>
              </div>
              <div>
                <p className="text-foreground/60">Velocity pressure</p>
                <p className="font-mono text-foreground">{VP.toFixed(4)} in. w.g.</p>
              </div>
              <div>
                <p className="text-foreground/60">VP formula</p>
                <p className="font-mono text-foreground/60">(V/4005)²</p>
              </div>
            </div>
          </div>

          {/* Results summary */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Total Static Pressure</h2>

            <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-4 text-center">
              <p className="text-xs text-foreground/60 mb-1">Total Static Pressure Loss</p>
              <p className="text-4xl font-bold font-mono text-orange-200">{totalSP.toFixed(3)}{'"'}</p>
              <p className="text-xs text-foreground/60 mt-1">in. w.g. (inches water gauge)</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Straight duct SP</p>
                <p className="text-sm font-mono font-semibold">{straightSP.toFixed(3)}" w.g.</p>
                <p className="text-xs text-zinc-500">{runFt} ft at {frictionRate.toFixed(4)}/100</p>
              </div>
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Fitting losses SP</p>
                <p className="text-sm font-mono font-semibold">{fittingSP.toFixed(3)}" w.g.</p>
                <p className="text-xs text-zinc-500">{totalEqLen} ft equiv. length</p>
              </div>
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Total equiv. length</p>
                <p className="text-sm font-mono font-semibold">{totalLen} ft</p>
                <p className="text-xs text-zinc-500">{runFt} straight + {totalEqLen} fittings</p>
              </div>
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Fittings % of total</p>
                <p className={`text-sm font-mono font-semibold ${totalEqLen / totalLen > 0.5 ? "text-orange-400" : ""}`}>
                  {((totalEqLen / totalLen) * 100).toFixed(0)}%
                </p>
              </div>
            </div>

            <div className="text-xs text-foreground/60 bg-zinc-800/30 border border-border rounded-lg p-2">
              ΔP = {frictionRate.toFixed(4)} × {totalLen} / 100 = {totalSP.toFixed(4)} in. w.g.
            </div>
          </div>
        </div>

        {/* Fittings */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Fitting List</h2>

          {/* Add fitting */}
          <div className="flex gap-2 flex-wrap items-end">
            <div className="flex-1 min-w-48">
              <label className="block text-xs text-muted-foreground mb-1">Add Fitting</label>
              <select value={selFitting} onChange={e => setSelFitting(Number(e.target.value))}
                className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs">
                {FITTING_LIBRARY.map((f, i) => (
                  <option key={i} value={i}>{f.name} ({f.eqLen} ft eq.)</option>
                ))}
              </select>
            </div>
            <button onClick={addFitting}
              className="text-sm px-4 py-1.5 rounded border border-orange-500/50 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 transition-colors">
              + Add
            </button>
          </div>

          {/* Fitting table */}
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Fitting</th>
                  <th className="text-right py-1 pr-4">Eq. Length (ft)</th>
                  <th className="text-right py-1 pr-4">Count</th>
                  <th className="text-right py-1 pr-4">Total Eq. Len</th>
                  <th className="text-right py-1 pr-4">SP Loss</th>
                  <th className="text-right py-1"></th>
                </tr>
              </thead>
              <tbody>
                {fittings.map(f => (
                  <tr key={f.id} className="border-b border-border/30 text-muted-foreground hover:bg-white/2">
                    <td className="py-2 pr-4">{f.name}</td>
                    <td className="py-2 pr-4 text-right">{f.eqLen}</td>
                    <td className="py-2 pr-4 text-right">
                      <input type="number" min={1} max={20} value={f.count}
                        onChange={e => updateCount(f.id, Number(e.target.value))}
                        className="w-14 bg-background border border-border rounded px-1.5 py-0.5 text-right" />
                    </td>
                    <td className="py-2 pr-4 text-right">{f.eqLen * f.count}</td>
                    <td className="py-2 pr-4 text-right text-orange-300">{(frictionRate * f.eqLen * f.count / 100).toFixed(4)}"</td>
                    <td className="py-2 text-right">
                      <button onClick={() => removeFitting(f.id)} className="text-red-400 hover:text-red-300">✕</button>
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-border font-semibold text-muted-foreground">
                  <td className="py-2 pr-4">TOTAL</td>
                  <td className="py-2 pr-4 text-right"></td>
                  <td className="py-2 pr-4 text-right">{fittings.reduce((s,f)=>s+f.count,0)}</td>
                  <td className="py-2 pr-4 text-right text-orange-300">{totalEqLen} ft</td>
                  <td className="py-2 pr-4 text-right text-orange-300">{fittingSP.toFixed(4)}"</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> SMACNA HVAC Duct Design Manual Table 4-5 · ACCA Manual D, 3rd Ed. · ASHRAE Fundamentals 2021 Chapter 21</p>
          <p>Velocity pressure: VP = (V/4005)² in. w.g. (standard air 0.075 lb/ft³). Total SP includes only friction — add component SP (coils, filters) separately.</p>
          <p>Rule of thumb: fittings typically 50–70% of total SP in residential systems. If &gt;75%, reroute or use long-radius elbows.</p>
        </div>
      </div>
    </>
  );
}
