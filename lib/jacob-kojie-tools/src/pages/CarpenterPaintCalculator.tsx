import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Paint & Primer Calculator (Carpentry / Construction) ─────────────────────
// Coverage by product type (sq ft / gallon):
//   Interior latex (standard):     400 sq ft/gal (smooth), 350 (texture)
//   Interior latex (premium):      350 sq ft/gal
//   Exterior paint:                 350 sq ft/gal
//   Kilz Original (oil-based):     300 sq ft/gal
//   Kilz Premium (water-based):    300 sq ft/gal
//   Kilz 2 Latex:                  300 sq ft/gal
//   Zinsser BIN Shellac Primer:    100 sq ft/qt = 400 sq ft/gal
//   Rust-Oleum Primer:             100 sq ft/qt
// Typical door: 20 sq ft (deduct one side) · Window: 12 sq ft

interface Product {
  name:       string;
  type:       "primer" | "paint";
  coverageSF: number;  // sq ft per gallon
  notes:      string;
}

const PRODUCTS: Product[] = [
  { name: "Interior Latex (flat/eggshell/satin)", type: "paint",  coverageSF: 400, notes: "Smooth walls. 350 for textured surfaces." },
  { name: "Interior Semi-Gloss / Gloss",          type: "paint",  coverageSF: 350, notes: "Trim, doors, cabinets. Higher sheen = less coverage." },
  { name: "Exterior Paint (latex)",                type: "paint",  coverageSF: 350, notes: "Siding, trim. Rough surfaces reduce coverage 20–30%." },
  { name: "Exterior Paint (oil-based)",            type: "paint",  coverageSF: 300, notes: "Longer dry time. Better adhesion on weathered wood." },
  { name: "Ceiling Paint",                         type: "paint",  coverageSF: 400, notes: "High-hide formula. Usually 1 coat sufficient over primer." },
  { name: "Drywall Primer (PVA)",                  type: "primer", coverageSF: 350, notes: "New drywall only. Seals paper face, reduces paint absorption." },
  { name: "Kilz Original (oil-based primer)",      type: "primer", coverageSF: 300, notes: "Best stain blocking — smoke, water stains, nicotine." },
  { name: "Kilz Premium (water-based)",            type: "primer", coverageSF: 300, notes: "Water stains, mild smoke. Faster dry, easier cleanup." },
  { name: "Kilz 2 Latex Primer",                   type: "primer", coverageSF: 300, notes: "General purpose. Interior/exterior. Good adhesion." },
  { name: "Kilz Restoration (Max)",                type: "primer", coverageSF: 300, notes: "Heavy stains, severe smoke, pet odors. Maximum hide." },
  { name: "Zinsser BIN Shellac Primer",            type: "primer", coverageSF: 100, notes: "Best adhesion on glossy surfaces. Pet/smoke/fire stains." },
  { name: "Zinsser Bulls Eye 1-2-3",               type: "primer", coverageSF: 350, notes: "Water-based. All surfaces. Good mold resistance." },
  { name: "Rust-Oleum Primer",                     type: "primer", coverageSF: 300, notes: "Metal, wood, masonry. Excellent rust inhibitor." },
];

interface Wall {
  id:     number;
  label:  string;
  length: number;
  height: number;
}

let wallId = 1;

interface Opening {
  type:    "door" | "window" | "garage";
  count:   number;
  sqFtEa:  number;
}

const OPENING_DEFAULTS: Opening[] = [
  { type: "door",    count: 0, sqFtEa: 20  },
  { type: "window",  count: 0, sqFtEa: 12  },
  { type: "garage",  count: 0, sqFtEa: 80  },
];

function gallonsNeeded(areaSF: number, coverage: number, coats: number, wasteFactor: number): number {
  return (areaSF * coats) / coverage * wasteFactor;
}

function containerSplit(gallons: number): { gallons: number; quarts: number } {
  const g = Math.floor(gallons);
  const q = Math.ceil((gallons - g) * 4);
  return { gallons: g, quarts: Math.min(q, 3) }; // at most 3 additional quarts before another gallon
}

