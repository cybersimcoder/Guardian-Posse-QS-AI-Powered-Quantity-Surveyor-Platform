import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Sheet Metal Bend Allowance & Flat Pattern ────────────────────────────────
// Reference: SMACNA Sheet Metal Manual · Machinery's Handbook · AWS D9.1
//
// Bend Allowance (BA) = θ(deg) × (π/180) × (R + K × T)
// Outside Setback (OSSB) = tan(θ/2) × (R + T)
// Bend Deduction (BD) = 2 × OSSB - BA
// Flat pattern: total leg lengths + BA  (or  total leg lengths - BD)

// K-factor by material and radius:
//  Tight (R < T): 0.33
//  Standard (R ≈ T): 0.38
//  Moderate (R = 2T): 0.42
//  Standard mild steel: 0.42
//  Stainless steel: 0.47–0.50
//  Aluminum: 0.38–0.44
//  Copper/brass: 0.38–0.44

interface Material {
  name:    string;
  K:       number;
  minR:    number;   // min bend radius as multiples of T
  gauges:  { gauge: number; thicknessIn: number }[];
}

const MATERIALS: Material[] = [
  {
    name: "Galvanized Steel (HVAC duct)",
    K: 0.41,
    minR: 1.0,
    gauges: [
      { gauge: 30, thicknessIn: 0.0157 },
      { gauge: 28, thicknessIn: 0.0187 },
      { gauge: 26, thicknessIn: 0.0217 },
      { gauge: 24, thicknessIn: 0.0276 },
      { gauge: 22, thicknessIn: 0.0336 },
      { gauge: 20, thicknessIn: 0.0396 },
      { gauge: 18, thicknessIn: 0.0516 },
      { gauge: 16, thicknessIn: 0.0635 },
    ],
  },
  {
    name: "Stainless Steel 304/316",
    K: 0.48,
    minR: 1.5,
    gauges: [
      { gauge: 26, thicknessIn: 0.0179 },
      { gauge: 24, thicknessIn: 0.0239 },
      { gauge: 22, thicknessIn: 0.0299 },
      { gauge: 20, thicknessIn: 0.0359 },
      { gauge: 18, thicknessIn: 0.0478 },
      { gauge: 16, thicknessIn: 0.0598 },
      { gauge: 14, thicknessIn: 0.0747 },
    ],
  },
  {
    name: "Aluminum 3003/5052",
    K: 0.40,
    minR: 1.0,
    gauges: [
      { gauge: 22, thicknessIn: 0.0253 },
      { gauge: 20, thicknessIn: 0.0320 },
      { gauge: 18, thicknessIn: 0.0403 },
      { gauge: 16, thicknessIn: 0.0508 },
      { gauge: 14, thicknessIn: 0.0641 },
      { gauge: 12, thicknessIn: 0.0808 },
    ],
  },
  {
    name: "Copper (sheet)",
    K: 0.39,
    minR: 1.0,
    gauges: [
      { gauge: 24, thicknessIn: 0.0201 },
      { gauge: 22, thicknessIn: 0.0253 },
      { gauge: 20, thicknessIn: 0.0320 },
      { gauge: 18, thicknessIn: 0.0403 },
      { gauge: 16, thicknessIn: 0.0508 },
    ],
  },
  {
    name: "Hot-Roll Mild Steel",
    K: 0.42,
    minR: 1.0,
    gauges: [
      { gauge: 16, thicknessIn: 0.0598 },
      { gauge: 14, thicknessIn: 0.0747 },
      { gauge: 12, thicknessIn: 0.1046 },
      { gauge: 10, thicknessIn: 0.1345 },
      { gauge: 8,  thicknessIn: 0.1644 },
      { gauge: 7,  thicknessIn: 0.1793 },
    ],
  },
];

interface Leg {
  length: number;  // inches, from outside face to bend start
}

function calcBend(angle: number, R: number, T: number, K: number) {
  const rad = angle * Math.PI / 180;
  const BA   = rad * (R + K * T);
  const OSSB = Math.tan(rad / 2) * (R + T);
  const BD   = 2 * OSSB - BA;
  const Rout = R + T;
  return { BA, OSSB, BD, Rout };
}

const ANGLE_PRESETS = [30, 45, 60, 90, 120, 135];

