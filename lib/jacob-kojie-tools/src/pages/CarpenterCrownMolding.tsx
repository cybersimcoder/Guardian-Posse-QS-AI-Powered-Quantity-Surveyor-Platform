import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Crown Molding Compound Miter Engine ──────────────────────────────────────
// Formula (flat on saw table method):
//   H = half corner angle (deg)
//   S = spring angle from wall (deg)
//   Miter = atan(sin(S) / tan(H))
//   Bevel = asin(cos(S) × sin(H))
//
// Verified: 38° spring / 90° corner → miter 31.62°, bevel 33.87° ✓
//           45° spring / 90° corner → miter 35.26°, bevel 30.00° ✓

interface MiterResult {
  miter:  number; // degrees — saw miter angle
  bevel:  number; // degrees — saw blade bevel tilt
  method: "flat" | "nested";
  cornerAngle: number;
  springAngle: number;
}

function calcFlatOnTable(cornerDeg: number, springDeg: number): MiterResult {
  const H = (cornerDeg / 2) * Math.PI / 180;
  const S = springDeg * Math.PI / 180;
  const miter = Math.atan(Math.sin(S) / Math.tan(H)) * 180 / Math.PI;
  const bevel = Math.asin(Math.cos(S) * Math.sin(H)) * 180 / Math.PI;
  return { miter, bevel, method: "flat", cornerAngle: cornerDeg, springAngle: springDeg };
}

function calcNested(cornerDeg: number): MiterResult {
  // Nested: crown held at spring angle against fence
  // Miter = half corner angle, bevel = 0°
  const miter = cornerDeg / 2;
  return { miter, bevel: 0, method: "nested", cornerAngle: cornerDeg, springAngle: 0 };
}

const SPRING_PRESETS = [
  { label: "38°",  val: 38,  note: "Most common — 52° ceiling angle" },
  { label: "45°",  val: 45,  note: "Larger profiles" },
  { label: "52°",  val: 52,  note: "Decorative large crown" },
  { label: "Custom", val: -1, note: "" },
];

const CORNER_PRESETS = [
  { label: "90°",  val: 90,  note: "Square room (most common)" },
  { label: "135°", val: 135, note: "Octagon / bay window" },
  { label: "120°", val: 120, note: "Hexagon" },
  { label: "Custom", val: -1, note: "" },
];

function deg(v: number, d = 2) { return `${v.toFixed(d)}°`; }

