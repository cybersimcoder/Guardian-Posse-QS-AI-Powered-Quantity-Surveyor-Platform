import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Rolling Offset Engine ────────────────────────────────────────────────────
// A rolling offset occurs when a pipe must travel in BOTH the vertical (rise)
// AND horizontal (spread/side) directions simultaneously.
//
// True Offset  = √(rise² + spread²)
// Travel       = True Offset / sin(fitting angle)   = T.O. × multiplier
// Run (Advance)= True Offset / tan(fitting angle)   = T.O. × run_multiplier
//
// Multipliers (1/sin):  45° = 1.4142 | 30° = 2.0000 | 22.5° = 2.6131 | 60° = 1.1547

interface FittingDef {
  label:      string;  // e.g. "45° (1/8 Bend)"
  angleDeg:   number;
  travelMult: number;  // 1/sin(angle)
  runMult:    number;  // 1/tan(angle)
}

const FITTINGS: FittingDef[] = [
  { label: "22½° (1/16 Bend)", angleDeg: 22.5,  travelMult: 2.6131, runMult: 2.4142 },
  { label: "30° (1/12 Bend)",  angleDeg: 30,    travelMult: 2.0000, runMult: 1.7321 },
  { label: "45° (1/8 Bend)",   angleDeg: 45,    travelMult: 1.4142, runMult: 1.0000 },
  { label: "60° (1/6 Bend)",   angleDeg: 60,    travelMult: 1.1547, runMult: 0.5774 },
];

interface OffsetResult {
  trueOffset:   number; // inches
  travel:       number; // inches
  run:          number; // inches
  fitting:      FittingDef;
}

function calcRollingOffset(riseIn: number, spreadIn: number, fittingIdx: number): OffsetResult {
  const f = FITTINGS[fittingIdx];
  const trueOffset = Math.sqrt(riseIn * riseIn + spreadIn * spreadIn);
  const travel     = trueOffset * f.travelMult;
  const run        = trueOffset * f.runMult;
  return { trueOffset, travel, run, fitting: f };
}

function fmtIn(v: number, d = 4) { return `${v.toFixed(d)}"` }
function ftIn(v: number) {
  const ft = Math.floor(v / 12);
  const rem = v - ft * 12;
  return ft > 0 ? `${ft}' ${rem.toFixed(4)}"` : `${v.toFixed(4)}"`;
}

