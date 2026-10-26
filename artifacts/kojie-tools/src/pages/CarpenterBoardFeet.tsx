import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Board Feet Engine ────────────────────────────────────────────────────────
// Board foot = (Thickness in × Width in × Length in) / 144
// OR: (Thickness in × Width in × Length ft) / 12

interface BoardResult {
  bfPerPiece:     number;
  bfTotal:        number;
  bfWithWaste:    number;
  totalCost:      number | null;
  linearFt:       number;
  totalLinearFt:  number;
  sqFtFace:       number;
  piecesNeeded:   number;
}

function calcBoard(
  thickIn: number, widthIn: number, lengthFt: number,
  qty: number, wastePct: number, pricePerBf: number | null,
): BoardResult {
  const bfPerPiece    = (thickIn * widthIn * lengthFt) / 12;
  const bfTotal       = bfPerPiece * qty;
  const bfWithWaste   = bfTotal * (1 + wastePct / 100);
  const totalCost     = pricePerBf !== null ? bfWithWaste * pricePerBf : null;
  const linearFt      = lengthFt;
  const totalLinearFt = lengthFt * qty;
  const sqFtFace      = (widthIn / 12) * lengthFt * qty;
  const piecesNeeded  = Math.ceil(qty * (1 + wastePct / 100));

  return { bfPerPiece, bfTotal, bfWithWaste, totalCost, linearFt, totalLinearFt, sqFtFace, piecesNeeded };
}

// Common lumber nominal → actual dimensions
const NOMINAL_SIZES = [
  { label: "1×2",  t: 0.75,  w: 1.5  },
  { label: "1×3",  t: 0.75,  w: 2.5  },
  { label: "1×4",  t: 0.75,  w: 3.5  },
  { label: "1×6",  t: 0.75,  w: 5.5  },
  { label: "1×8",  t: 0.75,  w: 7.25 },
  { label: "1×10", t: 0.75,  w: 9.25 },
  { label: "1×12", t: 0.75,  w: 11.25},
  { label: "2×4",  t: 1.5,   w: 3.5  },
  { label: "2×6",  t: 1.5,   w: 5.5  },
  { label: "2×8",  t: 1.5,   w: 7.25 },
  { label: "2×10", t: 1.5,   w: 9.25 },
  { label: "2×12", t: 1.5,   w: 11.25},
  { label: "4×4",  t: 3.5,   w: 3.5  },
  { label: "4×6",  t: 3.5,   w: 5.5  },
  { label: "Custom", t: -1,  w: -1   },
];

const LENGTHS_FT = [8, 10, 12, 14, 16];

