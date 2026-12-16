import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── HVAC Duct Sizing — Equal Friction Method ────────────────────────────────
// Reference: ASHRAE Fundamentals 2021, Chapter 21 · SMACNA HVAC Duct Design Manual
// Round duct friction formula (Darcy-Weisbach simplified for standard air):
//   ΔP/100ft = 0.109136 × Q^1.852 / D^4.973   (in. w.g. per 100 ft)
// Solving for D: D = (0.109136 × Q^1.852 / ΔP_rate)^(1/4.973)
// Rectangular equivalent: De = 1.3 × (ab)^0.625 / (a+b)^0.25 (ASHRAE)
// Velocity: V (FPM) = Q × 576 / (π × D²)

const FRICTION_RATE_PRESETS = [
  { label: "Low (0.05 in/100 ft)", value: 0.05, desc: "Long runs, quiet systems" },
  { label: "Typical (0.08)", value: 0.08, desc: "Residential standard" },
  { label: "Standard (0.10)", value: 0.10, desc: "Most common design point" },
  { label: "Higher (0.12)", value: 0.12, desc: "Compact commercial" },
  { label: "High (0.15)", value: 0.15, desc: "Short runs, high velocity" },
];

const VELOCITY_LIMITS = [
  { application: "Main supply trunk (residential)", vMin: 600,  vMax: 900  },
  { application: "Branch duct (residential)",        vMin: 400,  vMax: 700  },
  { application: "Main trunk (commercial)",           vMin: 1000, vMax: 1800 },
  { application: "Branch duct (commercial)",          vMin: 600,  vMax: 1200 },
  { application: "High velocity system",              vMin: 1500, vMax: 2500 },
  { application: "Register/diffuser throat",          vMin: 150,  vMax: 500  },
];

function calcRoundDuct(cfm: number, frictionRate: number) {
  // D = (0.109136 × Q^1.852 / ΔP)^(1/4.973)
  const D = Math.pow((0.109136 * Math.pow(cfm, 1.852)) / frictionRate, 1 / 4.973);
  const velocity = cfm * 576 / (Math.PI * D * D);
  const area = Math.PI * (D / 2) ** 2 / 144; // sq ft
  return { D, velocity, area };
}

function calcRectEquiv(a: number, b: number) {
  return 1.3 * Math.pow(a * b, 0.625) / Math.pow(a + b, 0.25);
}

// Nearest standard duct sizes (inches)
const STANDARD_ROUND = [4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24];
const STANDARD_RECT = [
  [6,6],[6,8],[6,10],[8,8],[8,10],[8,12],[10,10],[10,12],[10,14],[12,12],
  [12,14],[12,16],[14,14],[14,16],[16,16],[16,18],[18,18],[18,20],[20,20],
  [20,24],[24,24],[24,30],[30,30],
];

