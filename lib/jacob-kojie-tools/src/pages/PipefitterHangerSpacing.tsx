import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Pipe Hanger & Support Spacing (Pipefitters, with structural reference) ───
// Reference: IPC 2021 Table 308.5 · MSS SP-58 / MSS SP-69 · ANSI/ASME B31.1/B31.3

interface PipeMaterial {
  name:          string;
  sizeRule:      "all" | "small" | "large";  // small = ≤1.25", large = >1.25"
  smallSizeLimit:number; // max OD for "small" category, inches
  horizontalFt:  number; // max horizontal span, feet
  horizontalFtLarge?: number;
  verticalFt:    number; // max vertical span, feet
  code:          string;
  notes:         string;
}

const MATERIALS: PipeMaterial[] = [
  { name: "Copper tube",           sizeRule: "small", smallSizeLimit: 1.25, horizontalFt:  6, horizontalFtLarge: 10, verticalFt: 10,  code: "IPC Table 308.5",          notes: "Hangers must support copper directly (no galvanic contact with dissimilar metals)." },
  { name: "Galvanized steel",      sizeRule: "small", smallSizeLimit: 1.0,  horizontalFt: 12, horizontalFtLarge: 15, verticalFt: 15,  code: "IPC Table 308.5",          notes: "Standard for gas piping. MSS SP-58 Hanger Type 1 (clevis) or Type 4 (pipe clamp)." },
  { name: "PVC-DWV",              sizeRule: "all",   smallSizeLimit: 99,   horizontalFt:  4, verticalFt: 4,   code: "IPC Table 308.5",          notes: "Support at every joint where possible. Avoid sharp edges on hangers." },
  { name: "ABS-DWV",             sizeRule: "all",   smallSizeLimit: 99,   horizontalFt:  4, verticalFt:  4,  code: "IPC Table 308.5",          notes: "Same as PVC. Protect from direct sunlight (UV degrades ABS)." },
  { name: "CPVC",                  sizeRule: "all",   smallSizeLimit: 99,   horizontalFt:  3, verticalFt:  5,  code: "IPC Table 308.5",          notes: "More support than PVC — creep sensitive. Avoid over-tightening hangers." },
  { name: "PEX",                   sizeRule: "all",   smallSizeLimit: 99,   horizontalFt: 2.67, verticalFt: 4,  code: "IPC Table 308.5",       notes: "32\" horizontal, 48\" vertical. Smooth saddle hangers only — no sharp edges." },
  { name: "PEX-AL-PEX",           sizeRule: "all",   smallSizeLimit: 99,   horizontalFt: 2.67, verticalFt: 4,  code: "IPC Table 308.5",       notes: "Same as PEX. More rigid — less sag between supports." },
  { name: "Cast iron (DWV)",       sizeRule: "all",   smallSizeLimit: 99,   horizontalFt:  5, verticalFt: 15,  code: "IPC Table 308.5",          notes: "At every joint (hub/spigot). Also support mid-run where joints >5' apart." },
  { name: "Black iron (gas/steam)",sizeRule: "small", smallSizeLimit: 1.0,  horizontalFt: 10, horizontalFtLarge: 12, verticalFt: 15,  code: "ANSI B31.1",               notes: "Use weld-on/threaded lugs for steam. Expansion loops required at intervals." },
  { name: "Stainless steel (SS)",  sizeRule: "small", smallSizeLimit: 1.0,  horizontalFt: 10, horizontalFtLarge: 14, verticalFt: 15,  code: "MSS SP-58 / ASME B31.3",  notes: "Use SS or plastic-lined hangers to prevent galvanic corrosion." },
  { name: "Carbon steel (CS)",     sizeRule: "small", smallSizeLimit: 1.0,  horizontalFt: 10, horizontalFtLarge: 14, verticalFt: 15,  code: "MSS SP-58 / ASME B31.1",  notes: "Insulated hangers required for hot water/steam. Weld attachments preferred." },
];

