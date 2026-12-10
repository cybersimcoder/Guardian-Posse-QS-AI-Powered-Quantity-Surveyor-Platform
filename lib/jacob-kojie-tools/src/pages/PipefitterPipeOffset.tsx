import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Pipe Offset Calculator ───────────────────────────────────────────────────
// Standard (single-plane) offset: pipe changes direction in one plane only.
// Given: offset distance, fitting angle
// Outputs: travel, run (advance), and set marks from fitting center.
//
// Rolling offset: pipe changes direction in two planes simultaneously.
// Given: rise, spread, fitting angle
// Outputs: true offset, travel, run.
//
// All formulas are exact trigonometric — no approximations.

interface FittingDef {
  label:      string;
  angleDeg:   number;
  travelMult: number;  // 1/sin(θ)
  runMult:    number;  // 1/tan(θ)
}

const FITTINGS: FittingDef[] = [
  { label: "22½°",  angleDeg: 22.5, travelMult: 2.6131, runMult: 2.4142 },
  { label: "30°",   angleDeg: 30,   travelMult: 2.0000, runMult: 1.7321 },
  { label: "45°",   angleDeg: 45,   travelMult: 1.4142, runMult: 1.0000 },
  { label: "60°",   angleDeg: 60,   travelMult: 1.1547, runMult: 0.5774 },
  { label: "72°",   angleDeg: 72,   travelMult: 1.0514, runMult: 0.3249 },
];

type Mode = "standard" | "rolling";

interface OffsetResult {
  mode:         Mode;
  trueOffset:   number;
  travel:       number;
  run:          number;
  fitting:      FittingDef;
  // for parallel offset
  parallelShift?: number;  // same as offset in standard mode
}

function calcStandard(offsetIn: number, f: FittingDef): OffsetResult {
  const travel = offsetIn * f.travelMult;
  const run    = offsetIn * f.runMult;
  return { mode: "standard", trueOffset: offsetIn, travel, run, fitting: f };
}

function calcRolling(riseIn: number, spreadIn: number, f: FittingDef): OffsetResult {
  const trueOffset = Math.sqrt(riseIn * riseIn + spreadIn * spreadIn);
  const travel     = trueOffset * f.travelMult;
  const run        = trueOffset * f.runMult;
  return { mode: "rolling", trueOffset, travel, run, fitting: f };
}

function fmtIn(v: number, d = 4) { return `${v.toFixed(d)}"` }
function ftIn(v: number) {
  const ft = Math.floor(v / 12);
  const rem = v - ft * 12;
  return ft > 0 ? `${ft}' ${rem.toFixed(4)}"` : `${v.toFixed(4)}"`;
}

