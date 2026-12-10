import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Wind, Info } from "lucide-react";

type IsoClass = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

// ISO 14644-1:2015 Table 1 — maximum particle concentrations (particles/m³)
// Particle sizes in µm. NA = "not applicable / consideration required".
const LIMITS: Record<IsoClass, Partial<Record<"0.1" | "0.2" | "0.3" | "0.5" | "1.0" | "5.0", number>>> = {
  1: { "0.1": 10 },
  2: { "0.1": 100,    "0.2": 24,    "0.3": 10,    "0.5": 4 },
  3: { "0.1": 1_000,  "0.2": 237,   "0.3": 102,   "0.5": 35,    "1.0": 8 },
  4: { "0.1": 10_000, "0.2": 2_370, "0.3": 1_020, "0.5": 352,   "1.0": 83 },
  5: { "0.1": 100_000,"0.2": 23_700,"0.3": 10_200,"0.5": 3_520, "1.0": 832 },
  6: {                                              "0.5": 35_200,  "1.0": 8_320,   "5.0": 293 },
  7: {                                              "0.5": 352_000, "1.0": 83_200,  "5.0": 2_930 },
  8: {                                              "0.5": 3_520_000,"1.0": 832_000,"5.0": 29_300 },
  9: {                                              "0.5": 35_200_000,"1.0": 8_320_000,"5.0": 293_000 },
};

// ISO 14644-1:2015 §A.4.2 — minimum number of sample locations vs cleanroom area (m²)
// Truncated table; for areas > 1000 m² use formula NL = 27 × (A/1000)
function minLocations(areaM2: number): number {
  if (areaM2 <= 0) return 0;
  if (areaM2 <= 2)    return 1;
  if (areaM2 <= 4)    return 2;
  if (areaM2 <= 6)    return 3;
  if (areaM2 <= 8)    return 4;
  if (areaM2 <= 10)   return 5;
  if (areaM2 <= 24)   return 6;
  if (areaM2 <= 28)   return 7;
  if (areaM2 <= 32)   return 8;
  if (areaM2 <= 36)   return 9;
  if (areaM2 <= 52)   return 10;
  if (areaM2 <= 56)   return 11;
  if (areaM2 <= 64)   return 12;
  if (areaM2 <= 68)   return 13;
  if (areaM2 <= 72)   return 14;
  if (areaM2 <= 76)   return 15;
  if (areaM2 <= 104)  return 16;
  if (areaM2 <= 108)  return 17;
  if (areaM2 <= 116)  return 18;
  if (areaM2 <= 148)  return 19;
  if (areaM2 <= 156)  return 20;
  if (areaM2 <= 192)  return 21;
  if (areaM2 <= 232)  return 22;
  if (areaM2 <= 276)  return 23;
  if (areaM2 <= 352)  return 24;
  if (areaM2 <= 436)  return 25;
  if (areaM2 <= 636)  return 26;
  if (areaM2 <= 1000) return 27;
  return Math.ceil(27 * (areaM2 / 1000));
}

// Industry-standard cross-references
// EU GMP Annex 1 (2022) Table 1 maximum particle limits map approximately to ISO 14644-1 classes.
// Annex 1 grades are NOT one-to-one ISO classes — they distinguish "at rest" vs "in operation"
// states with different particle limits, and impose additional microbial monitoring requirements.
const EQUIVALENTS: Record<IsoClass, { fed209e?: string; eu?: string; use: string }> = {
  1: { use: "Research / advanced microelectronics — extreme cleanliness rarely seen in production." },
  2: { use: "Advanced semiconductor lithography." },
  3: { fed209e: "Class 1",      use: "Semiconductor wafer fabs (legacy ULSI)." },
  4: { fed209e: "Class 10",     use: "Photomask production, advanced semiconductor." },
  5: { fed209e: "Class 100",   eu: "EU GMP Grade A (in operation) · Grade B (at rest)", use: "Aseptic processing — sterile fill, open product. EU GMP Grade A is the only grade requiring ISO 5 in operation." },
  6: { fed209e: "Class 1,000",                                                            use: "Intermediate semiconductor and advanced device assembly. No direct EU GMP equivalent." },
  7: { fed209e: "Class 10,000", eu: "EU GMP Grade B (in operation) · Grade C (at rest)", use: "Background to Grade A aseptic core; clean device assembly." },
  8: { fed209e: "Class 100,000",eu: "EU GMP Grade C (in operation) · Grade D (at rest)", use: "Sterile preparation support; many implantable medical device assembly rooms." },
  9: {                          eu: "EU GMP Grade D (in operation) — informative only",   use: "Less critical operations during manufacture of sterile products; controlled but loosely classed." },
};

