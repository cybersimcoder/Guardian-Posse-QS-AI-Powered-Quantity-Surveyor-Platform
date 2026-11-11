import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Pipe Slope / Grade Engine ─────────────────────────────────────────────────
// For gravity drainage (DWV) systems per IPC 2021 §708.1 / IRC P3005.4
//
// Minimum slopes:
//   Pipe ≤ 3" diameter: 1/4" per foot (2.083%)
//   Pipe ≥ 4" diameter: 1/8" per foot (1.042%)
//
// Maximum slope (to avoid solids stranding): 45° (pipe going vertical)
// Self-cleaning velocity: 2.0 ft/s minimum (Manning's n = 0.013 for PVC/ABS)

interface SlopeResult {
  slopeInPerFt:       number;
  slopePct:           number;
  slopeRatio:         string;  // 1:X
  totalDropIn:        number;
  totalDropFt:        number;
  minSlopeInPerFt:    number;
  minDropIn:          number;
  meetsMin:           boolean;
  velocity:           number | null; // ft/s at half-full (Manning's, if dia given)
  selfCleaningOk:     boolean | null;
}

// Manning's velocity for circular pipe at half-full flow: V = (1.486/n) × R^(2/3) × S^(1/2)
// For half-full circular pipe: hydraulic radius R = D/4
// Using n = 0.013 (PVC/ABS/cast iron)
function manningsHalfFull(diaDin: number, slopePct: number): number {
  const n = 0.013;
  const R = (diaDin / 12) / 4; // ft, R = D/4 for half-full
  const S = slopePct / 100;
  return (1.486 / n) * Math.pow(R, 2/3) * Math.sqrt(S);
}

function calcSlope(
  lengthFt: number,
  slopeIn: number, // inches per foot
  diaDin: number | null,
): SlopeResult {
  const slopeInPerFt  = slopeIn;
  const slopePct      = (slopeIn / 12) * 100;
  const ratio         = slopeIn > 0 ? `1:${(12 / slopeIn).toFixed(1)}` : "—";
  const totalDropIn   = slopeIn * lengthFt;
  const totalDropFt   = totalDropIn / 12;

  const minSlope      = diaDin !== null && diaDin >= 4 ? 0.125 : 0.25;
  const minDropIn     = minSlope * lengthFt;
  const meetsMin      = slopeIn >= minSlope;

  const velocity      = diaDin !== null && diaDin > 0 ? manningsHalfFull(diaDin, slopePct) : null;
  const selfCleaningOk = velocity !== null ? velocity >= 2.0 : null;

  return {
    slopeInPerFt, slopePct, slopeRatio: ratio,
    totalDropIn, totalDropFt,
    minSlopeInPerFt: minSlope, minDropIn, meetsMin,
    velocity, selfCleaningOk,
  };
}

function ftIn(v: number) {
  const ft  = Math.floor(v / 12);
  const rem = v - ft * 12;
  return ft > 0 ? `${ft}' ${rem.toFixed(4)}"` : `${v.toFixed(4)}"`;
}

const DIA_SIZES = [1.5, 2, 3, 4, 6, 8, 10, 12];
const SLOPE_PRESETS = [
  { label: "1/16\"/ft", val: 0.0625 },
  { label: "1/8\"/ft",  val: 0.125  },
  { label: "1/4\"/ft",  val: 0.25   },
  { label: "1/2\"/ft",  val: 0.5    },
  { label: "1\"/ft",    val: 1.0    },
  { label: "Custom",    val: -1     },
];