export default function PipefitterPipeOffset() {
  const [mode,        setMode]        = useState<Mode>("standard");
  const [offsetIn,    setOffsetIn]    = useState(12);
  const [riseIn,      setRiseIn]      = useState(12);
  const [spreadIn,    setSpreadIn]    = useState(9);
  const [fittingIdx,  setFittingIdx]  = useState(2); // 45° default

  const results = useMemo(() =>
    FITTINGS.map((f, i) =>
      mode === "standard"
        ? calcStandard(offsetIn, f)
        : calcRolling(riseIn, spreadIn, f)
    ),
    [mode, offsetIn, riseIn, spreadIn]);

  const active = results[fittingIdx];

  return (
    <>
      <SiteMeta
        title="Pipe Offset Calculator — Standard & Parallel Offsets | Kojie Tools"
        description="Pipe offset calculator for pipefitters. Standard single-plane offset travel and run for 22.5°, 30°, 45°, and 60° fittings. Parallel and rolling offset modes."
        slug="pipefitter-pipe-offset"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters & Plumbers</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">Field Layout</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Pipe Offset Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Standard offset (one plane) and rolling offset (two planes) — travel, run, and advance for any fitting angle
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Inputs</h2>

            {/* Mode toggle */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Offset Type</label>
              <div className="flex gap-2">
                {(["standard", "rolling"] as Mode[]).map(m => (
                  <button key={m} onClick={() => setMode(m)}
                    className={`text-xs px-4 py-2 rounded border transition-colors flex-1 ${
                      m === mode
                        ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                        : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                    }`}>
                    {m === "standard" ? "Standard (1 plane)" : "Rolling (2 planes)"}
                  </button>
                ))}
              </div>
            </div>

            {mode === "standard" ? (
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Offset Distance (inches)</label>
                <input type="number" min={0} step={0.125} value={offsetIn}
                  onChange={e => setOffsetIn(Number(e.target.value))}
                  className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <p className="text-xs text-foreground/60 mt-1">
                  Distance pipe must move perpendicular to its current direction
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Rise — vertical offset (inches)</label>
                  <input type="number" min={0} step={0.125} value={riseIn}
                    onChange={e => setRiseIn(Number(e.target.value))}
                    className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Spread — horizontal offset (inches)</label>
                  <input type="number" min={0} step={0.125} value={spreadIn}
                    onChange={e => setSpreadIn(Number(e.target.value))}
                    className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                </div>
              </>
            )}

            {/* Fitting angle */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Fitting Angle</label>
              <div className="grid grid-cols-3 gap-2">
                {FITTINGS.map((f, i) => (
                  <button key={i} onClick={() => setFittingIdx(i)}
                    className={`text-xs px-3 py-2 rounded border transition-colors ${
                      i === fittingIdx
                        ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                        : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                    }`}>
                    <span className="font-mono font-semibold">{f.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">
              Results — {active.fitting.label} {mode === "standard" ? "Offset" : "Rolling Offset"}
            </h2>

            {mode === "rolling" && (
              <div className="bg-blue-500/8 border border-blue-500/20 rounded-lg p-3">
                <p className="text-xs font-mono text-foreground/60">
                  True Offset = √({riseIn}² + {spreadIn}²) = <span className="text-blue-300">{fmtIn(active.trueOffset)}</span>
                </p>
              </div>
            )}

            <div className="space-y-3">
              {mode === "rolling" && (
                <BigStat label="True Offset"  value={fmtIn(active.trueOffset)} sub={ftIn(active.trueOffset)} />
              )}
              <BigStat label="Travel (face-to-face pipe length)"    value={fmtIn(active.travel)} sub={ftIn(active.travel)} highlight />
              <BigStat label="Run (advance along main)"  value={fmtIn(active.run)} sub={ftIn(active.run)} />
            </div>

            <div className="bg-zinc-800/30 border border-border rounded-lg p-3 text-xs text-foreground/60 space-y-0.5">
              <p className="font-mono">Offset: {mode === "standard" ? fmtIn(offsetIn) : fmtIn(active.trueOffset)}</p>
              <p className="font-mono">Travel = Offset × {active.fitting.travelMult.toFixed(4)} = {fmtIn(active.travel)}</p>
              <p className="font-mono">Run    = Offset × {active.fitting.runMult.toFixed(4)} = {fmtIn(active.run)}</p>
            </div>
          </div>
        </div>

        {/* All angles comparison */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            All Fitting Angles — {mode === "standard"
              ? `${fmtIn(offsetIn, 2)} Offset`
              : `Rise ${fmtIn(riseIn, 2)} · Spread ${fmtIn(spreadIn, 2)}`}
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Angle</th>
                  <th className="text-right py-1 pr-4">Travel Mult</th>
                  <th className="text-right py-1 pr-4">Travel</th>
                  <th className="text-right py-1">Run (Advance)</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}
                    className={`border-b border-border/30 hover:bg-white/2 ${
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

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Standard offset:</strong> Travel = Offset / sin(θ) · Run = Offset / tan(θ)</p>
          <p><strong className="text-foreground/60">Rolling offset:</strong> True Offset = √(Rise² + Spread²) · then apply same multipliers</p>
          <p>Travel is face-to-face pipe length between fitting centers — deduct fitting makeup allowances for cut pipe length.</p>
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