export default function PipefitterRollingOffset() {
  const [riseIn,     setRiseIn]     = useState(12);
  const [spreadIn,   setSpreadIn]   = useState(9);
  const [fittingIdx, setFittingIdx] = useState(2); // 45° default

  const results = useMemo(() =>
    FITTINGS.map((_, i) => calcRollingOffset(riseIn, spreadIn, i)),
    [riseIn, spreadIn]);

  const active = results[fittingIdx];

  return (
    <>
      <SiteMeta
        title="Rolling Offset Calculator — Pipefitter Travel & Run | Kojie Tools"
        description="Rolling offset calculator for pipefitters. True offset, travel, and run for 22.5°, 30°, 45°, and 60° fittings. Licensed field-ready pipe fitting tool."
        slug="pipefitter-rolling-offset"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters & Plumbers</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">Field Pipe Layout</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Rolling Offset Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            True offset · travel · run (advance) for rolling offsets — 22½°, 30°, 45°, 60° fittings
          </p>
        </div>

        {/* Explainer */}
        <div className="bg-blue-500/8 border border-blue-500/20 rounded-xl p-4">
          <p className="text-xs text-blue-300 font-semibold uppercase tracking-wider mb-1">What is a rolling offset?</p>
          <p className="text-xs text-foreground/60">
            A rolling offset is used when a pipe must travel in both the vertical (rise) AND horizontal (spread) directions
            at the same time. Standard offset math only works in one plane — a rolling offset requires combining both offsets
            into a single true offset, then applying the fitting multiplier to find travel and run.
          </p>
          <p className="text-xs text-foreground/60 mt-2 font-mono">
            True Offset = √(Rise² + Spread²) &nbsp;·&nbsp; Travel = T.O. × (1/sin θ) &nbsp;·&nbsp; Run = T.O. × (1/tan θ)
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Rise (vertical offset, inches)</label>
              <input type="number" min={0} step={0.125} value={riseIn}
                onChange={e => setRiseIn(Number(e.target.value))}
                className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              <p className="text-xs text-foreground/60 mt-1">Vertical distance the pipe must travel up or down</p>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Spread (horizontal offset, inches)</label>
              <input type="number" min={0} step={0.125} value={spreadIn}
                onChange={e => setSpreadIn(Number(e.target.value))}
                className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              <p className="text-xs text-foreground/60 mt-1">Horizontal distance the pipe must travel left or right</p>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Fitting Angle</label>
              <div className="grid grid-cols-2 gap-2">
                {FITTINGS.map((f, i) => (
                  <button key={i} onClick={() => setFittingIdx(i)}
                    className={`text-xs px-3 py-2 rounded border transition-colors text-left ${
                      i === fittingIdx
                        ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                        : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                    }`}>
                    <span className="font-mono font-semibold">{f.label}</span>
                    <br />
                    <span className="text-foreground/60 text-xs">×{f.travelMult.toFixed(4)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Results — active fitting */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Results — {active.fitting.label}</h2>

            <div className="bg-blue-500/8 border border-blue-500/20 rounded-lg p-3 space-y-1">
              <p className="text-xs font-mono text-blue-300">
                Rise {fmtIn(riseIn, 3)}  ·  Spread {fmtIn(spreadIn, 3)}
              </p>
              <p className="text-xs font-mono text-foreground/60">
                True Offset = √({riseIn.toFixed(3)}² + {spreadIn.toFixed(3)}²) = <span className="text-blue-200">{fmtIn(active.trueOffset)}</span>
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <BigStat label="True Offset"       value={fmtIn(active.trueOffset)} sub={ftIn(active.trueOffset)} />
              <BigStat label="Travel (pipe cut to pipe cut)" value={fmtIn(active.travel)} sub={ftIn(active.travel)} highlight />
              <BigStat label="Run (advance along pipe)" value={fmtIn(active.run)} sub={ftIn(active.run)} />
            </div>

            <p className="text-xs text-zinc-500 pt-1">
              Travel = face-to-face distance of offset pipe between the two fitting centerlines.
              Deduct fitting makeup allowances for your connection type (threaded, grooved, weld).
            </p>
          </div>
        </div>

        {/* All fittings comparison table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            All Fitting Angles — Same Offset
          </h2>
          <p className="text-xs text-foreground/60 mb-3">
            Rise: {fmtIn(riseIn, 3)} · Spread: {fmtIn(spreadIn, 3)} · True Offset: {fmtIn(results[0].trueOffset)}
          </p>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Fitting</th>
                  <th className="text-right py-1 pr-4">Multiplier</th>
                  <th className="text-right py-1 pr-4">Travel</th>
                  <th className="text-right py-1">Run (Advance)</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}
                    className={`border-b border-border/30 hover:bg-white/2 transition-colors ${
                      i === fittingIdx ? "bg-blue-500/10 text-blue-200" : "text-muted-foreground"
                    }`}>
                    <td className="py-2 pr-4 font-semibold">{r.fitting.label}</td>
                    <td className="py-2 pr-4 text-right">×{r.fitting.travelMult.toFixed(4)}</td>
                    <td className="py-2 pr-4 text-right">{ftIn(r.travel)}</td>
                    <td className="py-2 text-right">{ftIn(r.run)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Multiplier reference */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            Rolling Offset Multiplier Reference
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Fitting Angle</th>
                  <th className="text-right py-1 pr-4">Travel Mult (1/sin)</th>
                  <th className="text-right py-1 pr-4">Run Mult (1/tan)</th>
                  <th className="text-right py-1">Typical Use</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { a: 22.5, note: "Long sweeping offset, max clearance" },
                  { a: 30,   note: "Medium offset, common in mechanical rooms" },
                  { a: 45,   note: "Most common — versatile offset" },
                  { a: 60,   note: "Short offset, tight spaces" },
                ].map(({ a, note }) => {
                  const rad = a * Math.PI / 180;
                  return (
                    <tr key={a} className="border-b border-border/30 hover:bg-white/2 text-muted-foreground">
                      <td className="py-1.5 pr-4 font-semibold">{a}°</td>
                      <td className="py-1.5 pr-4 text-right">{(1/Math.sin(rad)).toFixed(4)}</td>
                      <td className="py-1.5 pr-4 text-right">{(1/Math.tan(rad)).toFixed(4)}</td>
                      <td className="py-1.5 text-right text-foreground/60">{note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Method:</strong> True Offset = √(Rise² + Spread²) · Travel = T.O. / sin(θ) · Run = T.O. / tan(θ)</p>
          <p>Deduct fitting end-to-center dimensions and makeup allowances from Travel to get cut pipe length.</p>
          <p>Reference: ASPE Plumbing Engineering Design Handbook · PHCC Pipefitter's Handbook</p>
        </div>
      </div>
    </>
  );
}

function BigStat({ label, value, sub, highlight }: { label: string; value: string; sub: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-4 py-3 border ${highlight ? "bg-blue-500/10 border-blue-500/30" : "bg-background/50 border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-xl font-mono font-bold ${highlight ? "text-blue-200" : "text-foreground"}`}>{value}</p>
      {sub !== value && <p className="text-xs text-foreground/60 font-mono mt-0.5">{sub}</p>}
    </div>
  );
}
