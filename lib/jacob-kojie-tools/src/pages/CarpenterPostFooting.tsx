import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Post Footing Calculation Engine ─────────────────────────────────────────
// IRC Table R507.3.1 / structural design principles
//
// Required footing area (ft²) = Total Load (lbs) / Soil Bearing Capacity (psf)
// Total Load = (Dead Load + Live Load) × Tributary Area
// Footing dimensions from area: square side = √area, round dia = √(4×area/π)
//
// Frost depth: IRC Table R301.2(1) — footing bottom must be below frost line

interface FootingResult {
  tributaryArea:    number;  // ft²
  deadLoad:         number;  // lbs
  liveLoad:         number;  // lbs
  totalLoad:        number;  // lbs
  requiredArea:     number;  // ft²
  squareSide:       number;  // inches
  roundDiaIn:       number;  // inches
  roundDiaNom:      number;  // nearest nominal tube form size
  footingDepth:     number;  // inches (frost depth + 6" min in unfrozen soil)
  concVolCY:        number;  // cubic yards of concrete
  concreteInBags:   number;  // 80-lb bags
  safetyFactor:     number;
}

const TUBE_SIZES = [8, 10, 12, 14, 16, 18, 20, 24]; // common Sonotube diameters

function nextTube(diaIn: number) {
  return TUBE_SIZES.find(t => t >= diaIn) ?? TUBE_SIZES[TUBE_SIZES.length - 1];
}

function calcFooting(
  spanFt: number,
  bayFt: number,
  deadPsf: number,
  livePsf: number,
  soilCapPsf: number,
  frostIn: number,
  safetyFactor: number,
): FootingResult {
  const tributaryArea = (spanFt / 2) * (bayFt / 2);
  const deadLoad      = deadPsf * tributaryArea;
  const liveLoad      = livePsf * tributaryArea;
  const totalLoad     = (deadLoad + liveLoad) * safetyFactor;

  const requiredArea  = totalLoad / soilCapPsf; // ft²
  const squareSide    = Math.sqrt(requiredArea) * 12; // inches
  const roundDiaIn    = Math.sqrt(4 * requiredArea / Math.PI) * 12; // inches
  const roundDiaNom   = nextTube(roundDiaIn);

  // Footing depth: frost depth + 6" below undisturbed soil; min 12" for non-frost areas
  const footingDepth  = Math.max(frostIn + 6, 12);

  // Concrete volume: assume round footing with nominal tube diameter, footingDepth deep
  // Plus a 2"-thick bearing pad below
  const padDepthIn    = 2; // typical bearing pad
  const totalDepthIn  = footingDepth + padDepthIn;
  const radiusFt      = (roundDiaNom / 2) / 12;
  const volCF         = Math.PI * radiusFt * radiusFt * (totalDepthIn / 12);
  const concVolCY     = volCF / 27;
  // 80-lb bag ≈ 0.6 ft³
  const concreteInBags = Math.ceil(volCF / 0.6);

  return {
    tributaryArea, deadLoad, liveLoad, totalLoad,
    requiredArea, squareSide, roundDiaIn, roundDiaNom,
    footingDepth, concVolCY, concreteInBags, safetyFactor,
  };
}

const SOIL_TYPES = [
  { label: "Rock",                        val: 12000 },
  { label: "Gravelly soil (GW/GP)",       val: 3000  },
  { label: "Sandy gravel (GM/GC)",        val: 2000  },
  { label: "Sandy soil (SP/SM)",          val: 1500  },
  { label: "Clay-sand mix (SC)",          val: 1500  },
  { label: "Silt / clay (CL/ML)",         val: 1000  },
  { label: "Soft clay",                   val: 500   },
  { label: "Custom",                      val: -1    },
];

// US average frost depth by region (in)
const FROST_ZONES = [
  { label: "Southern US (0\")",   val: 0   },
  { label: "Mid-Atlantic (12\")", val: 12  },
  { label: "Ohio Valley (18\")",  val: 18  },
  { label: "Midwest (24\")",      val: 24  },
  { label: "New England (36\")",  val: 36  },
  { label: "Upper Midwest (42\")",val: 42  },
  { label: "Northern US (48\")",  val: 48  },
  { label: "Custom",              val: -1  },
];

