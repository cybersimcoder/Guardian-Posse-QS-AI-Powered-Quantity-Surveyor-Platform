import { useState } from "react";
import { BarChart2, Plus, Trash2, RefreshCw } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}scenario-comparator`;

/* ─── Calc Library ──────────────────────────────────────────────────────────── */
type Field = { id: string; label: string; unit: string; defaultVal: number; min?: number; max?: number; step?: number; };
type OutputRow = { label: string; value: string; unit: string; highlight?: boolean; };
type CalcDef = { id: string; label: string; discipline: string; fields: Field[]; compute: (v: Record<string, number>) => OutputRow[]; };

const CALCS: CalcDef[] = [
  {
    id: "voltage-drop",
    label: "Voltage Drop",
    discipline: "Electrical",
    fields: [
      { id: "v",  label: "System Voltage", unit: "V",    defaultVal: 480,   min: 100,  max: 15000, step: 1 },
      { id: "i",  label: "Load Current",   unit: "A",    defaultVal: 30,    min: 0.1,  max: 5000,  step: 0.1 },
      { id: "l",  label: "Run Length",     unit: "ft",   defaultVal: 150,   min: 1,    max: 5000,  step: 1 },
      { id: "r",  label: "Conductor Ω/kft", unit: "Ω/kft", defaultVal: 0.49, min: 0.01, max: 20,   step: 0.01 },
      { id: "ph", label: "Phases (1 or 3)", unit: "",    defaultVal: 3,     min: 1,    max: 3,     step: 2 },
    ],
    compute: ({ v, i, l, r, ph }) => {
      const k = ph === 1 ? 2 : Math.sqrt(3);
      const vd = k * i * l * r / 1000;
      const pct = vd / v * 100;
      return [
        { label: "Voltage Drop", value: vd.toFixed(2), unit: "V" },
        { label: "Voltage Drop %", value: pct.toFixed(2), unit: "%", highlight: true },
        { label: "NEC 3% Check", value: pct <= 3 ? "PASS ✓" : "FAIL ✗", unit: "", highlight: true },
        { label: "Receiving Voltage", value: (v - vd).toFixed(1), unit: "V" },
      ];
    },
  },
  {
    id: "motor-circuit",
    label: "Motor Circuit (NEC 430)",
    discipline: "Electrical",
    fields: [
      { id: "hp", label: "Motor HP", unit: "hp", defaultVal: 10, min: 0.5, max: 500, step: 0.5 },
      { id: "v",  label: "Voltage",  unit: "V",  defaultVal: 460, min: 100, max: 600, step: 1 },
    ],
    compute: ({ hp, v }) => {
      const flaTable: Record<string, number> = {
        "0.5-460":1.1, "0.5-230":2.2, "1-460":2.1, "1-230":4.2, "1.5-460":3.0, "1.5-230":6.0,
        "2-460":3.4, "2-230":6.8, "3-460":4.8, "3-230":9.6, "5-460":7.6, "5-230":15.2,
        "7.5-460":11.0, "7.5-230":22.0, "10-460":14.0, "10-230":28.0, "15-460":21.0, "15-230":42.0,
        "20-460":27.0, "20-230":54.0, "25-460":34.0, "30-460":40.0, "40-460":52.0, "50-460":65.0,
      };
      const volt = v >= 400 ? 460 : 230;
      const fla = flaTable[`${hp}-${volt}`] ?? hp * 0.14 * (460 / volt);
      const cond = fla * 1.25;
      const bkr = fla * 2.50;
      const ol = fla * 1.15;
      return [
        { label: "NEC 430 FLA", value: fla.toFixed(1), unit: "A" },
        { label: "Min Conductor (125%)", value: cond.toFixed(1), unit: "A", highlight: true },
        { label: "Max Breaker (250%)", value: bkr.toFixed(0), unit: "A", highlight: true },
        { label: "OL Relay Setting (115%)", value: ol.toFixed(1), unit: "A" },
      ];
    },
  },
  {
    id: "arc-flash",
    label: "Arc Flash (Incident Energy)",
    discipline: "Electrical",
    fields: [
      { id: "ibf",  label: "Bolted Fault",   unit: "kA",  defaultVal: 20,  min: 0.5, max: 85,   step: 0.1 },
      { id: "t_ms", label: "Arcing Time",    unit: "ms",  defaultVal: 83,  min: 1,   max: 2000, step: 1 },
      { id: "d_mm", label: "Working Distance", unit: "mm", defaultVal: 455, min: 100, max: 3000, step: 5 },
      { id: "g_mm", label: "Bus Gap",         unit: "mm", defaultVal: 32,  min: 6,   max: 153,  step: 0.5 },
    ],
    compute: ({ ibf, t_ms, d_mm, g_mm }) => {
      const logIa = 0.6457 * Math.log10(ibf) - 0.0166 * g_mm / 10 + 0.0185;
      const Ia = Math.pow(10, logIa);
      const logE = 0.753 + 1.081 * Math.log10(Ia) + 0.0011 * g_mm - 0.113 * Math.log10(d_mm) + Math.log10(t_ms);
      const E = Math.pow(10, logE) * 0.001;
      const ppe = E <= 1.2 ? "Cat 0" : E <= 4 ? "Cat 1" : E <= 8 ? "Cat 2" : E <= 25 ? "Cat 3" : E <= 40 ? "Cat 4" : "Danger";
      return [
        { label: "Arcing Current", value: Ia.toFixed(2), unit: "kA" },
        { label: "Incident Energy", value: E.toFixed(2), unit: "cal/cm²", highlight: true },
        { label: "PPE Category", value: ppe, unit: "(NFPA 70E)", highlight: true },
      ];
    },
  },
  {
    id: "pump",
    label: "Pump BHP / Motor HP",
    discipline: "Mechanical / O&G",
    fields: [
      { id: "q",   label: "Flow Rate",  unit: "GPM", defaultVal: 500, min: 1, max: 100000, step: 1 },
      { id: "h",   label: "TDH",        unit: "ft",  defaultVal: 120, min: 1, max: 10000,  step: 1 },
      { id: "sg",  label: "Sp. Gravity", unit: "",   defaultVal: 1.0, min: 0.1, max: 3.0, step: 0.01 },
      { id: "eta", label: "Efficiency", unit: "%",   defaultVal: 75,  min: 10,  max: 95,  step: 1 },
    ],
    compute: ({ q, h, sg, eta }) => {
      const bhp = q * h * sg / (3960 * eta / 100);
      const hps = [0.5,0.75,1,1.5,2,3,5,7.5,10,15,20,25,30,40,50,60,75,100,125,150,200,250,300];
      const mhp = hps.find(m => m >= bhp * 1.15) ?? Math.ceil(bhp * 1.15);
      return [
        { label: "Pump BHP", value: bhp.toFixed(2), unit: "hp", highlight: true },
        { label: "NEMA Motor HP", value: String(mhp), unit: "hp", highlight: true },
        { label: "Shaft kW", value: (bhp * 0.7457).toFixed(2), unit: "kW" },
      ];
    },
  },
  {
    id: "pipeline",
    label: "Pipeline Pressure Drop",
    discipline: "Oil & Gas / Process",
    fields: [
      { id: "q",   label: "Flow Rate",  unit: "GPM",    defaultVal: 200,    min: 0.1, max: 500000, step: 1 },
      { id: "d",   label: "Pipe ID",    unit: "in",     defaultVal: 4.026,  min: 0.1, max: 120,    step: 0.001 },
      { id: "l",   label: "Length",     unit: "ft",     defaultVal: 500,    min: 1,   max: 100000, step: 1 },
      { id: "sg",  label: "Sp. Gravity", unit: "",      defaultVal: 1.0,    min: 0.1, max: 3.0,    step: 0.01 },
      { id: "mu",  label: "Viscosity",  unit: "cP",     defaultVal: 1.0,    min: 0.01,max: 10000,  step: 0.01 },
      { id: "eps", label: "Roughness",  unit: "in",     defaultVal: 0.0018, min: 0,   max: 0.1,    step: 0.0001 },
    ],
    compute: ({ q, d, l, sg, mu, eps }) => {
      const df = d / 12;
      const A = Math.PI / 4 * df * df;
      const v = (q / 448.83) / A;
      const rho = sg * 62.4;
      const Re = rho * v * df / (mu / 1488);
      const er = eps / d;
      let f = 0.02;
      for (let i = 0; i < 100; i++) {
        const fn = 1 / Math.pow(-2 * Math.log10(er / 3.7 + 2.51 / (Re * Math.sqrt(f))), 2);
        if (Math.abs(fn - f) < 1e-8) { f = fn; break; }
        f = fn;
      }
      const dp_ft = f * l / df * v * v / 64.348;
      const dp_psi = dp_ft * rho / 144;
      return [
        { label: "Velocity",       value: v.toFixed(2),      unit: "ft/s" },
        { label: "Reynolds No.",   value: Re.toFixed(0),     unit: Re < 2300 ? "(laminar)" : "(turbulent)" },
        { label: "Pressure Drop",  value: dp_psi.toFixed(2), unit: "psi", highlight: true },
        { label: "Head Loss",      value: dp_ft.toFixed(2),  unit: "ft" },
      ];
    },
  },
  {
    id: "pue",
    label: "PUE Calculator",
    discipline: "Data Center",
    fields: [
      { id: "total", label: "Total Facility kW", unit: "kW", defaultVal: 2500, min: 1, max: 500000, step: 10 },
      { id: "it",    label: "IT Load kW",         unit: "kW", defaultVal: 1800, min: 1, max: 400000, step: 10 },
    ],
    compute: ({ total, it }) => {
      const pue = total / it;
      const overhead = total - it;
      const tier = pue < 1.2 ? "Excellent" : pue < 1.5 ? "Good" : pue < 2.0 ? "Average" : "Poor";
      return [
        { label: "PUE", value: pue.toFixed(3), unit: "", highlight: true },
        { label: "Overhead Power", value: overhead.toFixed(0), unit: "kW" },
        { label: "Efficiency Tier", value: tier, unit: "", highlight: true },
      ];
    },
  },
  {
    id: "ups",
    label: "UPS Battery Runtime",
    discipline: "Data Center",
    fields: [
      { id: "load", label: "UPS Load",     unit: "kW",  defaultVal: 80,  min: 0.1,  max: 10000, step: 0.1 },
      { id: "ah",   label: "Battery Ah",   unit: "Ah",  defaultVal: 100, min: 1,    max: 10000, step: 1 },
      { id: "v",    label: "Battery VDC",  unit: "VDC", defaultVal: 240, min: 12,   max: 600,   step: 12 },
      { id: "eff",  label: "Efficiency",   unit: "%",   defaultVal: 92,  min: 50,   max: 99,    step: 0.5 },
      { id: "dod",  label: "Depth of Discharge", unit: "%", defaultVal: 80, min: 10, max: 100, step: 5 },
    ],
    compute: ({ load, ah, v, eff, dod }) => {
      const inputKW = load / (eff / 100);
      const usableAh = ah * dod / 100;
      const runtime_min = (usableAh * v) / (inputKW * 1000) * 60;
      return [
        { label: "Runtime", value: runtime_min.toFixed(1), unit: "minutes", highlight: true },
        { label: "Usable Capacity", value: usableAh.toFixed(0), unit: "Ah" },
        { label: "Input Power", value: inputKW.toFixed(2), unit: "kW" },
      ];
    },
  },
  {
    id: "transformer",
    label: "Transformer Sizing (NEC 450)",
    discipline: "Electrical",
    fields: [
      { id: "load_kva",  label: "Connected Load",   unit: "kVA", defaultVal: 75,   min: 1,  max: 10000, step: 1 },
      { id: "demand_f",  label: "Demand Factor",    unit: "",    defaultVal: 0.85, min: 0.1, max: 1.0,  step: 0.01 },
      { id: "v_sec",     label: "Secondary Voltage", unit: "V",  defaultVal: 480,  min: 100, max: 15000, step: 1 },
    ],
    compute: ({ load_kva, demand_f, v_sec }) => {
      const req = load_kva * demand_f;
      const std = [3,5,7.5,10,15,25,37.5,50,75,100,150,200,250,333,500,750,1000,1500,2000,2500,3000].find(s => s >= req) ?? 3000;
      const iFull = std * 1000 / (v_sec * Math.sqrt(3));
      const ocp = iFull * 1.25;
      return [
        { label: "Required kVA", value: req.toFixed(1), unit: "kVA" },
        { label: "Selected Standard kVA", value: String(std), unit: "kVA", highlight: true },
        { label: "Secondary FLA", value: iFull.toFixed(1), unit: "A" },
        { label: "Max Secondary OCP", value: ocp.toFixed(0), unit: "A", highlight: true },
      ];
    },
  },
];

/* ─── Types ─────────────────────────────────────────────────────────────────── */
type Scenario = {
  id: number;
  name: string;
  values: Record<string, number>;
  result: OutputRow[] | null;
};

let sid = 1;
function makeScenario(def: CalcDef, nameSuffix: string): Scenario {
  const values: Record<string, number> = {};
  def.fields.forEach(f => { values[f.id] = f.defaultVal; });
  return { id: sid++, name: `Scenario ${nameSuffix}`, values, result: null };
}

const COLORS = ["text-primary", "text-amber-400", "text-violet-400", "text-sky-400"];

export default function ScenarioComparator() {
  const [calcId, setCalcId] = useState(CALCS[0].id);
  const [scenarios, setScenarios] = useState<Scenario[]>(() => {
    const def = CALCS[0];
    return [makeScenario(def, "A"), makeScenario(def, "B")];
  });

  const def = CALCS.find(c => c.id === calcId)!;

  const pickCalc = (id: string) => {
    const newDef = CALCS.find(c => c.id === id)!;
    setCalcId(id);
    setScenarios([makeScenario(newDef, "A"), makeScenario(newDef, "B")]);
  };

  const addScenario = () => {
    if (scenarios.length >= 4) return;
    const labels = ["A", "B", "C", "D"];
    const values: Record<string, number> = {};
    def.fields.forEach(f => { values[f.id] = f.defaultVal; });
    setScenarios(s => [...s, { id: sid++, name: `Scenario ${labels[s.length]}`, values, result: null }]);
  };

  const removeScenario = (id: number) => {
    if (scenarios.length <= 2) return;
    setScenarios(s => s.filter(x => x.id !== id));
  };

  const updateVal = (sid: number, field: string, val: number) => {
    setScenarios(s => s.map(sc => sc.id === sid ? { ...sc, values: { ...sc.values, [field]: val }, result: null } : sc));
  };

  const updateName = (sid: number, name: string) => {
    setScenarios(s => s.map(sc => sc.id === sid ? { ...sc, name } : sc));
  };

  const runAll = () => {
    setScenarios(s => s.map(sc => ({ ...sc, result: def.compute(sc.values) })));
  };

  const allComputed = scenarios.every(s => s.result !== null);
  const outputRows = def.compute(scenarios[0].values).map(r => r.label);

  return (
    <>
      <SiteMeta
        title="Design Scenario Comparator — Side-by-Side Engineering Calculator | Kojie.works"
        description="Compare 2–4 engineering design scenarios side-by-side. Supports motor circuit, arc flash, pump, pipeline, voltage drop, PUE, UPS, and transformer calculators."
        canonical={canonical}
      />

      <div className="min-h-screen bg-background py-10 px-4">
        <div className="max-w-7xl mx-auto">

          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-violet-400/10 border border-violet-400/30 flex items-center justify-center">
                <BarChart2 className="w-5 h-5 text-violet-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold font-display">Design Scenario Comparator</h1>
                  <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary uppercase tracking-wider">Pro</span>
                </div>
                <p className="text-sm text-muted-foreground">Compare 2–4 design options side-by-side with a single calculator run</p>
              </div>
            </div>
          </div>

          {/* Calculator picker */}
          <div className="bg-card border border-border rounded-xl p-4 mb-6">
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider mr-2">Calculator:</span>
              {CALCS.map(c => (
                <button
                  key={c.id}
                  onClick={() => pickCalc(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors border ${
                    calcId === c.id
                      ? "bg-primary/20 border-primary/40 text-primary"
                      : "border-border text-muted-foreground hover:text-foreground hover:border-border/80"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scenario columns */}
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${scenarios.length}, minmax(0, 1fr))` }}>
            {scenarios.map((sc, si) => (
              <div key={sc.id} className="bg-card border border-border rounded-xl overflow-hidden">
                {/* Scenario header */}
                <div className={`flex items-center justify-between px-4 py-3 border-b border-border bg-card/50`}>
                  <input
                    className={`font-bold font-mono text-sm bg-transparent border-none outline-none ${COLORS[si]}`}
                    value={sc.name}
                    onChange={e => updateName(sc.id, e.target.value)}
                  />
                  {scenarios.length > 2 && (
                    <button onClick={() => removeScenario(sc.id)} className="text-muted-foreground hover:text-red-400">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Inputs */}
                <div className="p-4 space-y-3">
                  {def.fields.map(f => (
                    <div key={f.id}>
                      <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5 block">
                        {f.label} {f.unit && `(${f.unit})`}
                      </label>
                      <input
                        type="number"
                        value={sc.values[f.id] ?? f.defaultVal}
                        min={f.min} max={f.max} step={f.step}
                        onChange={e => updateVal(sc.id, f.id, parseFloat(e.target.value))}
                        className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 text-sm font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Action row */}
          <div className="flex gap-3 mt-4 mb-6">
            {scenarios.length < 4 && (
              <button
                onClick={addScenario}
                className="flex items-center gap-1.5 border border-dashed border-border rounded-lg px-3 py-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Scenario
              </button>
            )}
            <button
              onClick={runAll}
              className="flex items-center gap-2 bg-primary text-background font-bold px-5 py-2.5 rounded-xl hover:bg-primary/90 transition-colors text-sm ml-auto"
            >
              <RefreshCw className="w-4 h-4" /> Compare All Scenarios
            </button>
          </div>

          {/* Results comparison table */}
          {allComputed && (
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-border">
                <h2 className="font-semibold font-mono text-sm uppercase tracking-wider text-muted-foreground">Comparison Results</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-card/50">
                      <th className="text-left px-5 py-3 text-xs font-mono text-muted-foreground uppercase tracking-wider w-40">Output</th>
                      {scenarios.map((sc, si) => (
                        <th key={sc.id} className={`text-right px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider ${COLORS[si]}`}>
                          {sc.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {outputRows.map((rowLabel, ri) => {
                      const rows = scenarios.map(sc => sc.result?.[ri]);
                      const isHighlight = rows.some(r => r?.highlight);
                      const numericVals = rows.map(r => {
                        const n = parseFloat(r?.value ?? "");
                        return isNaN(n) ? null : n;
                      });
                      const maxVal = numericVals.every(v => v !== null) ? Math.max(...numericVals as number[]) : null;
                      const minVal = numericVals.every(v => v !== null) ? Math.min(...numericVals as number[]) : null;
                      return (
                        <tr key={ri} className={`border-b border-border/50 ${isHighlight ? "bg-primary/5" : ""}`}>
                          <td className={`px-5 py-3 text-muted-foreground ${isHighlight ? "font-bold text-foreground" : ""}`}>{rowLabel}</td>
                          {scenarios.map((sc, si) => {
                            const row = sc.result?.[ri];
                            const num = parseFloat(row?.value ?? "");
                            const isBest = maxVal !== null && num === maxVal && maxVal !== minVal;
                            const isWorst = minVal !== null && num === minVal && maxVal !== minVal;
                            return (
                              <td key={sc.id} className={`px-5 py-3 text-right font-mono ${isHighlight ? "font-bold" : ""} ${isBest ? "text-green-400" : isWorst ? "text-red-400" : COLORS[si]}`}>
                                {row?.value} <span className="text-xs text-muted-foreground font-normal">{row?.unit}</span>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-5 py-3 border-t border-border bg-card/50 text-xs text-muted-foreground flex gap-4">
                <span className="text-green-400 font-bold">Green</span> = highest numeric value ·
                <span className="text-red-400 font-bold ml-1">Red</span> = lowest numeric value (for comparable rows)
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