// MSS SP-58 hanger types by application
const HANGER_TYPES = [
  { type: "Type 1 — Clevis hanger",        use: "Standard horizontal pipe support. Most common. Adjustable height." },
  { type: "Type 2 — C-clamp",              use: "Beam attachment. Quick install on structural steel flanges." },
  { type: "Type 3 — Beam attachment",      use: "Welded lug or clip to beam flange. For heavier loads." },
  { type: "Type 4 — Pipe clamp",           use: "Pipe-to-pipe attachment. Secondary supports." },
  { type: "Type 5 — Pipe strap",           use: "Light-duty, small piping, copper and PEX in residential." },
  { type: "Type 7 — U-bolt",               use: "High-vibration systems. Also used for conduit." },
  { type: "Type 10 — Riser clamp",         use: "Vertical pipe (riser) at floor penetrations." },
  { type: "Type 37 — Trapeze hanger",      use: "Multiple parallel pipes on a single beam spanning supports." },
  { type: "Type 40 — Spring hanger",       use: "Vibration isolation (pumps, compressors, water heaters)." },
  { type: "Type 41 — Insulation shield",  use: "Cold pipe over insulation — prevents insulation compression." },
];

// Structural attachment reference (Carpentry link)
const ATTACH_TYPES = [
  { structure: "Wood joist (2×)",         method: "Threaded rod with j-hook or clevis hanger; lag screw ≥3.5\" into joist" },
  { structure: "Engineered wood (LVL/PSL)",method: "Threaded rod with strap around joist; no top-through holes" },
  { structure: "I-joist (TJI)",           method: "Hanger bracket between flanges only; NO holes in web flanges" },
  { structure: "Steel beam (wide flange)", method: "C-clamp or beam clamp on flange; weld lug for heavy loads" },
  { structure: "Concrete ceiling/wall",   method: "Concrete anchor (Hilti, Simpson) — verify embedment per table" },
  { structure: "Unistrut / Kindorf",      method: "Strut nut or spring nut; P-1000 or P-1001 channel" },
];