export default function CarpenterPostFooting() {
  const [spanFt,       setSpanFt]       = useState(12);
  const [bayFt,        setBayFt]        = useState(12);
  const [deadPsf,      setDeadPsf]      = useState(15);
  const [livePsf,      setLivePsf]      = useState(40);
  const [soilPreset,   setSoilPreset]   = useState(2000);
  const [customSoil,   setCustomSoil]   = useState(2000);
  const [frostPreset,  setFrostPreset]  = useState(24);
  const [customFrost,  setCustomFrost]  = useState(24);
  const [sf,           setSf]           = useState(1.5);

  const effectiveSoil  = soilPreset === -1 ? customSoil  : soilPreset;
  const effectiveFrost = frostPreset === -1 ? customFrost : frostPreset;

  const r = useMemo(() =>
    calcFooting(spanFt, bayFt, deadPsf, livePsf, effectiveSoil, effectiveFrost, sf),
    [spanFt, bayFt, deadPsf, livePsf, effectiveSoil, effectiveFrost, sf]);

  function fmt(v: number, d = 2) { return v.toFixed(d); }

  return (
    <>
      <SiteMeta
        title="Post Footing Calculator — Deck and Structural Footing Sizing | Kojie Tools"
        description="Post footing calculator for decks and additions. Tributary area, total load, required footing area, round tube form size, concrete volume. IRC compliant."
        slug="carpenter-post-footing"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpenters</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">IRC / Structural</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Post Footing Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Tributary area · total load · required footing size · tube form diameter · concrete volume
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Inputs</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Beam Span (ft)</label>
                <input type="number" min={2} max={60} step={0.5} value={spanFt}
                  onChange={e => setSpanFt(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <p className="text-xs text-zinc-500 mt-0.5">Beam length between posts</p>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Bay Depth (ft)</label>
                <input type="number" min={2} max={60} step={0.5} value={bayFt}
                  onChange={e => setBayFt(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <p className="text-xs text-zinc-500 mt-0.5">Joist span / deck depth</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Dead Load (psf)</label>
                <input type="number" min={0} max={200} step={1} value={deadPsf}
                  onChange={e => setDeadPsf(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <p className="text-xs text-zinc-500 mt-0.5">Deck ~15 psf</p>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Live Load (psf)</label>
                <input type="number" min={0} max={300} step={5} value={livePsf}
                  onChange={e => setLivePsf(Number(e.target.value))}
                  className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <p className="text-xs text-zinc-500 mt-0.5">Deck 40 psf (IRC)</p>
              </div>
            </div>

            {/* Soil bearing */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Soil Bearing Capacity</label>
              <select value={soilPreset}
                onChange={e => setSoilPreset(Number(e.target.value))}
                className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm">
                {SOIL_TYPES.map(s => (
                  <option key={s.val} value={s.val}>
                    {s.label}{s.val !== -1 ? ` — ${s.val.toLocaleString()} psf` : ""}
                  </option>
                ))}
              </select>
              {soilPreset === -1 && (
                <input type="number" min={100} max={20000} step={100} value={customSoil}
                  onChange={e => setCustomSoil(Number(e.target.value))}
                  placeholder="Custom psf"
                  className="mt-2 w-36 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              )}
            </div>

            {/* Frost depth */}
            <div>
              <label className="block text-xs text-muted-foreground mb-2">Local Frost Depth</label>
              <select value={frostPreset}
                onChange={e => setFrostPreset(Number(e.target.value))}
                className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm">
                {FROST_ZONES.map(f => (
                  <option key={f.val} value={f.val}>{f.label}</option>
                ))}
              </select>
              {frostPreset === -1 && (
                <input type="number" min={0} max={72} step={1} value={customFrost}
                  onChange={e => setCustomFrost(Number(e.target.value))}
                  placeholder="Custom inches"
                  className="mt-2 w-36 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              )}
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Safety Factor</label>
              <select value={sf} onChange={e => setSf(Number(e.target.value))}
                className="w-36 bg-background border border-border rounded px-2 py-1.5 text-sm">
                <option value={1.0}>1.0 — None</option>
                <option value={1.5}>1.5 — Standard (recommended)</option>
                <option value={2.0}>2.0 — Conservative</option>
                <option value={3.0}>3.0 — High margin</option>
              </select>
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Results</h2>

            {/* Load summary */}
            <div className="bg-yellow-500/8 border border-yellow-500/20 rounded-lg p-3 space-y-1">
              <p className="text-xs text-foreground/60 uppercase tracking-wider">Load Calculation</p>
              <div className="text-xs font-mono space-y-0.5 text-muted-foreground">
                <p>Tributary area: {spanFt}/2 × {bayFt}/2 = <span className="text-yellow-300">{fmt(r.tributaryArea, 1)} ft²</span></p>
                <p>Dead load: {deadPsf} psf × {fmt(r.tributaryArea,1)} ft² = {fmt(r.deadLoad, 0)} lbs</p>
                <p>Live load: {livePsf} psf × {fmt(r.tributaryArea,1)} ft² = {fmt(r.liveLoad, 0)} lbs</p>
                <p>Total (×{sf} SF): <span className="text-yellow-300 font-semibold">{fmt(r.totalLoad, 0)} lbs</span></p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Stat label="Required Area"     value={`${fmt(r.requiredArea, 2)} ft²`} />
              <Stat label="Square Footing"    value={`${fmt(r.squareSide, 1)}" × ${fmt(r.squareSide, 1)}"`} />
              <Stat label="Round Dia (calc)"  value={`${fmt(r.roundDiaIn, 1)}" min`} />
              <Stat label="Round Tube (nom)"  value={`${r.roundDiaNom}" Sonotube`} big />
              <Stat label="Footing Depth"     value={`${r.footingDepth}" min`} big />
              <Stat label="Concrete Volume"   value={`${fmt(r.concVolCY, 3)} yd³`} />
              <Stat label="Bags (80-lb)"      value={`${r.concreteInBags} bags`} />
            </div>

            <p className="text-xs text-zinc-500 pt-1">
              Footing bottom: {effectiveFrost}" frost depth + 6" = {r.footingDepth}" below grade min.
              Concrete: {r.roundDiaNom}" round × {r.footingDepth}" deep.
            </p>
          </div>
        </div>

        {/* Footing size reference table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
            Soil Bearing Capacity Reference — IRC Table R401.4.1
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-6">Soil Class</th>
                  <th className="text-right py-1 pr-4">Bearing (psf)</th>
                  <th className="text-right py-1">Notes</th>
                </tr>
              </thead>
              <tbody>
                {SOIL_TYPES.filter(s => s.val !== -1).map(s => (
                  <tr key={s.val}
                    className={`border-b border-border/30 hover:bg-white/2 ${
                      s.val === effectiveSoil ? "bg-yellow-500/8 text-yellow-200" : "text-muted-foreground"
                    }`}>
                    <td className="py-1 pr-6">{s.label}</td>
                    <td className="py-1 pr-4 text-right">{s.val.toLocaleString()}</td>
                    <td className="py-1 text-right text-foreground/60">
                      {s.val < 1000 ? "Suspect — geotech required" :
                       s.val < 1500 ? "Poor" :
                       s.val < 2000 ? "Fair" :
                       s.val < 3000 ? "Good" : "Excellent"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Disclaimer:</strong> This calculator is for preliminary sizing and design reference only.</p>
          <p>For structural calculations on permitted projects, always have a licensed structural engineer review the design. Soil bearing capacity should be verified by a geotechnical investigation for loads above residential deck applications.</p>
          <p>Reference: IRC 2021 §R507 (Decks), Table R401.4.1 (Soil Bearing Capacity)</p>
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
