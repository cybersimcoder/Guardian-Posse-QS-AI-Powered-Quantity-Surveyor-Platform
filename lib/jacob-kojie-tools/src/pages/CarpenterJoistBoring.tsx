import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Joist Notching & Boring Rules (Carpentry × Pipefitters) ─────────────────
// Reference: IRC 2021 §R502.8 — Drilling and Notching of Joists
// For pipes, conduit, ducts running through wood floor framing
//
// Boring (holes):
//   Max diameter = 1/3 joist depth (actual)
//   Min edge distance = 2" from top or bottom edge
//   Multiple holes: min 2" apart (measured hole edge to hole edge)
//   No hole in same cross-section as a notch
//
// Notching:
//   End zone (within 1/3 span from bearing): max notch = 1/4 joist depth
//   Middle zone (middle 1/3 of span): PROHIBITED
//   Outer zone (between end and middle): max = 1/6 joist depth, depth ≤ 2"
//   Notch width ≤ 1/3 joist depth

interface JoistSize {
  nominal: string;
  width:   number;  // actual, inches
  depth:   number;  // actual, inches (d)
}

const JOIST_SIZES: JoistSize[] = [
  { nominal: "2×6",  width: 1.5, depth:  5.5 },
  { nominal: "2×8",  width: 1.5, depth:  7.25 },
  { nominal: "2×10", width: 1.5, depth:  9.25 },
  { nominal: "2×12", width: 1.5, depth: 11.25 },
  { nominal: "2×14", width: 1.5, depth: 13.25 },
  { nominal: "3×8",  width: 2.5, depth:  7.25 },
  { nominal: "3×10", width: 2.5, depth:  9.25 },
  { nominal: "3×12", width: 2.5, depth: 11.25 },
  { nominal: "4×8",  width: 3.5, depth:  7.25 },
  { nominal: "4×10", width: 3.5, depth:  9.25 },
  { nominal: "4×12", width: 3.5, depth: 11.25 },
];

interface JoistCalc {
  joist:           JoistSize;
  spanFt:          number;
  // Boring
  maxHoleDia:      number;   // 1/3 d
  minEdge:         number;   // 2"
  maxHoleCenter:   number;   // d/2 max from edge = d - 2"
  // Notching — end zone
  endZoneFt:       number;   // span / 3
  endNotchMax:     number;   // 1/4 d
  // Notching — outer zone (between end zone and middle zone)
  outerNotchMax:   number;   // 1/6 d or 2", whichever smaller
  // Prohibited
  middleStart:     number;   // span/3 from each bearing
  // Pipe size clearance check
  pipeDiaIn:       number;
  pipeClears:      boolean;
  closestPipeSize: string | null;
}

const PIPE_SIZES = [
  { label: '1/2"', od: 0.840 },
  { label: '3/4"', od: 1.050 },
  { label: '1"',   od: 1.315 },
  { label: '1¼"',  od: 1.660 },
  { label: '1½"',  od: 1.900 },
  { label: '2"',   od: 2.375 },
  { label: '3"',   od: 3.500 },
  { label: '4"',   od: 4.500 },
];

function calc(j: JoistSize, spanFt: number, pipeDia: number): JoistCalc {
  const maxHoleDia = j.depth / 3;
  const endZoneFt  = spanFt / 3;
  const endNotch   = j.depth / 4;
  const outerNotch = Math.min(j.depth / 6, 2.0);

  return {
    joist: j, spanFt,
    maxHoleDia,
    minEdge: 2.0,
    maxHoleCenter: j.depth - 2,
    endZoneFt,
    endNotchMax: endNotch,
    outerNotchMax: outerNotch,
    middleStart: spanFt / 3,
    pipeDiaIn: pipeDia,
    pipeClears: pipeDia <= maxHoleDia,
    closestPipeSize: null,
  };
}