export default function CarpenterPaintCalculator() {
  const [walls,      setWalls]     = useState<Wall[]>([
    { id: wallId++, label: "Wall 1 (North)", length: 14, height: 9 },
    { id: wallId++, label: "Wall 2 (East)",  length: 12, height: 9 },
    { id: wallId++, label: "Wall 3 (South)", length: 14, height: 9 },
    { id: wallId++, label: "Wall 4 (West)",  length: 12, height: 9 },
  ]);
  const [ceiling,    setCeiling]   = useState(false);
  const [ceilL,      setCeilL]     = useState(14);
  const [ceilW,      setCeilW]     = useState(12);
  const [openings,   setOpenings]  = useState<Opening[]>(OPENING_DEFAULTS.map(o => ({ ...o })));
  const [paintIdx,   setPaintIdx]  = useState(0);
  const [primerIdx,  setPrimerIdx] = useState(6); // Kilz Original default
  const [paintCoats, setPaintCoats]= useState(2);
  const [primerCoats,setPrimerCoats]=useState(1);
  const [needsPrimer,setNeedsPrimer]=useState(true);
  const [wastePct,   setWastePct]  = useState(10); // 10% waste

  const wallArea = useMemo(() =>
    walls.reduce((s, w) => s + w.length * w.height, 0)
  , [walls]);

  const openingArea = useMemo(() =>
    openings.reduce((s, o) => s + o.count * o.sqFtEa, 0)
  , [openings]);

  const ceilingArea = ceiling ? ceilL * ceilW : 0;
  const netArea = wallArea + ceilingArea - openingArea;

  const wasteFactor = 1 + wastePct / 100;
  const paint       = PRODUCTS[paintIdx];
  const primer      = PRODUCTS[primerIdx];

  const paintGal    = gallonsNeeded(netArea, paint.coverageSF, paintCoats, wasteFactor);
  const primerGal   = needsPrimer ? gallonsNeeded(netArea, primer.coverageSF, primerCoats, wasteFactor) : 0;
  const totalGal    = paintGal + primerGal;

  const paintSplit  = containerSplit(paintGal);
  const primerSplit = containerSplit(primerGal);

  function updateWall(id: number, field: keyof Wall, val: string | number) {
    setWalls(prev => prev.map(w => w.id === id ? { ...w, [field]: val } : w));
  }
  function addWall() {
    setWalls(prev => [...prev, { id: wallId++, label: `Surface ${prev.length + 1}`, length: 12, height: 9 }]);
  }
  function removeWall(id: number) {
    setWalls(prev => prev.filter(w => w.id !== id));
  }
  function updateOpening(type: Opening["type"], count: number) {
    setOpenings(prev => prev.map(o => o.type === type ? { ...o, count } : o));
  }

  return (
    <>
      <SiteMeta
        title="Paint Calculator — Gallons of Paint or Kilz Needed | Kojie Tools"
        description="Paint and primer calculator. Gallons of construction-grade latex paint or Kilz primer needed from room measurements. Wall area, openings, number of coats, waste factor. Licensed contractor paint estimator."
        slug="carpenter-paint-calculator"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpentry & Construction</span>
          <h1 className="text-3xl font-bold font-display mt-2">Paint & Primer Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Gallons of paint and Kilz primer from room measurements · waste factor · container split
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Surfaces */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Surfaces to Paint</h2>

            <div className="space-y-2">
              {walls.map(w => (
                <div key={w.id} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-end">
                  <div>
                    <input type="text" value={w.label} onChange={e => updateWall(w.id, "label", e.target.value)}
                      className="w-full bg-background border border-border rounded px-2 py-1 text-xs text-muted-foreground" />
                  </div>
                  <div>
                    <label className="block text-[13px] text-foreground/60 mb-0.5">Length</label>
                    <input type="number" min={0.5} step={0.5} value={w.length}
                      onChange={e => updateWall(w.id, "length", Number(e.target.value))}
                      className="w-16 bg-background border border-border rounded px-1.5 py-1 text-xs text-right" />
                  </div>
                  <div>
                    <label className="block text-[13px] text-foreground/60 mb-0.5">Height</label>
                    <input type="number" min={0.5} step={0.5} value={w.height}
                      onChange={e => updateWall(w.id, "height", Number(e.target.value))}
                      className="w-16 bg-background border border-border rounded px-1.5 py-1 text-xs text-right" />
                  </div>
                  <div className="pt-4">
                    {walls.length > 1 && (
                      <button onClick={() => removeWall(w.id)} className="text-xs text-red-400 border border-red-500/30 rounded px-2 py-1">✕</button>
                    )}
                  </div>
                </div>
              ))}
              <button onClick={addWall} className="text-xs text-yellow-400 border border-yellow-500/30 rounded px-3 py-1.5">
                + Add wall / surface
              </button>
            </div>

            <div className="border-t border-border pt-3">
              <div className="flex items-center gap-2">
                <input type="checkbox" id="ceilCheck" checked={ceiling} onChange={e => setCeiling(e.target.checked)}
                  className="accent-yellow-400" />
                <label htmlFor="ceilCheck" className="text-xs text-muted-foreground cursor-pointer">Include ceiling</label>
              </div>
              {ceiling && (
                <div className="flex gap-3 mt-2">
                  <div>
                    <label className="block text-xs text-foreground/60 mb-0.5">Length (ft)</label>
                    <input type="number" min={1} step={0.5} value={ceilL} onChange={e => setCeilL(Number(e.target.value))}
                      className="w-20 bg-background border border-border rounded px-2 py-1 text-xs text-right" />
                  </div>
                  <div>
                    <label className="block text-xs text-foreground/60 mb-0.5">Width (ft)</label>
                    <input type="number" min={1} step={0.5} value={ceilW} onChange={e => setCeilW(Number(e.target.value))}
                      className="w-20 bg-background border border-border rounded px-2 py-1 text-xs text-right" />
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <p className="text-xs text-muted-foreground mb-2">Deduct Openings</p>
              <div className="space-y-2">
                {openings.map(o => (
                  <div key={o.type} className="flex items-center gap-3">
                    <span className="text-xs text-foreground/60 w-28 capitalize">{o.type === "garage" ? "Garage door" : o.type}</span>
                    <input type="number" min={0} max={20} value={o.count}
                      onChange={e => updateOpening(o.type, Number(e.target.value))}
                      className="w-16 bg-background border border-border rounded px-2 py-1 text-xs text-right" />
                    <span className="text-xs text-foreground/60">× {o.sqFtEa} ft² each</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-border pt-3 grid grid-cols-2 gap-3">
              <div className="text-xs bg-yellow-500/8 border border-yellow-500/20 rounded-lg p-2">
                <p className="text-foreground/60">Wall area</p>
                <p className="font-mono text-yellow-300">{wallArea.toLocaleString()} ft²</p>
              </div>
              <div className="text-xs bg-background/50 border border-border/50 rounded-lg p-2">
                <p className="text-foreground/60">Net paintable area</p>
                <p className="font-mono text-foreground">{netArea.toLocaleString()} ft²</p>
              </div>
            </div>
          </div>

          {/* Product & results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Product & Results</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Finish Paint</label>
              <select value={paintIdx} onChange={e => setPaintIdx(Number(e.target.value))}
                className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs">
                {PRODUCTS.filter(p => p.type === "paint").map((p, i) => (
                  <option key={i} value={PRODUCTS.indexOf(p)}>{p.name} ({p.coverageSF} ft²/gal)</option>
                ))}
              </select>
              <p className="text-xs text-foreground/60 mt-0.5">{paint.notes}</p>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Number of Paint Coats</label>
              <div className="flex gap-2">
                {[1,2,3].map(n => (
                  <button key={n} onClick={() => setPaintCoats(n)}
                    className={`flex-1 text-sm py-1.5 rounded border font-mono transition-colors ${
                      n === paintCoats ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300" : "bg-background border-border text-foreground/60"
                    }`}>{n}</button>
                ))}
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <div className="flex items-center gap-2 mb-2">
                <input type="checkbox" id="primerCheck" checked={needsPrimer} onChange={e => setNeedsPrimer(e.target.checked)}
                  className="accent-yellow-400" />
                <label htmlFor="primerCheck" className="text-xs text-muted-foreground cursor-pointer">Add primer / Kilz coat</label>
              </div>
              {needsPrimer && (
                <>
                  <select value={primerIdx} onChange={e => setPrimerIdx(Number(e.target.value))}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs mb-1">
                    {PRODUCTS.filter(p => p.type === "primer").map((p, i) => (
                      <option key={i} value={PRODUCTS.indexOf(p)}>{p.name} ({p.coverageSF} ft²/gal)</option>
                    ))}
                  </select>
                  <p className="text-xs text-foreground/60 mb-2">{primer.notes}</p>
                  <div className="flex gap-2">
                    <span className="text-xs text-foreground/60 self-center">Primer coats:</span>
                    {[1,2].map(n => (
                      <button key={n} onClick={() => setPrimerCoats(n)}
                        className={`text-sm px-4 py-1.5 rounded border font-mono transition-colors ${
                          n === primerCoats ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300" : "bg-background border-border text-foreground/60"
                        }`}>{n}</button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <label className="block text-xs text-muted-foreground mb-1">Waste / Loss Factor</label>
              <div className="flex gap-2">
                {[5, 10, 15, 20].map(w => (
                  <button key={w} onClick={() => setWastePct(w)}
                    className={`text-xs px-3 py-1.5 rounded border transition-colors ${
                      w === wastePct ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300" : "bg-background border-border text-foreground/60"
                    }`}>{w}%</button>
                ))}
              </div>
            </div>

            {/* Results */}
            <div className="bg-yellow-500/8 border border-yellow-500/20 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <ResultRow label="Paint needed" gallons={paintGal} split={paintSplit} color="text-yellow-200" />
                {needsPrimer && <ResultRow label="Primer needed" gallons={primerGal} split={primerSplit} color="text-yellow-300" />}
              </div>
              <div className="border-t border-yellow-500/20 pt-2">
                <p className="text-xs text-foreground/60">Total product</p>
                <p className="text-2xl font-bold font-mono text-yellow-100">{totalGal.toFixed(2)} gal</p>
                <p className="text-xs text-foreground/60 mt-0.5">
                  {needsPrimer
                    ? `${primerGal.toFixed(2)} gal primer + ${paintGal.toFixed(2)} gal paint`
                    : `${paintGal.toFixed(2)} gal finish paint · ${paintCoats} coat(s)`
                  }
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Coverage reference */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
            Product Coverage Reference
          </h2>
          <div className="grid md:grid-cols-2 gap-3">
            {[
              { cat: "FINISH PAINTS",  items: PRODUCTS.filter(p => p.type === "paint")  },
              { cat: "PRIMERS / KILZ", items: PRODUCTS.filter(p => p.type === "primer") },
            ].map(({ cat, items }) => (
              <div key={cat}>
                <p className="text-xs text-foreground/60 font-semibold mb-2">{cat}</p>
                <table className="text-xs font-mono w-full">
                  <tbody>
                    {items.map((p, i) => (
                      <tr key={i} className={`border-b border-border/30 ${PRODUCTS.indexOf(p) === paintIdx || PRODUCTS.indexOf(p) === primerIdx ? "bg-yellow-500/8 text-yellow-200" : "text-foreground/60"}`}>
                        <td className="py-1.5 pr-4">{p.name}</td>
                        <td className="py-1.5 text-right whitespace-nowrap">{p.coverageSF} ft²/gal</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p>Coverage rates vary by surface texture, porosity, and application method. Rough/porous surfaces (masonry, new drywall, raw wood) reduce coverage 20–30%.</p>
          <p>Always buy 5–10% extra for touch-ups and color matching. Leftover paint seals tight for years if stored correctly.</p>
          <p>New drywall always requires primer before paint. Kilz Original (oil-based) is the industry standard for smoke, water, and heavy stain blocking.</p>
        </div>
      </div>
    </>
  );
}

function ResultRow({ label, gallons, split, color }: { label: string; gallons: number; split: { gallons: number; quarts: number }; color: string }) {
  const totalGallons = Math.ceil(gallons * 4) / 4; // round up to nearest quart
  const buyGallons = split.gallons + (split.quarts > 0 ? 1 : 0); // buy whole gallon if any quarts needed
  const exactQuarts = Math.ceil(gallons * 4); // total quarts to buy
  return (
    <div>
      <p className="text-xs text-foreground/60">{label}</p>
      <p className={`text-xl font-bold font-mono ${color}`}>{gallons.toFixed(2)} gal</p>
      <p className="text-xs text-foreground/60">
        Buy: {split.gallons > 0 ? `${split.gallons} gal` : ""}{split.quarts > 0 && split.gallons > 0 ? " + " : ""}{split.quarts > 0 ? `${split.quarts} qt` : ""}
        {split.gallons === 0 && split.quarts === 0 ? "< 1 qt" : ""}
      </p>
    </div>
  );
}
