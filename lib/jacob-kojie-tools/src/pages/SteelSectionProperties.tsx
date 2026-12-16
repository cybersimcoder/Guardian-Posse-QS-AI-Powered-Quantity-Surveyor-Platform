import { useState, useMemo } from "react";
import { Activity, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt3(v: number) { return v.toFixed(3); }
function fmt4(v: number) { return v.toFixed(4); }

type SectionType = "wide_flange" | "rectangular" | "circular" | "hollow_rect" | "hollow_circ";

// Common AISC W-shapes: [designation, d(in), bf(in), tf(in), tw(in), A(in²), Ix(in⁴), Sx(in³), rx(in), Iy(in⁴), Sy(in³), ry(in)]
const W_SHAPES: [string, number, number, number, number, number, number, number, number, number, number, number][] = [
  ["W4×13",   4.16, 4.06, 0.345, 0.280, 3.83,  11.3,  5.46, 1.72,  3.86, 1.90, 1.00],
  ["W6×15",   5.99, 5.99, 0.260, 0.230, 4.43,  29.1,  9.72, 2.56,  9.32, 3.11, 1.46],
  ["W8×31",   8.00, 7.995,0.435, 0.285, 9.13, 110,   27.5,  3.47, 37.1, 9.27, 2.02],
  ["W8×48",   8.50, 8.11, 0.685, 0.400, 14.1, 184,   43.3,  3.61, 60.9, 15.0, 2.08],
  ["W10×33",  9.73, 7.96, 0.435, 0.290, 9.71, 171,   35.0,  4.19, 36.6, 9.20, 1.94],
  ["W10×54", 10.09, 10.03,0.615, 0.370, 15.8, 303,   60.0,  4.37,103,  20.6, 2.56],
  ["W12×26", 12.22, 6.490,0.380, 0.230, 7.65, 204,   33.4,  5.17, 17.3, 5.34, 1.51],
  ["W12×53", 12.06,10.00, 0.575, 0.345, 15.6, 425,   70.6,  5.23,95.8, 19.2, 2.48],
  ["W12×72", 12.25,12.04, 0.670, 0.430, 21.1, 597,   97.4,  5.31,195,  32.4, 3.04],
  ["W14×48", 13.79, 8.03, 0.595, 0.340, 14.1, 484,   70.2,  5.85, 51.4, 12.8, 1.91],
  ["W14×68", 14.04, 10.04,0.720, 0.415, 20.0, 722,  103,    6.01,121,  24.2, 2.46],
  ["W14×120",14.48, 14.67,0.940, 0.590, 35.3,1380,  190,    6.24,495,  67.5, 3.74],
  ["W16×50", 16.26, 7.07, 0.630, 0.380, 14.7, 659,   81.0,  6.68, 37.2, 10.5, 1.59],
  ["W18×55", 18.11, 7.53, 0.630, 0.390, 16.2, 890,   98.3,  7.41, 44.9, 11.9, 1.67],
  ["W18×97", 18.59, 11.15,0.870, 0.535, 28.5,1750,  188,    7.82,201,  36.1, 2.65],
  ["W21×62", 20.99, 8.24, 0.615, 0.400, 18.3,1330,  127,    8.54, 57.5, 13.9, 1.77],
  ["W24×76", 23.92, 8.99, 0.680, 0.440, 22.4,2100,  176,    9.69, 82.5, 18.4, 1.92],
  ["W30×90", 29.53, 10.40,0.610, 0.470, 26.3,3610,  245,   11.70,115,  22.1, 2.09],
  ["W36×135",35.55,11.95, 0.790, 0.600, 39.7,7800,  439,   14.00,225,  37.7, 2.38],
];

export default function SteelSectionProperties() {
  const [sectionType, setSectionType] = useState<SectionType>("wide_flange");
  const [selectedW, setSelectedW]     = useState("W12×53");
  const [units, setUnits]             = useState<"us" | "si">("us");
  const [showRef, setShowRef]         = useState(false);

  // Custom section inputs
  const [b, setB]   = useState("6");      // width, in or mm
  const [h, setH]   = useState("12");     // height / depth, in or mm
  const [t, setT]   = useState("0.5");    // wall/flange thickness for hollow
  const [D, setD]   = useState("8");      // outer diameter, in or mm
  const [tC, setTC] = useState("0.375");  // wall thickness for hollow circ

  const r = useMemo(() => {
    let A: number, Ix: number, Sx: number, rx: number, Iy: number, Sy: number, ry: number;
    let label: string = "";
    let d_or_h = 0;

    if (sectionType === "wide_flange") {
      const ws = W_SHAPES.find(w => w[0] === selectedW);
      if (!ws) return null;
      const [, d, bf, tf, tw, Av, Ixv, Sxv, rxv, Iyv, Syv, ryv] = ws;
      A = Av; Ix = Ixv; Sx = Sxv; rx = rxv; Iy = Iyv; Sy = Syv; ry = ryv;
      label = selectedW; d_or_h = d;
      if (units === "si") {
        // convert: in→mm, in²→mm², in⁴→mm⁴, in³→mm³
        A  *= 645.16;
        Ix *= 416231.4; Sx *= 16387.1; rx *= 25.4;
        Iy *= 416231.4; Sy *= 16387.1; ry *= 25.4;
        d_or_h *= 25.4;
      }
    } else if (sectionType === "rectangular") {
      const bv = parseFloat(b) || 0;
      const hv = parseFloat(h) || 0;
      if (bv <= 0 || hv <= 0) return null;
      A  = bv * hv;
      Ix = bv * hv ** 3 / 12;  Sx = Ix / (hv / 2);  rx = Math.sqrt(Ix / A);
      Iy = hv * bv ** 3 / 12;  Sy = Iy / (bv / 2);  ry = Math.sqrt(Iy / A);
      label = `Rect ${bv}×${hv}`; d_or_h = hv;
    } else if (sectionType === "circular") {
      const Dv = parseFloat(D) || 0;
      if (Dv <= 0) return null;
      A  = Math.PI * Dv ** 2 / 4;
      Ix = Math.PI * Dv ** 4 / 64;  Sx = Ix / (Dv / 2);  rx = Dv / 4;
      Iy = Ix; Sy = Sx; ry = rx;
      label = `CHS ⌀${Dv}`; d_or_h = Dv;
    } else if (sectionType === "hollow_rect") {
      const bv = parseFloat(b) || 0;
      const hv = parseFloat(h) || 0;
      const tv = parseFloat(t) || 0;
      if (bv <= 0 || hv <= 0 || tv <= 0 || 2 * tv >= Math.min(bv, hv)) return null;
      const bi = bv - 2 * tv;
      const hi = hv - 2 * tv;
      A  = bv * hv - bi * hi;
      Ix = (bv * hv ** 3 - bi * hi ** 3) / 12;  Sx = Ix / (hv / 2);  rx = Math.sqrt(Ix / A);
      Iy = (hv * bv ** 3 - hi * bi ** 3) / 12;  Sy = Iy / (bv / 2);  ry = Math.sqrt(Iy / A);
      label = `HSS ${bv}×${hv}×${tv}`; d_or_h = hv;
    } else {
      // hollow circle
      const Dv = parseFloat(D) || 0;
      const tv = parseFloat(tC) || 0;
      if (Dv <= 0 || tv <= 0 || tv >= Dv / 2) return null;
      const Di = Dv - 2 * tv;
      A  = Math.PI * (Dv ** 2 - Di ** 2) / 4;
      Ix = Math.PI * (Dv ** 4 - Di ** 4) / 64;  Sx = Ix / (Dv / 2);  rx = Math.sqrt(Ix / A);
      Iy = Ix; Sy = Sx; ry = rx;
      label = `CHS ⌀${Dv}×${tv}`; d_or_h = Dv;
    }

    const aUnit  = units === "us" ? "in²"  : "mm²";
    const iUnit  = units === "us" ? "in⁴"  : "mm⁴";
    const sUnit  = units === "us" ? "in³"  : "mm³";
    const rUnit  = units === "us" ? "in"   : "mm";

    return { A, Ix, Sx, rx, Iy, Sy, ry, label, d_or_h, aUnit, iUnit, sUnit, rUnit };
  }, [sectionType, selectedW, b, h, t, D, tC, units]);

  const SECTION_TYPES: { val: SectionType; label: string }[] = [
    { val: "wide_flange",  label: "W-Shape (AISC)" },
    { val: "rectangular",  label: "Solid Rectangle" },
    { val: "circular",     label: "Solid Circle" },
    { val: "hollow_rect",  label: "HSS Rectangle" },
    { val: "hollow_circ",  label: "HSS Circle" },
  ];

  return (
    <>
      <SiteMeta
        title="Steel Section Properties Calculator | Kojie.works"
        description="Calculate moment of inertia (Ix, Iy), section modulus (Sx, Sy), and radius of gyration for W-shapes, rectangles, circles, and HSS sections. Licensed structural engineering tool."
        canonical={`${BASE_URL}/steel-section-properties`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Activity className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Steel Section Properties</h1>
            <p className="text-muted-foreground">Calculates moment of inertia (I), section modulus (S), and radius of gyration (r) about both axes for AISC W-shapes, solid and hollow rectangular/circular sections.</p>
          </div>

          <div className="flex gap-2 items-center">
            <span className="text-sm text-muted-foreground">Units:</span>
            {(["us", "si"] as const).map(u => (
              <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${units === u ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                {u === "us" ? "US (in, in⁴)" : "SI (mm, mm⁴)"}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Section Type</h2>
            <div className="flex flex-wrap gap-2">
              {SECTION_TYPES.map(s => (
                <button key={s.val} onClick={() => setSectionType(s.val)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${sectionType === s.val ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground"}`}>
                  {s.label}
                </button>
              ))}
            </div>

            {sectionType === "wide_flange" && (
              <div className="space-y-1">
                <label className="text-sm font-medium">AISC W-Shape</label>
                <p className="text-xs text-muted-foreground">Select from 19 common sizes (AISC 16th Edition). Properties automatically converted to SI when selected.</p>
                <select value={selectedW} onChange={e => setSelectedW(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary transition-colors">
                  {W_SHAPES.map(w => <option key={w[0]} value={w[0]}>{w[0]} — d={w[1]}" bf={w[2]}" A={w[5]} in²</option>)}
                </select>
              </div>
            )}

            {(sectionType === "rectangular" || sectionType === "hollow_rect") && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Width b ({units === "us" ? "in" : "mm"})</label>
                  <input value={b} onChange={e => setB(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">Height h ({units === "us" ? "in" : "mm"})</label>
                  <input value={h} onChange={e => setH(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
                {sectionType === "hollow_rect" && (
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Wall Thickness t ({units === "us" ? "in" : "mm"})</label>
                    <input value={t} onChange={e => setT(e.target.value)} placeholder="0.5"
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                  </div>
                )}
              </div>
            )}

            {(sectionType === "circular" || sectionType === "hollow_circ") && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Outer Diameter D ({units === "us" ? "in" : "mm"})</label>
                  <input value={D} onChange={e => setD(e.target.value)} placeholder="8"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
                {sectionType === "hollow_circ" && (
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Wall Thickness t ({units === "us" ? "in" : "mm"})</label>
                    <input value={tC} onChange={e => setTC(e.target.value)} placeholder="0.375"
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                  </div>
                )}
              </div>
            )}
          </div>

          {r && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-mono text-primary">
                Section: <strong>{r.label}</strong>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: `Area A`,              value: `${fmt2(r.A)} ${r.aUnit}`,    big: true },
                  { label: `Ix (strong axis)`,    value: `${fmt2(r.Ix)} ${r.iUnit}`,   big: true },
                  { label: `Sx (strong axis)`,    value: `${fmt2(r.Sx)} ${r.sUnit}`,   big: true },
                  { label: `rx (strong axis)`,    value: `${fmt3(r.rx)} ${r.rUnit}`,   big: true },
                  { label: `Iy (weak axis)`,      value: `${fmt2(r.Iy)} ${r.iUnit}` },
                  { label: `Sy (weak axis)`,      value: `${fmt2(r.Sy)} ${r.sUnit}` },
                  { label: `ry (weak axis)`,      value: `${fmt3(r.ry)} ${r.rUnit}` },
                  { label: `Section Depth d`,     value: `${fmt2(r.d_or_h)} ${units === "us" ? "in" : "mm"}` },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-lg text-primary" : "text-base text-foreground"}`}>{m.value}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="steel-section-properties"
                toolLabel="Steel Section Properties Calculator"
                inputs={{ sectionType, section: r.label, units }}
                outputs={{ area: fmt2(r.A), Ix: fmt4(r.Ix), Sx: fmt4(r.Sx), rx: fmt3(r.rx), Iy: fmt4(r.Iy), Sy: fmt4(r.Sy), ry: fmt3(r.ry) }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Section Properties Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">Ix = ∫y² dA</span> — Moment of inertia resists bending (strong axis). <span className="text-foreground font-mono">Sx = Ix / c</span> — Section modulus; σ = M/S.</p>
                <p><span className="text-foreground font-mono">rx = √(Ix/A)</span> — Radius of gyration used in column slenderness ratio KL/r for buckling checks.</p>
                <p>AISC 16th Edition Shapes Database values are tabulated at centroidal axes. For composite or shifted sections, use parallel-axis theorem: I_d = I_c + A×d².</p>
                <p>Elastic section modulus S assumes linear stress distribution (ASD). Plastic modulus Z = Ix_plastic used for LRFD strength design. Standards: AISC 360-22, AISC Steel Construction Manual 16th Ed.</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Section properties are for reference and preliminary member selection only. All structural steel member design and connection detailing must be performed and stamped by a licensed Structural PE per AISC 360-22 and the applicable building code.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
