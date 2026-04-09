import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Wood Lathe Speed Calculator (Machine Shop × Carpentry) ──────────────────
// Reference: American Association of Woodturners (AAW) recommended speed chart
// Surface speed (SFPM) = π × D(in) × RPM / 12
// Target SFPM: Roughing 300–600 · Shaping 600–1,200 · Finishing 1,200–2,000
// Safe max RPM ≈ 6,000 / diameter(in) — conservative rule of thumb

interface LatheSpeedRow {
  maxDia:   number; // inches (upper bound of range)
  safeMax:  number;
  roughLow: number;
  roughHi:  number;
  shapeLow: number;
  shapeHi:  number;
  finLow:   number;
  finHi:    number;
}

// AAW Speed Chart (approx)
const SPEED_TABLE: LatheSpeedRow[] = [
  { maxDia:  2, safeMax: 4000, roughLow: 2000, roughHi: 3000, shapeLow: 3000, shapeHi: 4000, finLow: 4000, finHi: 4000 },
  { maxDia:  3, safeMax: 3000, roughLow: 1500, roughHi: 2500, shapeLow: 2500, shapeHi: 3000, finLow: 3000, finHi: 3000 },
  { maxDia:  4, safeMax: 2500, roughLow: 1000, roughHi: 1800, shapeLow: 1800, shapeHi: 2500, finLow: 2500, finHi: 2500 },
  { maxDia:  6, safeMax: 1500, roughLow:  700, roughHi: 1100, shapeLow: 1100, shapeHi: 1500, finLow: 1500, finHi: 1500 },
  { maxDia:  8, safeMax: 1000, roughLow:  500, roughHi:  750, shapeLow:  750, shapeHi: 1000, finLow: 1000, finHi: 1000 },
  { maxDia: 10, safeMax:  800, roughLow:  400, roughHi:  600, shapeLow:  600, shapeHi:  800, finLow:  800, finHi:  800 },
  { maxDia: 12, safeMax:  600, roughLow:  300, roughHi:  450, shapeLow:  450, shapeHi:  600, finLow:  600, finHi:  600 },
  { maxDia: 16, safeMax:  450, roughLow:  200, roughHi:  300, shapeLow:  300, shapeHi:  450, finLow:  450, finHi:  450 },
  { maxDia: 24, safeMax:  350, roughLow:  150, roughHi:  250, shapeLow:  250, shapeHi:  350, finLow:  350, finHi:  350 },
  { maxDia: 999,safeMax:  250, roughLow:  100, roughHi:  200, shapeLow:  200, shapeHi:  250, finLow:  250, finHi:  250 },
];

type Operation = "roughing" | "shaping" | "finishing";
type Mount = "spindle" | "faceplate-bowl" | "faceplate-large";

function getRow(dia: number) {
  return SPEED_TABLE.find(r => dia <= r.maxDia) ?? SPEED_TABLE[SPEED_TABLE.length - 1];
}

function sfpm(dia: number, rpm: number) {
  return Math.PI * dia * rpm / 12;
}

const WOOD_TYPES = [
  { name: "Softwood (pine, cedar, fir)",  speedFactor: 1.0 },
  { name: "Hardwood (oak, maple, cherry)",speedFactor: 0.9 },
  { name: "Figured / burl wood",          speedFactor: 0.7 },
  { name: "Green / wet wood",             speedFactor: 0.75 },
  { name: "Segmented / laminated",        speedFactor: 0.8 },
  { name: "Pen / small turning blanks",   speedFactor: 1.1 },
];