export default function CarpenterJoistBoring() {
  const [joistIdx, setJoistIdx] = useState(1); // 2×8
  const [spanFt,   setSpanFt]   = useState(12);
  const [pipeIdx,  setPipeIdx]  = useState(4);  // 1.5" pipe

  const joist   = JOIST_SIZES[joistIdx];
  const pipe    = PIPE_SIZES[pipeIdx];
  const results = useMemo(() => calc(joist, spanFt, pipe.od), [joist, spanFt, pipe.od]);

  const passMax = results.pipeClears;
  const holeClearanceIn = results.maxHoleDia - pipe.od;

  return (
    <>
      <SiteMeta
        title="Joist Notching & Boring Rules Calculator — IRC 2021 §R502.8 | Kojie Tools"
        description="Joist notching and boring calculator for pipe and conduit penetrations. Max hole diameter, notch limits, zone rules per IRC 2021 §R502.8. Carpentry meets pipefitters."
        slug="carpenter-joist-boring"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpentry</span>
            <span className="text-zinc-500">×</span>
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Joist Notching & Boring Rules</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Max hole diameter · notch limits by zone · pipe clearance check — IRC 2021 §R502.8
          </p>
        </div>

        {/* IRC Summary */}
        <div className="bg-yellow-500/8 border border-yellow-500/20 rounded-xl p-4">
          <p className="text-xs text-yellow-300 font-semibold uppercase tracking-wider mb-1">IRC 2021 §R502.8 Summary</p>
          <div className="grid md:grid-cols-3 gap-3 text-xs text-foreground/60">
            <div>
              <p className="text-muted-foreground font-semibold mb-1">Boring (holes)</p>
              <p>Max diameter = 1/3 of joist depth</p>
              <p>Min 2" from top/bottom edge</p>
              <p>Holes ≥2" edge-to-edge apart</p>
              <p>No hole near notch in same section</p>
            </div>
            <div>
              <p className="text-muted-foreground font-semibold mb-1">Notching — End Zone</p>
              <p>Zone: within 1/3 span from bearing</p>
              <p>Max depth: 1/4 of joist depth</p>
              <p>Max width: 1/3 of joist depth</p>
            </div>
            <div>
              <p className="text-muted-foreground font-semibold mb-1">Notching — Middle</p>
              <p className="text-red-400 font-semibold">Middle 1/3 of span: PROHIBITED</p>
              <p>Outer zone: max 1/6 joist depth or 2", smaller governs</p>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Joist Size (nominal)</label>
              <div className="grid grid-cols-3 gap-1.5">
                {JOIST_SIZES.map((j, i) => (
                  <button key={i} onClick={() => setJoistIdx(i)}
                    className={`text-xs px-2 py-1.5 rounded border font-mono transition-colors ${
                      i === joistIdx
                        ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                        : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                    }`}>
                    {j.nominal}
                  </button>
                ))}
              </div>
              <p className="text-xs text-foreground/60 mt-1">
                Actual depth: <span className="font-mono text-muted-foreground">{joist.depth}"</span> · Width: <span className="font-mono text-muted-foreground">{joist.width}"</span>
              </p>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Span (feet)</label>
              <input type="number" min={4} max={30} step={0.5} value={spanFt}
                onChange={e => setSpanFt(Number(e.target.value))}
                className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Pipe / Duct to Run Through</label>
              <div className="grid grid-cols-4 gap-1.5">
                {PIPE_SIZES.map((p, i) => (
                  <button key={i} onClick={() => setPipeIdx(i)}
                    className={`text-xs px-2 py-1.5 rounded border font-mono transition-colors ${
                      i === pipeIdx
                        ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                        : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                    }`}>
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-foreground/60 mt-1">
                Pipe OD: <span className="font-mono text-muted-foreground">{pipe.od}"</span>
              </p>
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Results — {joist.nominal}</h2>

            {/* Pipe clearance check */}
            <div className={`rounded-xl p-4 border ${passMax ? "bg-green-500/10 border-green-500/30" : "bg-red-500/10 border-red-500/30"}`}>
              <p className={`text-sm font-semibold ${passMax ? "text-green-300" : "text-red-300"}`}>
                {pipe.label} pipe through {joist.nominal} joist — {passMax ? "PERMITTED ✓" : "NOT PERMITTED ✗"}
              </p>
              <p className="text-xs text-foreground/60 mt-1">
                Pipe OD: {pipe.od}" · Max allowed hole: {results.maxHoleDia.toFixed(3)}"
                {passMax ? ` · Clearance: ${holeClearanceIn.toFixed(3)}"` : " · Pipe exceeds 1/3 joist depth"}
              </p>
              {!passMax && (
                <p className="text-xs text-orange-300 mt-1">
                  Consider a larger joist, a different route, or structural reinforcement with a header.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StatBox label="Max Hole Diameter"     value={`${results.maxHoleDia.toFixed(3)}"`} sub={`= d/3 = ${joist.depth}"/3`} />
              <StatBox label="Min Edge Distance"     value={`2.000"`}                             sub="top or bottom of joist" />
              <StatBox label="End Zone (each end)"   value={`${results.endZoneFt.toFixed(2)} ft`} sub={`= span/3 = ${spanFt}/3`} />
              <StatBox label="Max End Notch Depth"   value={`${results.endNotchMax.toFixed(3)}"`} sub="= d/4 at end zone only" />
              <StatBox label="Outer Zone Max Notch"  value={`${results.outerNotchMax.toFixed(3)}"`} sub={'= d/6 or 2", whichever smaller'} />
              <StatBox label="Prohibited Zone"       value={`${(spanFt/3).toFixed(2)}–${(2*spanFt/3).toFixed(2)} ft`} sub="middle 1/3 — no notches" highlight />
            </div>
          </div>
        </div>

        {/* Zone diagram (text-based) */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
            Span Zone Map — {spanFt}' Span
          </h2>
          <div className="font-mono text-xs space-y-2">
            <div className="flex">
              <div className="w-1/3 text-center bg-green-500/10 border border-green-500/30 rounded-l-lg py-3">
                <p className="text-green-400 font-semibold">END ZONE</p>
                <p className="text-foreground/60">0 – {results.endZoneFt.toFixed(1)} ft</p>
                <p className="text-muted-foreground">Notch: ≤{results.endNotchMax.toFixed(2)}"</p>
                <p className="text-muted-foreground">Holes: ≤{results.maxHoleDia.toFixed(2)}"</p>
              </div>
              <div className="w-1/3 text-center bg-red-500/10 border-y border-red-500/30 py-3">
                <p className="text-red-400 font-semibold">PROHIBITED</p>
                <p className="text-foreground/60">{results.endZoneFt.toFixed(1)} – {(2*results.endZoneFt).toFixed(1)} ft</p>
                <p className="text-red-300">No notches</p>
                <p className="text-muted-foreground">Holes: ≤{results.maxHoleDia.toFixed(2)}"</p>
              </div>
              <div className="w-1/3 text-center bg-yellow-500/10 border border-yellow-500/30 rounded-r-lg py-3">
                <p className="text-yellow-400 font-semibold">END ZONE</p>
                <p className="text-foreground/60">{(2*results.endZoneFt).toFixed(1)} – {spanFt} ft</p>
                <p className="text-muted-foreground">Notch: ≤{results.endNotchMax.toFixed(2)}"</p>
                <p className="text-muted-foreground">Holes: ≤{results.maxHoleDia.toFixed(2)}"</p>
              </div>
            </div>
            <p className="text-foreground/60 text-xs">
              * Outer zone (between end and middle): max notch = {results.outerNotchMax.toFixed(2)}" — applies to zones between the end zone and prohibited middle zone.
            </p>
          </div>
        </div>

        {/* Quick reference */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
            Max Hole Diameter by Joist Size
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Joist</th>
                  <th className="text-right py-1 pr-4">Actual Depth</th>
                  <th className="text-right py-1 pr-4">Max Hole (d/3)</th>
                  <th className="text-right py-1 pr-4">End Notch (d/4)</th>
                  <th className="text-right py-1">Outer Notch (d/6 or 2")</th>
                </tr>
              </thead>
              <tbody>
                {JOIST_SIZES.map((j, i) => (
                  <tr key={i} className={`border-b border-border/30 hover:bg-white/2 ${i === joistIdx ? "bg-yellow-500/8 text-yellow-200" : "text-muted-foreground"}`}>
                    <td className="py-1.5 pr-4 font-semibold">{j.nominal}</td>
                    <td className="py-1.5 pr-4 text-right">{j.depth}"</td>
                    <td className="py-1.5 pr-4 text-right">{(j.depth/3).toFixed(3)}"</td>
                    <td className="py-1.5 pr-4 text-right">{(j.depth/4).toFixed(3)}"</td>
                    <td className="py-1.5 text-right">{Math.min(j.depth/6, 2).toFixed(3)}"</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> IRC 2021 §R502.8 · IBC §2308.7.11 · AHJ may have stricter local amendments</p>
          <p>Holes must also maintain min 2" from any notch. Reinforcement (blocking, LVL, flitch plates) required when rules cannot be met.</p>
          <p>Always verify with local building official. Structural engineer required for engineered floor systems (I-joists, TJI).</p>
        </div>
      </div>
    </>
  );
}

function StatBox({ label, value, sub, highlight }: { label: string; value: string; sub: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 border ${highlight ? "bg-red-500/10 border-red-500/30" : "bg-background/50 border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-sm font-mono font-semibold ${highlight ? "text-red-300" : "text-foreground"}`}>{value}</p>
      <p className="text-xs text-zinc-500 mt-0.5">{sub}</p>
    </div>
  );
}