export default function PipefitterHangerSpacing() {
  const [matIdx,  setMatIdx]  = useState(0);
  const [sizeIn,  setSizeIn]  = useState(0.75); // nominal size
  const [runFt,   setRunFt]   = useState(20);

  const mat = MATERIALS[matIdx];

  const isSmall = sizeIn <= mat.smallSizeLimit;
  const maxSpan = mat.sizeRule === "all" ? mat.horizontalFt
                : isSmall ? mat.horizontalFt
                : (mat.horizontalFtLarge ?? mat.horizontalFt);

  const numHangers = useMemo(() => Math.ceil(runFt / maxSpan) - 1, [runFt, maxSpan]);
  const totalPoints = numHangers + 2; // hangers + 2 end supports

  const SIZE_PRESETS = [0.375, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0];

  return (
    <>
      <SiteMeta
        title="Pipe Hanger & Support Spacing Calculator — IPC MSS SP-58 | Kojie Tools"
        description="Pipe hanger and support spacing calculator. Maximum hanger spacing by pipe material per IPC 2021 Table 308.5 and MSS SP-58. Copper, steel, PVC, PEX, cast iron. Structural attachment reference."
        slug="pipefitter-hanger-spacing"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters & Plumbers</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">IPC 2021 · MSS SP-58</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Pipe Hanger & Support Spacing</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Maximum hanger spacing · number of supports · structural attachment reference — by pipe material
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Pipe Material</label>
              <div className="space-y-1">
                {MATERIALS.map((m, i) => (
                  <button key={i} onClick={() => setMatIdx(i)}
                    className={`w-full text-left text-xs px-3 py-1.5 rounded border transition-colors ${
                      i === matIdx
                        ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                        : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                    }`}>
                    <span className="font-semibold">{m.name}</span>
                    <span className="float-right text-foreground/60">{m.code}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Pipe Size (nominal, inches)</label>
              <div className="flex flex-wrap gap-1.5">
                {SIZE_PRESETS.map(s => (
                  <button key={s} onClick={() => setSizeIn(s)}
                    className={`text-xs px-2 py-1 rounded border font-mono transition-colors ${
                      s === sizeIn ? "bg-blue-500/20 border-blue-500/50 text-blue-300" : "bg-background border-border text-foreground/60"
                    }`}>{s}"</button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Pipe Run Length (ft)</label>
              <input type="number" min={1} max={500} step={1} value={runFt}
                onChange={e => setRunFt(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">
              Results — {mat.name}
            </h2>

            <div className="bg-blue-500/8 border border-blue-500/20 rounded-xl p-4 text-center">
              <p className="text-xs text-foreground/60 mb-1">Max Hanger Spacing</p>
              <p className="text-4xl font-bold font-mono text-blue-200">{maxSpan} ft</p>
              {mat.sizeRule === "small" && mat.horizontalFtLarge && (
                <p className="text-xs text-foreground/60 mt-1">
                  ≤{mat.smallSizeLimit}" pipe · {mat.horizontalFtLarge} ft for larger sizes
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Vertical Max Span</p>
                <p className="text-base font-mono font-semibold text-foreground">{mat.verticalFt} ft</p>
              </div>
              <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Hangers for {runFt}' run</p>
                <p className="text-base font-mono font-semibold text-blue-200">{numHangers} intermediate</p>
              </div>
            </div>

            <div className="bg-zinc-800/30 border border-border rounded-lg p-3 text-xs text-foreground/60 space-y-1">
              <p>{mat.notes}</p>
              <p className="font-mono">
                {runFt} ft ÷ {maxSpan} ft/span = {(runFt/maxSpan).toFixed(2)} → {numHangers} hangers + {totalPoints > numHangers + 2 ? totalPoints : 2} end supports
              </p>
            </div>
          </div>
        </div>

        {/* MSS SP-58 hanger types */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            MSS SP-58 Hanger Types — Selection Guide
          </h2>
          <div className="grid md:grid-cols-2 gap-2">
            {HANGER_TYPES.map(h => (
              <div key={h.type} className="border border-border rounded-lg p-3">
                <p className="text-xs font-semibold text-blue-300">{h.type}</p>
                <p className="text-xs text-foreground/60 mt-0.5">{h.use}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Structural attachment */}
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Structural Attachment Reference</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">Carpentry Link</span>
          </div>
          <div className="space-y-2">
            {ATTACH_TYPES.map(a => (
              <div key={a.structure} className="grid grid-cols-2 gap-4 border-b border-border/30 pb-2">
                <p className="text-xs font-semibold text-muted-foreground">{a.structure}</p>
                <p className="text-xs text-foreground/60">{a.method}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Full material comparison */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            Maximum Span Quick Reference — IPC 2021 Table 308.5 / MSS SP-58
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Material</th>
                  <th className="text-right py-1 pr-4">Horizontal (small)</th>
                  <th className="text-right py-1 pr-4">Horizontal (large)</th>
                  <th className="text-right py-1">Vertical</th>
                </tr>
              </thead>
              <tbody>
                {MATERIALS.map((m, i) => (
                  <tr key={i} className={`border-b border-border/30 hover:bg-white/2 ${i === matIdx ? "bg-blue-500/8 text-blue-200" : "text-muted-foreground"}`}>
                    <td className="py-1.5 pr-4 font-semibold">{m.name}</td>
                    <td className="py-1.5 pr-4 text-right">{m.horizontalFt} ft {m.sizeRule === "small" ? `(≤${m.smallSizeLimit}")` : "(all)"}</td>
                    <td className="py-1.5 pr-4 text-right">{m.horizontalFtLarge ? `${m.horizontalFtLarge} ft` : "—"}</td>
                    <td className="py-1.5 text-right">{m.verticalFt} ft</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> IPC 2021 Table 308.5 · MSS SP-58 (Types, Materials, Finishes) · MSS SP-69 (Pipe Hanger Selection) · ASME B31.1 / B31.3</p>
          <p>Insulated pipe: hanger spacing based on uninsulated pipe table, but use insulation protection shields (MSS SP-58 Type 40/41) at hanger points.</p>
          <p>For process piping: verify thermal expansion, vibration isolation, and seismic requirements with structural engineer.</p>
        </div>
      </div>
    </>
  );
}