export default function CarpenterBoardFeet() {
  const [thickIn,     setThickIn]     = useState(0.75);
  const [widthIn,     setWidthIn]     = useState(5.5);
  const [lengthFt,    setLengthFt]    = useState(8);
  const [customLen,   setCustomLen]   = useState(8);
  const [lenPreset,   setLenPreset]   = useState<number>(8);
  const [qty,         setQty]         = useState(20);
  const [wastePct,    setWastePct]    = useState(10);
  const [priceStr,    setPriceStr]    = useState("");
  const [nomPreset,   setNomPreset]   = useState("1×6");
  const [customThick, setCustomThick] = useState(0.75);
  const [customWidth, setCustomWidth] = useState(5.5);

  const effectiveLenFt = lenPreset === -1 ? customLen : lenPreset;
  const price = priceStr === "" ? null : parseFloat(priceStr);

  const r = useMemo(() =>
    calcBoard(thickIn, widthIn, effectiveLenFt, qty, wastePct, price),
    [thickIn, widthIn, effectiveLenFt, qty, wastePct, price]);

  function applyNominal(label: string) {
    const s = NOMINAL_SIZES.find(x => x.label === label);
    if (!s) return;
    setNomPreset(label);
    if (s.t !== -1) { setThickIn(s.t); setWidthIn(s.w); }
  }

  function fmt(v: number, d = 2) { return v.toFixed(d); }

  return (
    <>
      <SiteMeta
        title="Board Feet Calculator — Lumber Estimator with Waste | Kojie Tools"
        description="Board feet calculator for lumber estimating. BF per piece, total BF, waste factor, cost estimate. Nominal to actual size chart. Licensed carpentry tool."
        slug="carpenter-board-feet"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpenters</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">Board Measure</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Board Feet Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            BF per piece · total BF · waste factor · cost estimate — nominal and actual lumber sizes
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Inputs</h2>

            {/* Nominal size picker */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Nominal Lumber Size (actual dimensions auto-fill)</label>
              <div className="flex flex-wrap gap-1.5">
                {NOMINAL_SIZES.map(s => (
                  <button key={s.label} onClick={() => applyNominal(s.label)}
                    className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                      nomPreset === s.label
                        ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                        : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                    }`}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {nomPreset === "Custom" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Actual Thickness (in)</label>
                  <input type="number" min={0.125} max={24} step={0.0625} value={customThick}
                    onChange={e => { setCustomThick(Number(e.target.value)); setThickIn(Number(e.target.value)); }}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Actual Width (in)</label>
                  <input type="number" min={0.5} max={48} step={0.0625} value={customWidth}
                    onChange={e => { setCustomWidth(Number(e.target.value)); setWidthIn(Number(e.target.value)); }}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                </div>
              </div>
            ) : (
              <p className="text-xs text-foreground/60">
                Actual dimensions: {thickIn}" thick × {widthIn}" wide
              </p>
            )}

            {/* Length */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Length</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {LENGTHS_FT.map(l => (
                  <button key={l} onClick={() => { setLenPreset(l); setLengthFt(l); }}
                    className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                      lenPreset === l
                        ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                        : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                    }`}>
                    {l}'
                  </button>
                ))}
                <button onClick={() => setLenPreset(-1)}
                  className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                    lenPreset === -1
                      ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                      : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                  }`}>
                  Custom
                </button>
              </div>
              {lenPreset === -1 && (
                <input type="number" min={1} max={40} step={0.5} value={customLen}
                  onChange={e => setCustomLen(Number(e.target.value))}
                  className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              )}
            </div>

            {/* Qty */}
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Quantity (pieces)</label>
              <input type="number" min={1} max={10000} value={qty}
                onChange={e => setQty(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>

            {/* Waste */}
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Waste Factor (%)</label>
              <div className="flex gap-2 items-center">
                <input type="range" min={0} max={30} step={1} value={wastePct}
                  onChange={e => setWastePct(Number(e.target.value))}
                  className="flex-1 accent-yellow-400" />
                <span className="text-sm font-mono w-10 text-right text-yellow-300">{wastePct}%</span>
              </div>
              <p className="text-xs text-foreground/60 mt-1">Typical: 10–15% framing · 15–20% hardwood · 20–25% flooring</p>
            </div>

            {/* Price */}
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Price per Board Foot ($ — optional)</label>
              <input type="number" min={0} step={0.01} placeholder="e.g. 4.50"
                value={priceStr}
                onChange={e => setPriceStr(e.target.value)}
                className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Results</h2>

            {/* Formula callout */}
            <div className="bg-yellow-500/8 border border-yellow-500/20 rounded-lg px-3 py-2">
              <p className="text-xs font-mono text-yellow-300">
                BF = (T" × W" × L') / 12 = ({thickIn}" × {widthIn}" × {effectiveLenFt}') / 12
              </p>
              <p className="text-xs font-mono text-yellow-200 mt-0.5">
                = {fmt(r.bfPerPiece, 4)} BF / piece
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Stat label="BF per Piece"          value={`${fmt(r.bfPerPiece, 3)} BF`} />
              <Stat label="Total BF (no waste)"   value={`${fmt(r.bfTotal, 2)} BF`} />
              <Stat label={`Total BF (+${wastePct}% waste)`} value={`${fmt(r.bfWithWaste, 2)} BF`} big />
              <Stat label={`Pieces to Order`}     value={`${r.piecesNeeded} pcs`} big />
              <Stat label="Linear Feet"           value={`${fmt(r.totalLinearFt, 0)} LF`} />
              <Stat label="Face Area"             value={`${fmt(r.sqFtFace, 1)} ft²`} />
              {r.totalCost !== null && (
                <Stat label="Estimated Cost"      value={`$${r.totalCost.toFixed(2)}`} big />
              )}
            </div>

            <p className="text-xs text-zinc-500 pt-1">
              Board foot = a piece 1" thick × 12" wide × 12" long (144 cubic inches).
              Dimensional lumber is sold by the board foot or lineal foot depending on region and species.
            </p>
          </div>
        </div>

        {/* Nominal to Actual reference */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
            Nominal vs. Actual Lumber Sizes
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-6">Nominal</th>
                  <th className="text-center py-1 px-4">Actual T"</th>
                  <th className="text-center py-1 px-4">Actual W"</th>
                  <th className="text-right py-1">BF/LF (at 1 piece)</th>
                </tr>
              </thead>
              <tbody>
                {NOMINAL_SIZES.filter(s => s.t !== -1).map(s => (
                  <tr key={s.label}
                    className={`border-b border-border/30 hover:bg-white/2 ${
                      s.label === nomPreset ? "bg-yellow-500/8 text-yellow-200" : "text-muted-foreground"
                    }`}>
                    <td className="py-1 pr-6 font-semibold">{s.label}</td>
                    <td className="py-1 px-4 text-center">{s.t}"</td>
                    <td className="py-1 px-4 text-center">{s.w}"</td>
                    <td className="py-1 text-right text-foreground/60">{((s.t * s.w) / 12).toFixed(4)} BF/ft</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Formula:</strong> Board Feet = (Thickness" × Width" × Length') ÷ 12</p>
          <p>Lumber pricing varies by species, grade, and market conditions — contact your local yard for current prices.</p>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className={`bg-background/50 border rounded-lg px-3 py-2 ${big ? "border-yellow-500/30" : "border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`font-mono font-semibold text-foreground ${big ? "text-base text-yellow-200" : "text-sm"}`}>{value}</p>
    </div>
  );
}