export default function CarpenterCrownMolding() {
  const [cornerAngle,  setCornerAngle]  = useState(90);
  const [springAngle,  setSpringAngle]  = useState(38);
  const [customCorner, setCustomCorner] = useState(90);
  const [customSpring, setCustomSpring] = useState(38);
  const [cornerPreset, setCornerPreset] = useState<number>(90);
  const [springPreset, setSpringPreset] = useState<number>(38);

  const effectiveCorner = cornerPreset === -1 ? customCorner : cornerPreset;
  const effectiveSpring = springPreset === -1 ? customSpring : springAngle;

  const flat   = useMemo(() => calcFlatOnTable(effectiveCorner, effectiveSpring), [effectiveCorner, effectiveSpring]);
  const nested = useMemo(() => calcNested(effectiveCorner), [effectiveCorner]);

  // Build a matrix of common spring × corner combinations
  const MATRIX_SPRINGS  = [38, 45, 52];
  const MATRIX_CORNERS  = [90, 120, 135];

  return (
    <>
      <SiteMeta
        title="Crown Molding Calculator — Compound Miter & Bevel Angles | Kojie Tools"
        description="Crown molding compound miter and bevel angle calculator. Flat-on-table and nested methods. Any corner angle and spring angle. Licensed carpentry tool."
        slug="carpenter-crown-molding"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpenters</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">Compound Miter Method</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Crown Molding Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Miter and bevel angles for any corner angle and spring angle — flat-on-table and nested saw methods
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Inputs</h2>

            {/* Corner angle */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Wall Corner Angle</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {CORNER_PRESETS.map(p => (
                  <button key={p.val} onClick={() => { setCornerPreset(p.val); if (p.val !== -1) setCornerAngle(p.val); }}
                    className={`text-xs px-3 py-1 rounded border transition-colors ${
                      cornerPreset === p.val
                        ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                        : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                    }`}>
                    {p.label}
                  </button>
                ))}
              </div>
              {cornerPreset === -1 && (
                <input type="number" min={10} max={175} step={0.5} value={customCorner}
                  onChange={e => setCustomCorner(Number(e.target.value))}
                  className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              )}
              <p className="text-xs text-foreground/60 mt-1">
                Angle between two walls: {effectiveCorner}° → half angle: {(effectiveCorner/2).toFixed(1)}°
              </p>
            </div>

            {/* Spring angle */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Crown Spring Angle (from wall)</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SPRING_PRESETS.map(p => (
                  <button key={p.val} onClick={() => { setSpringPreset(p.val); if (p.val !== -1) setSpringAngle(p.val); }}
                    className={`text-xs px-3 py-1 rounded border transition-colors ${
                      springPreset === p.val
                        ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                        : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                    }`}>
                    {p.label}
                  </button>
                ))}
              </div>
              {springPreset === -1 && (
                <input type="number" min={20} max={75} step={0.5} value={customSpring}
                  onChange={e => setCustomSpring(Number(e.target.value))}
                  className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              )}
              {SPRING_PRESETS.find(p => p.val === springPreset)?.note && (
                <p className="text-xs text-foreground/60 mt-1">
                  {SPRING_PRESETS.find(p => p.val === springPreset)?.note} ·
                  Ceiling angle: {(90 - effectiveSpring).toFixed(1)}°
                </p>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Cut Angles</h2>

            {/* Flat on table — primary method */}
            <div className="bg-yellow-500/8 border border-yellow-500/25 rounded-xl p-4">
              <p className="text-xs text-yellow-400 uppercase tracking-widest font-semibold mb-3">
                Method 1 — Crown Flat on Saw Table (compound miter)
              </p>
              <p className="text-xs text-foreground/60 mb-3">
                Lay crown face-up flat on table. Set miter and bevel simultaneously.
                Cut both directions — left and right cope are mirrors of each other.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <BigResult label="Miter Angle" value={deg(flat.miter)} color="text-yellow-300" />
                <BigResult label="Bevel Angle" value={deg(flat.bevel)} color="text-yellow-300" />
              </div>
              <p className="text-xs text-foreground/60 mt-3">
                Miter: swing the saw head {deg(flat.miter)} left or right ·
                Bevel: tilt the blade {deg(flat.bevel)}
              </p>
            </div>

            {/* Nested method */}
            <div className="bg-card border border-border rounded-xl p-4">
              <p className="text-xs text-foreground/60 uppercase tracking-widest font-semibold mb-3">
                Method 2 — Crown Nested (held at spring angle)
              </p>
              <p className="text-xs text-foreground/60 mb-3">
                Stand the crown against the fence at its installed angle. Only works reliably for 90° corners.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <BigResult label="Miter Angle" value={deg(nested.miter)} color="text-muted-foreground" />
                <BigResult label="Bevel Angle" value="0°" color="text-muted-foreground" />
              </div>
            </div>
          </div>
        </div>

        {/* Quick reference matrix */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
            Quick Reference — Flat-on-Table Method
          </h2>
          <p className="text-xs text-foreground/60 mb-4">
            Miter / Bevel combinations for common spring angles and corner angles
          </p>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-6">Spring Angle</th>
                  {MATRIX_CORNERS.map(c => (
                    <th key={c} className="text-center py-1 px-3">{c}° corner</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX_SPRINGS.map(s => (
                  <tr key={s}
                    className={`border-b border-border/30 hover:bg-white/2 ${
                      s === effectiveSpring ? "bg-yellow-500/8 text-yellow-200" : "text-muted-foreground"
                    }`}>
                    <td className="py-2 pr-6 font-semibold">{s}° spring</td>
                    {MATRIX_CORNERS.map(c => {
                      const r = calcFlatOnTable(c, s);
                      return (
                        <td key={c} className={`py-2 px-3 text-center ${
                          c === effectiveCorner && s === effectiveSpring
                            ? "bg-yellow-500/20 text-yellow-200 rounded"
                            : ""
                        }`}>
                          M: {r.miter.toFixed(1)}°<br />
                          B: {r.bevel.toFixed(1)}°
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Formula (flat-on-table):</strong> Miter = atan(sin(S) / tan(H)) · Bevel = asin(cos(S) × sin(H))</p>
          <p>where S = spring angle from wall, H = half the corner angle</p>
          <p>Verified against industry references: 38°/90° → M 31.62° B 33.87° · 45°/90° → M 35.26° B 30.00°</p>
        </div>
      </div>
    </>
  );
}

function BigResult({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-background/50 border border-border/50 rounded-lg px-4 py-3 text-center">
      <p className="text-xs text-foreground/60 mb-1">{label}</p>
      <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
    </div>
  );
}