const PARTICLE_SIZES = ["0.1", "0.2", "0.3", "0.5", "1.0", "5.0"] as const;

export default function Iso14644Cleanroom() {
  const [cls, setCls]     = useState<IsoClass>(7);
  const [areaM2, setArea] = useState<string>("50");

  const limits = LIMITS[cls];
  const sampleLocations = useMemo(() => {
    const a = parseFloat(areaM2);
    return Number.isFinite(a) && a > 0 ? minLocations(a) : 0;
  }, [areaM2]);

  const eq = EQUIVALENTS[cls];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="ISO 14644-1 Cleanroom Class Calculator"
        description="Licensed ISO 14644-1:2015 cleanroom particle concentration limits and minimum sample location calculator. ISO 1–9 with FED-209E and EU GMP equivalents."
        path="/iso-14644-cleanroom"
      />

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <Wind className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl md:text-3xl font-bold">ISO 14644-1 Cleanroom Class</h1>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Particle concentration limits per <span className="font-mono text-foreground">ISO 14644-1:2015</span> Table 1
            and minimum sample location count per Annex A.4.2 — for cleanroom qualification and routine monitoring.
          </p>
        </header>

        <div className="grid md:grid-cols-2 gap-4">
          {/* CLASS PICKER */}
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">ISO Class</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([1, 2, 3, 4, 5, 6, 7, 8, 9] as IsoClass[]).map(c => (
                <button
                  key={c}
                  onClick={() => setCls(c)}
                  className={`px-3 py-2 rounded-lg border text-sm font-mono font-bold transition-colors ${
                    cls === c
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                      : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
                  }`}
                >
                  ISO {c}
                </button>
              ))}
            </div>
          </div>

          {/* AREA INPUT */}
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Cleanroom / Zone Area</div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                step="any"
                value={areaM2}
                onChange={e => setArea(e.target.value)}
                className="flex-1 bg-background border border-border rounded-lg px-3 py-2 font-mono text-sm focus:border-emerald-500/50 outline-none"
              />
              <span className="text-xs font-mono text-muted-foreground">m²</span>
            </div>
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
              <div className="text-[13px] font-mono uppercase tracking-wider text-emerald-300/70">Min. Sample Locations</div>
              <div className="text-2xl font-mono font-bold text-emerald-300">{sampleLocations}</div>
              <div className="text-[13px] text-emerald-300/60 mt-0.5">ISO 14644-1:2015 §A.4.2</div>
            </div>
          </div>
        </div>

        {/* PARTICLE LIMITS */}
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">
            Maximum Particles / m³ — ISO {cls}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left p-2 font-mono text-muted-foreground">Particle ≥ size</th>
                  <th className="text-right p-2 font-mono text-muted-foreground">Max concentration</th>
                </tr>
              </thead>
              <tbody>
                {PARTICLE_SIZES.map(sz => {
                  const v = limits[sz];
                  return (
                    <tr key={sz} className="border-b border-border/50">
                      <td className="p-2 font-mono text-foreground">{sz} µm</td>
                      <td className="p-2 text-right font-mono">
                        {v != null
                          ? <span className="text-emerald-300 font-bold">{v.toLocaleString()}</span>
                          : <span className="text-muted-foreground/50">— not specified —</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* CROSS-REFERENCE */}
        <div className="bg-card border border-border rounded-xl p-4 space-y-2">
          <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Cross-Reference</div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-muted-foreground">FED-STD-209E (legacy US)</div>
              <div className="font-mono text-foreground">{eq.fed209e ?? "— not equivalent —"}</div>
            </div>
            <div>
              <div className="text-muted-foreground">EU GMP Annex 1</div>
              <div className="font-mono text-foreground">{eq.eu ?? "— not equivalent —"}</div>
            </div>
          </div>
          <div className="pt-2 border-t border-border">
            <div className="text-xs text-muted-foreground">Typical use</div>
            <div className="text-sm">{eq.use}</div>
          </div>
        </div>

        <div className="bg-card/50 border border-border rounded-xl p-4 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-foreground font-semibold">Standard reference:</span> ISO 14644-1:2015 — Cleanrooms
              and associated controlled environments — Part 1: Classification of air cleanliness by particle
              concentration. Limits are for the considered particle size in the &quot;at rest&quot; or &quot;operational&quot;
              occupancy state as specified in the Cleanroom Qualification protocol. EU GMP Annex 1 (2022) grades
              map approximately to ISO classes but are not one-to-one — Annex 1 distinguishes &quot;at rest&quot;
              vs &quot;in operation&quot; particle limits separately and imposes additional microbial monitoring
              requirements (settle plates, contact plates, glove prints, active air sampling).
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