export default function PipefitterPipeSlope() {
  const [lengthFt,     setLengthFt]     = useState(20);
  const [slopePreset,  setSlopePreset]  = useState(0.25);
  const [customSlope,  setCustomSlope]  = useState(0.25);
  const [diaPreset,    setDiaPreset]    = useState<number | null>(4);
  const [checkVelocity, setCheckVelocity] = useState(true);

  const effectiveSlope = slopePreset === -1 ? customSlope : slopePreset;
  const r = useMemo(() =>
    calcSlope(lengthFt, effectiveSlope, checkVelocity ? diaPreset : null),
    [lengthFt, effectiveSlope, diaPreset, checkVelocity]);

  const badgeCls = (ok: boolean | null) =>
    ok === null ? "bg-zinc-700/60 text-muted-foreground border-zinc-600" :
    ok ? "bg-green-500/15 text-green-400 border-green-500/30" :
         "bg-red-500/15 text-red-400 border-red-500/30";

  return (
    <>
      <SiteMeta
        title="Pipe Slope Calculator — DWV Drain Line Grade | Kojie Tools"
        description="Pipe slope and grade calculator for drain and DWV systems. Total drop, slope in/ft, percent grade, IPC minimum slope check, Manning's velocity. Licensed plumbing tool."
        slug="pipefitter-pipe-slope"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters & Plumbers</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">IPC 2021 §708</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Pipe Slope / Grade Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Total drop · slope % · slope ratio · IPC minimum slope check · Manning's half-full velocity for DWV systems
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Pipe Run Length (ft)</label>
              <input type="number" min={1} max={500} step={1} value={lengthFt}
                onChange={e => setLengthFt(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Slope</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SLOPE_PRESETS.map(p => (
                  <button key={p.val} onClick={() => setSlopePreset(p.val)}
                    className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                      slopePreset === p.val
                        ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                        : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                    }`}>
                    {p.label}
                  </button>
                ))}
              </div>
              {slopePreset === -1 && (
                <div className="flex items-center gap-2">
                  <input type="number" min={0.001} max={12} step={0.0625} value={customSlope}
                    onChange={e => setCustomSlope(Number(e.target.value))}
                    className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                  <span className="text-xs text-foreground/60">inches per foot</span>
                </div>
              )}
            </div>

            {/* Velocity check */}
            <div className="flex items-center gap-2">
              <input type="checkbox" id="velCheck" checked={checkVelocity}
                onChange={e => setCheckVelocity(e.target.checked)}
                className="rounded border-border" />
              <label htmlFor="velCheck" className="text-xs text-muted-foreground cursor-pointer">
                Check self-cleaning velocity (Manning's)
              </label>
            </div>
            {checkVelocity && (
              <div>
                <label className="block text-xs text-muted-foreground mb-2">Pipe Diameter (in)</label>
                <div className="flex flex-wrap gap-1.5">
                  {DIA_SIZES.map(d => (
                    <button key={d} onClick={() => setDiaPreset(d)}
                      className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                        diaPreset === d
                          ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                          : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                      }`}>
                      {d}"
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <Stat label="Slope"        value={`${effectiveSlope.toFixed(4)}" / ft`} />
              <Stat label="Grade"        value={`${r.slopePct.toFixed(3)}%`} />
              <Stat label="Slope Ratio"  value={r.slopeRatio} />
              <Stat label="Run Length"   value={`${lengthFt} ft`} />
              <Stat label="Total Drop"   value={ftIn(r.totalDropIn)} big />
              <Stat label="Drop (decimal in)" value={`${r.totalDropIn.toFixed(4)}"`} />
            </div>

            {/* IPC Code compliance */}
            <div className="border border-border rounded-lg p-3 space-y-2">
              <p className="text-xs text-foreground/60 uppercase tracking-wider">IPC 2021 §708.1 Code Check</p>
              <div className="flex flex-wrap gap-2">
                <span className={`text-xs px-3 py-1 rounded-full border font-mono ${badgeCls(r.meetsMin)}`}>
                  Min slope {r.minSlopeInPerFt === 0.25 ? '1/4"/ft' : '1/8"/ft'} (≤3" / ≥4" pipe) — {r.meetsMin ? "PASS ✓" : "FAIL ✗"}
                </span>
                {r.selfCleaningOk !== null && (
                  <span className={`text-xs px-3 py-1 rounded-full border font-mono ${badgeCls(r.selfCleaningOk)}`}>
                    Self-cleaning ≥ 2.0 ft/s — {r.velocity?.toFixed(2)} ft/s {r.selfCleaningOk ? "✓" : "✗"}
                  </span>
                )}
              </div>
              {!r.meetsMin && (
                <p className="text-xs text-red-400">
                  Min drop for this run: {r.minDropIn.toFixed(3)}" — current {r.totalDropIn.toFixed(3)}"
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Slope quick reference */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            Total Drop for {lengthFt}-ft Run — All Standard Slopes
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Slope</th>
                  <th className="text-right py-1 pr-4">Grade %</th>
                  <th className="text-right py-1 pr-4">Total Drop</th>
                  {checkVelocity && diaPreset !== null && (
                    <th className="text-right py-1">Velocity (half-full)</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {SLOPE_PRESETS.filter(p => p.val !== -1).map(p => {
                  const drop = p.val * lengthFt;
                  const pct  = (p.val / 12) * 100;
                  const vel  = checkVelocity && diaPreset !== null
                    ? manningsHalfFull(diaPreset, pct)
                    : null;
                  const isActive = Math.abs(p.val - effectiveSlope) < 0.001;
                  return (
                    <tr key={p.val}
                      className={`border-b border-border/30 hover:bg-white/2 ${
                        isActive ? "bg-blue-500/10 text-blue-200" : "text-muted-foreground"
                      }`}>
                      <td className="py-1.5 pr-4 font-semibold">{p.label}</td>
                      <td className="py-1.5 pr-4 text-right">{pct.toFixed(3)}%</td>
                      <td className="py-1.5 pr-4 text-right">{ftIn(drop)}</td>
                      {vel !== null && (
                        <td className={`py-1.5 text-right ${vel >= 2 ? "text-green-400" : "text-red-400"}`}>
                          {vel.toFixed(2)} ft/s
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Code reference:</strong> IPC 2021 §708.1 · IRC 2021 §P3005.4</p>
          <p>Minimum slope: 1/4"/ft for pipe ≤3" · 1/8"/ft for pipe ≥4" · Exceptions apply for building sewers with specific velocities per IPC §708.1 exception</p>
          <p>Manning's equation: V = (1.486/n) × R^(2/3) × S^(1/2) · n=0.013 (PVC/ABS/cast iron) · Half-full hydraulic radius R = D/4</p>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className={`bg-background/50 border rounded-lg px-3 py-2 ${big ? "border-blue-500/30" : "border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`font-mono font-semibold text-foreground ${big ? "text-base text-blue-200" : "text-sm"}`}>{value}</p>
    </div>
  );
}