export default function HVACDuctSizing() {
  const [cfm,          setCfm]          = useState(400);
  const [frictionRate, setFrictionRate] = useState(0.10);
  const [showRect,     setShowRect]     = useState(false);
  const [rectA,        setRectA]        = useState(12);
  const [rectB,        setRectB]        = useState(10);

  const result = useMemo(() => calcRoundDuct(cfm, frictionRate), [cfm, frictionRate]);
  const rectDe = useMemo(() => calcRectEquiv(rectA, rectB), [rectA, rectB]);
  const rectResult = useMemo(() => calcRoundDuct(cfm, frictionRate), [cfm, frictionRate]);

  // Nearest standard sizes
  const nextLarger = STANDARD_ROUND.find(d => d >= result.D) ?? STANDARD_ROUND[STANDARD_ROUND.length - 1];
  const nextSmaller = [...STANDARD_ROUND].reverse().find(d => d <= result.D) ?? STANDARD_ROUND[0];

  // Velocity check against typical limits
  const velocityOk = result.velocity >= 400 && result.velocity <= 1800;

  // Rect pairs close to the calculated D
  const rectAlternatives = STANDARD_RECT.filter(([a, b]) => {
    const de = calcRectEquiv(a, b);
    return de >= result.D - 1 && de <= result.D + 3;
  }).slice(0, 6);

  return (
    <>
      <SiteMeta
        title="HVAC Duct Sizing Calculator — Equal Friction Method | Kojie Tools"
        description="HVAC duct sizing by the equal friction method. Round duct diameter, velocity, and rectangular equivalents from CFM and friction rate. ASHRAE Fundamentals · SMACNA."
        slug="hvac-duct-sizing"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-orange-400 uppercase">Sheet Metal & HVAC</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Duct Sizing — Equal Friction Method</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Round duct diameter · velocity · rectangular equivalent — ASHRAE Fundamentals · SMACNA
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Airflow (CFM)</label>
              <input type="number" min={10} max={50000} step={10} value={cfm}
                onChange={e => setCfm(Number(e.target.value))}
                className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              <p className="text-xs text-foreground/60 mt-1">CFM = cubic feet per minute</p>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Design Friction Rate (in. w.g. per 100 ft)</label>
              <div className="space-y-1">
                {FRICTION_RATE_PRESETS.map(p => (
                  <button key={p.value} onClick={() => setFrictionRate(p.value)}
                    className={`w-full text-left text-xs px-3 py-2 rounded border transition-colors ${
                      frictionRate === p.value
                        ? "bg-orange-500/20 border-orange-500/50 text-orange-200"
                        : "bg-background border-border text-foreground/60 hover:border-orange-500/30"
                    }`}>
                    <span className="font-semibold font-mono">{p.label}</span>
                    <span className="float-right text-foreground/60 font-normal">{p.desc}</span>
                  </button>
                ))}
              </div>
              <input type="number" min={0.01} max={0.5} step={0.01} value={frictionRate}
                onChange={e => setFrictionRate(Number(e.target.value))}
                className="mt-2 w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Results</h2>

            <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-4 text-center">
              <p className="text-xs text-foreground/60 mb-1">Required Round Duct Diameter</p>
              <p className="text-4xl font-bold font-mono text-orange-200">{result.D.toFixed(2)}"</p>
              <p className="text-xs text-foreground/60 mt-1">{(result.D * 25.4).toFixed(0)} mm</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StatBox label="Velocity"          value={`${result.velocity.toFixed(0)} FPM`} ok={velocityOk} />
              <StatBox label="Duct Area"         value={`${result.area.toFixed(3)} ft²`} />
              <StatBox label="Next larger std"   value={`${nextLarger}"`}  highlight />
              <StatBox label="Next smaller std"  value={`${nextSmaller}"`} />
            </div>

            {!velocityOk && (
              <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3 text-xs text-orange-300">
                {result.velocity > 1800
                  ? `Velocity ${result.velocity.toFixed(0)} FPM is high. Increase duct size for quieter operation.`
                  : `Velocity ${result.velocity.toFixed(0)} FPM is low. Smaller duct may be acceptable.`
                }
              </div>
            )}

            <div className="text-xs font-mono bg-zinc-800/30 border border-border rounded-lg p-3 text-foreground/60 space-y-0.5">
              <p>D = (0.109136 × {cfm}^1.852 / {frictionRate})^(1/4.973)</p>
              <p className="text-orange-300">D = {result.D.toFixed(3)}"</p>
              <p>V = {cfm} × 576 / (π × {result.D.toFixed(2)}²) = {result.velocity.toFixed(0)} FPM</p>
            </div>
          </div>
        </div>

        {/* Rectangular equivalents */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">
            Standard Rectangular Duct Equivalents
          </h2>
          <p className="text-xs text-foreground/60">
            ASHRAE formula: De = 1.3 × (a×b)^0.625 / (a+b)^0.25 — these rectangular sizes carry the same CFM at the same friction rate as the {result.D.toFixed(1)}{'"'} round duct.
          </p>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Size (W × H)</th>
                  <th className="text-right py-1 pr-4">Equiv. Diam (De)</th>
                  <th className="text-right py-1 pr-4">Area (ft²)</th>
                  <th className="text-right py-1 pr-4">Velocity (FPM)</th>
                  <th className="text-right py-1">Aspect Ratio</th>
                </tr>
              </thead>
              <tbody>
                {rectAlternatives.map(([a, b]) => {
                  const de = calcRectEquiv(a, b);
                  const areaFt = (a * b) / 144;
                  const vel = cfm / areaFt;
                  const aspect = Math.max(a, b) / Math.min(a, b);
                  return (
                    <tr key={`${a}x${b}`} className={`border-b border-border/30 hover:bg-white/2 ${aspect > 4 ? "text-orange-300" : "text-muted-foreground"}`}>
                      <td className="py-1.5 pr-4 font-semibold">{a}" × {b}"</td>
                      <td className="py-1.5 pr-4 text-right">{de.toFixed(2)}"</td>
                      <td className="py-1.5 pr-4 text-right">{areaFt.toFixed(3)}</td>
                      <td className="py-1.5 pr-4 text-right">{vel.toFixed(0)}</td>
                      <td className="py-1.5 text-right">{aspect.toFixed(1)}:1 {aspect > 4 ? "⚠" : "✓"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-foreground/60">Keep aspect ratio ≤ 4:1 (SMACNA). Higher ratios increase friction and cost.</p>
        </div>

        {/* Velocity guidelines */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400 mb-3">ASHRAE Velocity Guidelines</h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-6">Application</th>
                  <th className="text-right py-1 pr-4">Min FPM</th>
                  <th className="text-right py-1">Max FPM</th>
                </tr>
              </thead>
              <tbody>
                {VELOCITY_LIMITS.map(v => {
                  const inRange = result.velocity >= v.vMin && result.velocity <= v.vMax;
                  return (
                    <tr key={v.application} className="border-b border-border/30 text-muted-foreground hover:bg-white/2">
                      <td className="py-1.5 pr-6">{v.application}</td>
                      <td className="py-1.5 pr-4 text-right">{v.vMin}</td>
                      <td className={`py-1.5 text-right ${inRange ? "text-green-400" : ""}`}>{v.vMax} {inRange ? "← your velocity" : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> ASHRAE Fundamentals 2021 Chapter 21 · SMACNA HVAC Duct Design Manual · ACCA Manual D</p>
          <p>Formula: ΔP/100ft = 0.109136 × Q^1.852 / D^4.973 · Standard air at 70°F, sea level (0.075 lb/ft³). Correct for elevation and temperature.</p>
          <p>Equal friction method assumes uniform friction rate throughout system. Use longest path (index circuit) as design basis.</p>
        </div>
      </div>
    </>
  );
}

function StatBox({ label, value, highlight, ok }: { label: string; value: string; highlight?: boolean; ok?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 border ${
      highlight ? "bg-orange-500/10 border-orange-500/30" : "bg-background/50 border-border/50"
    }`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-sm font-mono font-semibold ${
        ok === false ? "text-red-400" : highlight ? "text-orange-200" : "text-foreground"
      }`}>{value}</p>
    </div>
  );
}