export default function MachinistWoodLathe() {
  const [diaIn,    setDiaIn]    = useState(6);
  const [woodIdx,  setWoodIdx]  = useState(0);
  const [mount,    setMount]    = useState<Mount>("spindle");
  const [op,       setOp]       = useState<Operation>("shaping");

  const row = useMemo(() => getRow(diaIn), [diaIn]);
  const wf  = WOOD_TYPES[woodIdx].speedFactor;
  const mf  = mount === "spindle" ? 1.0 : mount === "faceplate-bowl" ? 0.75 : 0.5;

  function adjRpm(base: number) { return Math.round(base * wf * mf / 50) * 50; }

  const rpmLow = op === "roughing" ? adjRpm(row.roughLow)
               : op === "shaping"  ? adjRpm(row.shapeLow)
               :                     adjRpm(row.finLow);
  const rpmHi  = op === "roughing" ? adjRpm(row.roughHi)
               : op === "shaping"  ? adjRpm(row.shapeHi)
               :                     adjRpm(row.finHi);
  const safeMax = adjRpm(row.safeMax);

  const sfLow = sfpm(diaIn, rpmLow).toFixed(0);
  const sfHi  = sfpm(diaIn, rpmHi).toFixed(0);

  const pct = Math.min(100, (rpmHi / safeMax) * 100);

  return (
    <>
      <SiteMeta
        title="Wood Lathe Speed Calculator — AAW RPM Chart | Kojie Tools"
        description="Wood lathe speed calculator. Safe RPM by workpiece diameter, operation (roughing/shaping/finishing), and wood type. AAW-based speed chart for between-centers and faceplate turning."
        slug="machinist-wood-lathe"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-amber-400 uppercase">Machine Shop</span>
            <span className="text-zinc-500">×</span>
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpentry</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Wood Lathe Speed Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Safe RPM by diameter · operation · wood type · mount — AAW speed chart with SFPM output
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Workpiece Diameter (inches)</label>
              <input type="number" min={0.5} max={40} step={0.5} value={diaIn}
                onChange={e => setDiaIn(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Wood Type</label>
              <div className="space-y-1">
                {WOOD_TYPES.map((w, i) => (
                  <button key={i} onClick={() => setWoodIdx(i)}
                    className={`w-full text-left text-xs px-3 py-1.5 rounded border transition-colors ${
                      i === woodIdx
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    {w.name} <span className="float-right text-foreground/60">×{w.speedFactor.toFixed(2)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Mounting Method</label>
              <div className="space-y-1">
                {([
                  { v: "spindle",        l: "Between-centers / chuck",        m: "1.0×" },
                  { v: "faceplate-bowl", l: "Faceplate / bowl (balanced)",     m: "0.75×" },
                  { v: "faceplate-large",l: "Large faceplate / unbalanced",    m: "0.5×" },
                ] as { v: Mount; l: string; m: string }[]).map(o => (
                  <button key={o.v} onClick={() => setMount(o.v)}
                    className={`w-full text-left text-xs px-3 py-1.5 rounded border transition-colors ${
                      mount === o.v
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    {o.l} <span className="float-right text-foreground/60">{o.m}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Operation</label>
              <div className="flex gap-2">
                {(["roughing", "shaping", "finishing"] as Operation[]).map(o => (
                  <button key={o} onClick={() => setOp(o)}
                    className={`flex-1 text-xs px-2 py-2 rounded border capitalize transition-colors ${
                      o === op
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    {o}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">
              Results — {diaIn}" diameter
            </h2>

            <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl p-5 text-center">
              <p className="text-xs text-foreground/60 mb-1">Recommended RPM Range</p>
              <p className="text-4xl font-bold font-mono text-amber-200">{rpmLow}–{rpmHi}</p>
              <p className="text-xs text-foreground/60 mt-1">RPM · {sfLow}–{sfHi} SFPM</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Safe Maximum</p>
                <p className="text-base font-mono font-semibold text-orange-400">{safeMax} RPM</p>
              </div>
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">6000/D Rule</p>
                <p className="text-base font-mono font-semibold text-muted-foreground">{Math.round(6000/diaIn / 50) * 50} RPM</p>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-foreground/60 mb-1">
                <span>0 RPM</span>
                <span className={pct > 90 ? "text-orange-400" : "text-foreground/60"}>{rpmHi} RPM ({pct.toFixed(0)}% of safe max)</span>
              </div>
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${
                  pct > 90 ? "bg-red-500" : pct > 70 ? "bg-orange-500" : "bg-amber-400"
                }`} style={{ width: `${pct}%` }} />
              </div>
            </div>

            {diaIn >= 12 && (
              <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
                <p className="text-xs text-orange-300 font-semibold">⚠ Large Blank Caution</p>
                <p className="text-xs text-foreground/60 mt-0.5">
                  Blanks over 12" must be balanced before turning. Always start at the lowest lathe speed and step up gradually. Inspect for cracks.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Full AAW speed reference table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400 mb-3">
            AAW Speed Chart — Between-Centers, Balanced Softwood
          </h2>
          <p className="text-xs text-foreground/60 mb-3">Base values before wood-type and mount adjustments. All speeds in RPM.</p>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Diameter</th>
                  <th className="text-right py-1 pr-4">Safe Max</th>
                  <th className="text-right py-1 pr-4">Roughing</th>
                  <th className="text-right py-1 pr-4">Shaping</th>
                  <th className="text-right py-1">Finishing</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { d: "≤2\"",  r: SPEED_TABLE[0] },
                  { d: "3\"",   r: SPEED_TABLE[1] },
                  { d: "4\"",   r: SPEED_TABLE[2] },
                  { d: "6\"",   r: SPEED_TABLE[3] },
                  { d: "8\"",   r: SPEED_TABLE[4] },
                  { d: "10\"",  r: SPEED_TABLE[5] },
                  { d: "12\"",  r: SPEED_TABLE[6] },
                  { d: "16\"",  r: SPEED_TABLE[7] },
                  { d: "24\"",  r: SPEED_TABLE[8] },
                  { d: ">24\"", r: SPEED_TABLE[9] },
                ].map(({ d, r }) => {
                  const myDia = parseFloat(d) || 0;
                  const active = getRow(diaIn) === r;
                  return (
                    <tr key={d} className={`border-b border-border/30 hover:bg-white/2 ${active ? "bg-amber-500/8 text-amber-200" : "text-muted-foreground"}`}>
                      <td className="py-1.5 pr-4 font-semibold">{d}</td>
                      <td className="py-1.5 pr-4 text-right text-orange-400">{r.safeMax.toLocaleString()}</td>
                      <td className="py-1.5 pr-4 text-right">{r.roughLow.toLocaleString()}–{r.roughHi.toLocaleString()}</td>
                      <td className="py-1.5 pr-4 text-right">{r.shapeLow.toLocaleString()}–{r.shapeHi.toLocaleString()}</td>
                      <td className="py-1.5 text-right">{r.finLow.toLocaleString()}+</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> American Association of Woodturners (AAW) recommended speed guidelines</p>
          <p>SFPM = π × D(in) × RPM / 12 · Safe max ≈ 6,000 / D (conservative rule of thumb)</p>
          <p>Faceplate/bowl turning: reduce by 25% for balanced work, 50% for large/unbalanced blanks. Always inspect for checks, cracks, and inclusions before turning.</p>
        </div>
      </div>
    </>
  );
}