export default function HVACBendAllowance() {
  const [matIdx,   setMatIdx]   = useState(0);
  const [gaugeIdx, setGaugeIdx] = useState(3); // 24 ga default for galv
  const [angle,    setAngle]    = useState(90);
  const [radius,   setRadius]   = useState(0.25); // inside radius in inches
  const [legs,     setLegs]     = useState<Leg[]>([{ length: 6 }, { length: 6 }]);
  const [customK,  setCustomK]  = useState(false);
  const [kVal,     setKVal]     = useState(0.41);

  const mat   = MATERIALS[matIdx];
  const gauge = mat.gauges[Math.min(gaugeIdx, mat.gauges.length - 1)];
  const T     = gauge.thicknessIn;
  const K     = customK ? kVal : mat.K;

  const bend   = useMemo(() => calcBend(angle, radius, T, K), [angle, radius, T, K]);
  const flatLen = useMemo(() => {
    const totalLegs = legs.reduce((s, l) => s + l.length, 0);
    return totalLegs + bend.BA * (legs.length - 1);
  }, [legs, bend.BA]);
  const flatDeduct = useMemo(() => {
    const totalLegs = legs.reduce((s, l) => s + l.length, 0);
    return totalLegs - bend.BD * (legs.length - 1);
  }, [legs, bend.BD]);

  function setLegLen(i: number, v: number) {
    setLegs(prev => prev.map((l, j) => j === i ? { length: v } : l));
  }

  const minR = mat.minR * T;

  return (
    <>
      <SiteMeta
        title="Sheet Metal Bend Allowance & Flat Pattern Calculator | Kojie Tools"
        description="Sheet metal bend allowance, bend deduction, and flat pattern calculator. K-factor by material and gauge. Galvanized steel, stainless, aluminum, copper. SMACNA HVAC duct fabrication."
        slug="hvac-bend-allowance"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <span className="text-xs font-mono tracking-widest text-orange-400 uppercase">Sheet Metal & HVAC</span>
          <h1 className="text-3xl font-bold font-display mt-2">Sheet Metal Bend Allowance & Flat Pattern</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Bend allowance · bend deduction · flat pattern length — K-factor by material · SMACNA
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Material</label>
              <div className="space-y-1">
                {MATERIALS.map((m, i) => (
                  <button key={i} onClick={() => { setMatIdx(i); setGaugeIdx(0); setKVal(m.K); }}
                    className={`w-full text-left text-xs px-3 py-1.5 rounded border transition-colors ${
                      i === matIdx
                        ? "bg-orange-500/20 border-orange-500/50 text-orange-200"
                        : "bg-background border-border text-foreground/60 hover:border-orange-500/30"
                    }`}>
                    {m.name} <span className="float-right text-foreground/60">K={m.K}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Gauge / Thickness</label>
              <div className="flex flex-wrap gap-1">
                {mat.gauges.map((g, i) => (
                  <button key={i} onClick={() => setGaugeIdx(i)}
                    className={`text-xs px-2 py-1 rounded border font-mono transition-colors ${
                      i === gaugeIdx ? "bg-orange-500/20 border-orange-500/50 text-orange-300" : "bg-background border-border text-foreground/60"
                    }`}>
                    {g.gauge}ga<br/><span className="text-foreground/60 text-[13px]">{g.thicknessIn.toFixed(4)}{'"'}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Bend Angle (°)</label>
                <div className="flex flex-wrap gap-1 mb-1">
                  {ANGLE_PRESETS.map(a => (
                    <button key={a} onClick={() => setAngle(a)}
                      className={`text-xs px-2 py-1 rounded border font-mono ${
                        a === angle ? "bg-orange-500/20 border-orange-500/50 text-orange-300" : "bg-background border-border text-foreground/60"
                      }`}>{a}°</button>
                  ))}
                </div>
                <input type="number" min={1} max={179} value={angle}
                  onChange={e => setAngle(Number(e.target.value))}
                  className="w-20 bg-background border border-border rounded px-2 py-1 text-sm text-right" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Inside Radius (in)</label>
                <input type="number" min={0} max={5} step={0.0625} value={radius}
                  onChange={e => setRadius(Number(e.target.value))}
                  className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <p className="text-xs text-foreground/60 mt-0.5">Min rec: {minR.toFixed(3)}{'"'} ({mat.minR}×T)</p>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <label className="text-xs text-muted-foreground">K-factor</label>
                <button onClick={() => setCustomK(v => !v)}
                  className="text-xs text-orange-400 border border-orange-500/30 rounded px-2 py-0.5">
                  {customK ? "Using custom" : "Using material default"}
                </button>
              </div>
              {customK ? (
                <input type="number" min={0.25} max={0.55} step={0.01} value={kVal}
                  onChange={e => setKVal(Number(e.target.value))}
                  className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              ) : (
                <p className="text-sm font-mono text-orange-300">K = {mat.K} ({mat.name.split(" ")[0]})</p>
              )}
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Leg Lengths (inches, from outside face to tangent line)</label>
              <div className="space-y-1.5">
                {legs.map((l, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-xs text-foreground/60 w-16">Leg {i + 1}</span>
                    <input type="number" min={0.1} step={0.0625} value={l.length}
                      onChange={e => setLegLen(i, Number(e.target.value))}
                      className="w-24 bg-background border border-border rounded px-2 py-1 text-sm text-right" />
                    {legs.length > 2 && (
                      <button onClick={() => setLegs(prev => prev.filter((_, j) => j !== i))}
                        className="text-xs text-red-400 border border-red-500/30 rounded px-2 py-0.5">✕</button>
                    )}
                  </div>
                ))}
                {legs.length < 8 && (
                  <button onClick={() => setLegs(prev => [...prev, { length: 6 }])}
                    className="text-xs text-orange-400 border border-orange-500/30 rounded px-3 py-1 mt-1">
                    + Add bend / leg
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <BigNum label="Bend Allowance (BA)"  value={`${bend.BA.toFixed(4)}"`}    sub="material used in bend arc" highlight />
              <BigNum label="Bend Deduction (BD)"  value={`${bend.BD.toFixed(4)}"`}    sub="subtracted from leg total" />
              <BigNum label="Outside Setback"       value={`${bend.OSSB.toFixed(4)}"`} sub="from tangent to apex" />
              <BigNum label="Outside Radius"        value={`${bend.Rout.toFixed(4)}"`} sub="R + T" />
            </div>

            <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-4 space-y-2">
              <div className="text-center">
                <p className="text-xs text-foreground/60 mb-1">Total Flat Pattern Length</p>
                <p className="text-3xl font-bold font-mono text-orange-100">{flatLen.toFixed(4)}{'"'}</p>
                <p className="text-xs text-foreground/60 mt-0.5">= {legs.map(l => `${l.length}"`).join(" + ")} + {(legs.length - 1)} × BA ({bend.BA.toFixed(4)}{'"'})</p>
              </div>
              <div className="border-t border-orange-500/20 pt-2 text-center">
                <p className="text-xs text-foreground/60">Deduction method check: {flatDeduct.toFixed(4)}{'"'}</p>
                <p className="text-xs text-zinc-500">(total legs) − {(legs.length - 1)} × BD ({bend.BD.toFixed(4)}{'"'})</p>
              </div>
            </div>

            {radius < minR && (
              <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
                <p className="text-xs text-orange-300 font-semibold">⚠ Radius below recommended minimum</p>
                <p className="text-xs text-foreground/60 mt-0.5">
                  R = {radius}{'"'} {'<'} {minR.toFixed(3)}{'"'} ({mat.minR}×T). Risk of cracking — use a larger radius or anneal the material first.
                </p>
              </div>
            )}

            <div className="text-xs font-mono bg-zinc-800/30 border border-border rounded-lg p-3 text-foreground/60 space-y-0.5">
              <p>T = {T.toFixed(4)}{'"'} · R = {radius}{'"'} · K = {K} · θ = {angle}°</p>
              <p>BA = {angle} × π/180 × ({radius} + {K} × {T.toFixed(4)})</p>
              <p className="text-orange-300">BA = {bend.BA.toFixed(4)}{'"'}</p>
            </div>
          </div>
        </div>

        {/* Gauge reference */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400 mb-3">
            {mat.name} — Gauge Thickness & Min Bend Radius
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Gauge</th>
                  <th className="text-right py-1 pr-4">Thickness</th>
                  <th className="text-right py-1 pr-4">Thickness (mm)</th>
                  <th className="text-right py-1 pr-4">Min R ({mat.minR}×T)</th>
                  <th className="text-right py-1">SMACNA HVAC use</th>
                </tr>
              </thead>
              <tbody>
                {mat.gauges.map((g, i) => (
                  <tr key={i} className={`border-b border-border/30 hover:bg-white/2 ${i === gaugeIdx ? "bg-orange-500/8 text-orange-200" : "text-muted-foreground"}`}>
                    <td className="py-1.5 pr-4 font-semibold">{g.gauge} ga</td>
                    <td className="py-1.5 pr-4 text-right">{g.thicknessIn.toFixed(4)}{'"'}</td>
                    <td className="py-1.5 pr-4 text-right">{(g.thicknessIn * 25.4).toFixed(2)} mm</td>
                    <td className="py-1.5 pr-4 text-right">{(mat.minR * g.thicknessIn).toFixed(3)}{'"'}</td>
                    <td className="py-1.5 text-right text-foreground/60">
                      {g.gauge <= 22 && g.gauge >= 26 ? "duct liner" :
                       g.gauge === 24 ? "residential" :
                       g.gauge === 22 ? "light commercial" :
                       g.gauge === 20 ? "commercial" :
                       g.gauge === 18 ? "heavy commercial" :
                       g.gauge === 16 ? "industrial" : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Formula:</strong> BA = θ(°) × π/180 × (R + K×T) · OSSB = tan(θ/2) × (R+T) · BD = 2×OSSB − BA</p>
          <p>K-factor: 0.33 (very tight), 0.38–0.41 (standard galv/alum), 0.42 (mild steel), 0.47–0.50 (stainless). Empirical verification recommended.</p>
          <p>Reference: SMACNA Sheet Metal Manual 5th Ed · AWS D9.1 Sheet Metal Welding Code · Machinery's Handbook 32nd Ed</p>
        </div>
      </div>
    </>
  );
}

function BigNum({ label, value, sub, highlight }: { label: string; value: string; sub: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2.5 border ${highlight ? "bg-orange-500/10 border-orange-500/30" : "bg-background/50 border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-base font-mono font-bold ${highlight ? "text-orange-200" : "text-foreground"}`}>{value}</p>
      <p className="text-xs text-foreground/60 mt-0.5">{sub}</p>
    </div>
  );
}
