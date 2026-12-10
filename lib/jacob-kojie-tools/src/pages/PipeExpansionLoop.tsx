import { useState, useMemo } from "react";
import { Sigma, Printer, Info, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}pipe-expansion-loop`;

// Pipe thermal expansion loop sizing
// ASME B31.1 / B31.3 guided cantilever method
// La = sqrt(3 × E × D_o × ΔL / S_a) / 12  (ft)
// where S_a = allowable stress range per ASME B31.3 §302.3.5

const MATERIALS = [
  { label: "Carbon Steel — A106 Gr B / A53",   alpha: 6.5e-6,  E: 27.5e6, Sa: 23000 },
  { label: "Low-Alloy Steel — A335 P11/P22",   alpha: 7.2e-6,  E: 27.0e6, Sa: 22500 },
  { label: "Stainless Steel — 304/316L",        alpha: 9.9e-6,  E: 28.0e6, Sa: 20000 },
  { label: "Chrome-Moly — A335 P91 (9Cr-1Mo)", alpha: 7.2e-6,  E: 26.5e6, Sa: 24500 },
  { label: "Copper — ASTM B88 / B306",          alpha: 9.3e-6,  E: 17.0e6, Sa: 16000 },
  { label: "HDPE — SDR 11 / SDR 17",            alpha: 78e-6,   E:  0.11e6, Sa: 1000 },
  { label: "FRP / GRP (epoxy filament)",         alpha: 12e-6,   E:  2.5e6, Sa: 5000 },
];

// Nominal pipe size → OD (in) per ASME B36.10
const PIPE_SIZES: { nps: string; OD: number }[] = [
  { nps: '½"',   OD: 0.840 },
  { nps: '¾"',   OD: 1.050 },
  { nps: '1"',   OD: 1.315 },
  { nps: '1¼"',  OD: 1.660 },
  { nps: '1½"',  OD: 1.900 },
  { nps: '2"',   OD: 2.375 },
  { nps: '2½"',  OD: 2.875 },
  { nps: '3"',   OD: 3.500 },
  { nps: '4"',   OD: 4.500 },
  { nps: '5"',   OD: 5.563 },
  { nps: '6"',   OD: 6.625 },
  { nps: '8"',   OD: 8.625 },
  { nps: '10"',  OD: 10.750 },
  { nps: '12"',  OD: 12.750 },
  { nps: '14"',  OD: 14.000 },
  { nps: '16"',  OD: 16.000 },
  { nps: '18"',  OD: 18.000 },
  { nps: '20"',  OD: 20.000 },
  { nps: '24"',  OD: 24.000 },
];

type LoopType = "L-loop" | "U-loop" | "Z-loop";

export default function PipeExpansionLoop() {
  const [matIdx,    setMatIdx]    = useState(0);
  const [sizeIdx,   setSizeIdx]   = useState(6);  // 2½" default
  const [Tinst,     setTinst]     = useState("70");
  const [Toper,     setToper]     = useState("350");
  const [Lft,       setLft]       = useState("100");
  const [loopType,  setLoopType]  = useState<LoopType>("L-loop");
  const [customSa,  setCustomSa]  = useState("");

  const res = useMemo(() => {
    const mat  = MATERIALS[matIdx];
    const pipe = PIPE_SIZES[sizeIdx];
    const Ti   = parseFloat(Tinst) || 70;
    const To   = parseFloat(Toper) || 350;
    const L    = parseFloat(Lft) || 0;
    const Sa   = parseFloat(customSa) || mat.Sa;

    if (L <= 0 || pipe.OD <= 0 || Sa <= 0) return null;

    const dT   = To - Ti;                        // °F
    const dL   = mat.alpha * L * 12 * dT;        // inches (L in ft → in ×12)
    const dLin = dL;                              // total thermal growth (in)
    const dLft = dL / 12;                         // in feet

    // Guided cantilever: La (ft) = sqrt(3 × E × D × δ / S_a) / 12
    const D    = pipe.OD;                         // inches
    const La   = Math.sqrt(3 * mat.E * D * dLin / Sa) / 12; // ft, one leg

    // For U-loop: each leg = La; for Z-loop: total = 2×La
    const legLength = loopType === "U-loop" ? La * 1.15 : loopType === "Z-loop" ? La : La;

    // Thermal stress without loop (anchor-to-anchor, fully restrained)
    const sigmaRestrained = mat.E * mat.alpha * dT; // psi
    const sigmaKsi        = sigmaRestrained / 1000;

    // Reaction force per anchor for L-loop (simplified)
    // F = 3EI·δ/La³  — not computed here (requires moment of inertia)

    const overLimit = sigmaRestrained > Sa * 1.5;
    const dT_max    = Sa / (mat.E * mat.alpha); // max ΔT before loop needed

    return {
      dT, dLin, dLft, La, legLength, sigmaKsi, overLimit, dT_max, Sa,
    };
  }, [matIdx, sizeIdx, Tinst, Toper, Lft, loopType, customSa]);

  return (
    <>
      <SiteMeta
        title="Pipe Expansion Loop Calculator — ASME B31.3 Thermal Growth | Kojie Tools"
        description="Calculate pipe thermal expansion and required expansion loop leg length per ASME B31.1/B31.3 guided cantilever method. Supports carbon steel, stainless, chrome-moly, copper, HDPE. L-loop, U-loop, and Z-loop configurations."
        keywords="pipe expansion loop calculator, thermal expansion loop sizing, ASME B31.3 expansion loop, pipe thermal growth calculator, guided cantilever method, pipe loop sizing, thermal expansion pipefitter"
        canonical={canonical}
        jsonLd={[{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Kojie Tools", item: "https://kojie.works/kojie-tools/" },
            { "@type": "ListItem", position: 2, name: "Pipe Expansion Loop", item: canonical },
          ],
        }]}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-3xl mx-auto px-4 py-10">

          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-lg bg-orange-500/10 border border-orange-500/20">
                <Sigma className="w-5 h-5 text-orange-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest">Pipefitters</p>
                <h1 className="text-2xl font-bold text-foreground">Pipe Expansion Loop Sizing</h1>
              </div>
            </div>
            <p className="text-muted-foreground text-sm mt-1">
              ASME B31.1 / B31.3 guided cantilever method. Calculates thermal growth between anchors and the required loop leg length to keep stress within the allowable stress range.
            </p>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 mb-5 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Pipe & Material</h2>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Pipe Material</label>
              <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={matIdx} onChange={e => setMatIdx(Number(e.target.value))}>
                {MATERIALS.map((m, i) => <option key={i} value={i}>{m.label}</option>)}
              </select>
              <div className="grid grid-cols-3 gap-3 mt-2 text-xs text-muted-foreground bg-muted/20 rounded-lg p-2">
                <span>α = {(MATERIALS[matIdx].alpha * 1e6).toFixed(1)} μin/in·°F</span>
                <span>E = {(MATERIALS[matIdx].E / 1e6).toFixed(1)} Mpsi</span>
                <span>S<sub>a</sub> = {MATERIALS[matIdx].Sa.toLocaleString()} psi (default)</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Nominal Pipe Size (NPS)</label>
                <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={sizeIdx} onChange={e => setSizeIdx(Number(e.target.value))}>
                  {PIPE_SIZES.map((p, i) => <option key={i} value={i}>NPS {p.nps} — OD {p.OD}"</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Custom S<sub>a</sub> Override (psi)</label>
                <input type="number" min="1000" max="50000" placeholder={`Default: ${MATERIALS[matIdx].Sa.toLocaleString()}`}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                  value={customSa} onChange={e => setCustomSa(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">Leave blank to use material default</p>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 mb-5 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Temperature & Geometry</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Installation Temp (°F)</label>
                <input type="number" min="-50" max="200" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={Tinst} onChange={e => setTinst(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Operating Temp (°F)</label>
                <input type="number" min="-200" max="1500" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={Toper} onChange={e => setToper(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Pipe Run between Anchors (ft)</label>
                <input type="number" min="5" max="1000" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={Lft} onChange={e => setLft(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Loop Configuration</label>
              <div className="grid grid-cols-3 gap-3">
                {(["L-loop", "U-loop", "Z-loop"] as LoopType[]).map(lt => (
                  <button key={lt} onClick={() => setLoopType(lt)}
                    className={`py-2 rounded-lg border text-sm font-medium transition-colors ${loopType === lt ? "bg-orange-500/10 border-orange-500/50 text-orange-400" : "border-border text-muted-foreground hover:border-orange-500/30"}`}>
                    {lt}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3 mt-2 text-xs text-muted-foreground">
                <span>One-leg offset. Common in straight runs.</span>
                <span>Two parallel legs. More room, lower stress.</span>
                <span>Offset in both axes. Complex routing.</span>
              </div>
            </div>
          </div>

          {res && (
            <div className="bg-card border border-border rounded-xl p-6 mb-5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-4">Expansion Loop Results</h2>

              {res.overLimit && (
                <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-4 text-red-400 text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  High thermal stress detected ({res.sigmaKsi.toFixed(1)} ksi fully restrained). An expansion loop or expansion joint is required. Loop leg length below assumes the guided cantilever method with S<sub>a</sub> = {res.Sa.toLocaleString()} psi.
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Temperature Rise ΔT</div>
                  <div className="text-xl font-bold text-foreground">{res.dT > 0 ? "+" : ""}{res.dT.toFixed(0)} <span className="text-sm font-normal text-muted-foreground">°F</span></div>
                </div>
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Thermal Growth ΔL</div>
                  <div className="text-xl font-bold text-foreground">{res.dLin.toFixed(3)} <span className="text-sm font-normal text-muted-foreground">in</span></div>
                  <div className="text-xs text-muted-foreground">{res.dLft.toFixed(4)} ft</div>
                </div>
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Thermal Stress (fully restrained)</div>
                  <div className="text-xl font-bold text-foreground">{res.sigmaKsi.toFixed(1)} <span className="text-sm font-normal text-muted-foreground">ksi</span></div>
                  <div className="text-xs text-muted-foreground">Without loop or expansion joint</div>
                </div>
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Max ΔT without loop</div>
                  <div className="text-xl font-bold text-foreground">{res.dT_max.toFixed(0)} <span className="text-sm font-normal text-muted-foreground">°F</span></div>
                  <div className="text-xs text-muted-foreground">Based on S<sub>a</sub> = {res.Sa.toLocaleString()} psi</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-primary/10 border border-primary/30 rounded-lg p-4">
                  <div className="text-xs text-primary uppercase tracking-widest mb-1">Required Loop Leg Length</div>
                  <div className="text-3xl font-bold text-primary">{res.legLength.toFixed(1)}</div>
                  <div className="text-sm text-muted-foreground">ft — {loopType} per guided cantilever (ASME B31.3)</div>
                </div>
                <div className="bg-secondary/10 border border-secondary/20 rounded-lg p-4">
                  <div className="text-xs text-secondary uppercase tracking-widest mb-1">
                    {loopType === "U-loop" ? "Each Leg (U-loop has 2 legs)" : "Total Offset Required"}
                  </div>
                  <div className="text-3xl font-bold text-secondary">
                    {loopType === "U-loop" ? res.legLength.toFixed(1) : res.La.toFixed(1)}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {loopType === "U-loop" ? "ft per leg (2 × leg = total loop width)" : "ft single leg offset"}
                  </div>
                </div>
              </div>

              <div className="mt-4 p-3 bg-muted/20 rounded-lg">
                <div className="text-xs text-muted-foreground font-mono">
                  La = √(3 × E × D<sub>o</sub> × ΔL / S<sub>a</sub>) / 12
                  {" = "}√(3 × {(MATERIALS[matIdx].E / 1e6).toFixed(1)}M × {PIPE_SIZES[sizeIdx].OD}" × {res.dLin.toFixed(3)}" / {res.Sa.toLocaleString()}) / 12
                  {" = "}<strong>{res.La.toFixed(2)} ft</strong>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 bg-muted/20 rounded-lg p-3 mb-5 text-xs text-muted-foreground">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              ASME B31.3 §319 / B31.1 §119 guided cantilever method. Provides the required leg length for the expansion absorber only — full flexibility analysis (Caesar II, AUTOPIPE) required for final design. Does not account for pressure thrust, weight, or wind loads on the loop. Add 10–15% safety margin on the loop leg for field fit-up. Cold spring not modeled.
            </span>
          </div>

          <DownloadGate toolName="pipe-expansion-loop">
            <button className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print Expansion Loop Summary
            </button>
          </DownloadGate>
        </div>
      </div>
    </>
  );
}
