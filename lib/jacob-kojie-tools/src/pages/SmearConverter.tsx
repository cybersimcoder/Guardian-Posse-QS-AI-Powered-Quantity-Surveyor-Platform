/**
 * Smear → Waste Class
 *
 * Converts surface smear (swipe) results in dpm/100cm² to volumetric
 * concentration in Ci/m³ for 10 CFR 61 Waste Classification (Class A/B/C/GTCC).
 * Accounts for smear efficiency, contamination depth, and material density.
 * Accepts pre-loaded input from the Smear Analysis Calculator via localStorage bridge.
 */
import { useState, useMemo, useEffect } from "react";
import { Atom, AlertTriangle, Info, ArrowRight, Copy, CheckCheck, X } from "lucide-react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import RegGuideCallout from "@/components/RegGuideCallout";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeSmear, bridgeSmearInput } from "@/lib/calcDataBridge";
import GuardianContextBanner from "@/components/GuardianContextBanner";
import { useLocation } from "wouter";
import SiteMeta from "@/components/SiteMeta";

// ── 10 CFR 61.55 class limits for result annotation ──────────────────────────
const CLASS_LIMITS: Record<string, { classA: number; classB: number | null; classC: number | null }> = {
  "H-3":   { classA: 40,    classB: null, classC: null  },
  "C-14":  { classA: 8,     classB: null, classC: 80    },
  "Fe-55": { classA: 960,   classB: null, classC: null  },
  "Mn-54": { classA: 7.6,   classB: null, classC: null  },
  "Co-60": { classA: 700,   classB: null, classC: null  },
  "Ni-59": { classA: 22,    classB: null, classC: 220   },
  "Ni-63": { classA: 3.5,   classB: 70,   classC: 700   },
  "Sr-90": { classA: 0.04,  classB: 150,  classC: 7000  },
  "Nb-94": { classA: 0.02,  classB: null, classC: 0.2   },
  "Tc-99": { classA: 0.3,   classB: null, classC: 3     },
  "I-129": { classA: 0.008, classB: null, classC: 0.08  },
  "Cs-137":{ classA: 1,     classB: 44,   classC: 4600  },
  "Ra-226":{ classA: 0.1,   classB: null, classC: 3     },
  "Other": { classA: Infinity, classB: null, classC: null },
};

const MATERIAL_DENSITY: Record<string, number> = {
  "Concrete / masonry": 2.3,
  "Soil / backfill":    1.5,
  "Metal / hardware":   7.8,
  "Water / liquid":     1.0,
  "Plastic / labware":  1.2,
  "Drywall / gypsum":   0.85,
  "Mixed solid waste":  1.0,
};

type InputMode = "dpm" | "cpm" | "bq";

const CLASS_COLOR: Record<string, string> = {
  "Exempt":   "#51cf66",
  "Class A":  "var(--clr-ok)",
  "Class B":  "var(--clr-warning)",
  "Class C":  "#FF6B00",
  "GTCC":     "#ff4757",
};

function classify(limits: { classA: number; classB: number | null; classC: number | null }, c: number): string {
  if (c <= 0)              return "Exempt";
  if (c <= limits.classA * 0.1) return "Exempt";
  if (c <= limits.classA)  return "Class A";
  if (limits.classB != null && c <= limits.classB) return "Class B";
  if (limits.classC != null && c <= limits.classC) return "Class C";
  if (limits.classB == null && limits.classC == null && c > limits.classA) return "Class C"; // Table 2 nuclides with no column 2/3 per 10 CFR 61.55
  return "GTCC";
}

function fmtSci(v: number, sig = 4): string {
  if (v === 0) return "0";
  if (v < 0.0001 || v >= 1e6) return v.toExponential(sig - 1);
  if (v < 0.01) return v.toFixed(6);
  return parseFloat(v.toPrecision(sig)).toString();
}

export default function SmearConverter() {
  const [, setLoc] = useLocation();

  // Inputs
  const [nuclide,   setNuclide]   = useState("H-3");
  const [inputMode, setInputMode] = useState<InputMode>("dpm");
  const [rawInput,  setRawInput]  = useState(""); // dpm/100cm², cpm, or Bq/100cm²
  const [detEff,    setDetEff]    = useState("0.25");   // detector efficiency (cpm→dpm)
  const [smearEff,  setSmearEff]  = useState("0.10");   // fraction picked up by smear
  const [depth,     setDepth]     = useState("0.5");    // contamination depth (cm)
  const [material,  setMaterial]  = useState("Concrete / masonry");
  const [copied,    setCopied]    = useState(false);
  const [bridgeBanner, setBridgeBanner] = useState<{ dpm: number; label: string } | null>(null);

  // Load pre-filled data from Smear Analysis Calculator
  useEffect(() => {
    const bridgeData = bridgeSmearInput.load();
    if (bridgeData && bridgeData.dpmPer100 > 0) {
      setRawInput(String(Math.round(bridgeData.dpmPer100 * 100) / 100));
      setInputMode("dpm");
      setBridgeBanner({ dpm: bridgeData.dpmPer100, label: bridgeData.groupLabel });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!rawInput) return;
    trackCalcUse("smear-converter");
  }, [rawInput]);

  const density = MATERIAL_DENSITY[material] ?? 1.0;
  const detEffN  = Math.max(0.001, Math.min(1, parseFloat(detEff)  || 0.25));
  const smearEffN = Math.max(0.001, Math.min(1, parseFloat(smearEff) || 0.10));
  const depthCm  = Math.max(0.001, parseFloat(depth) || 0.5);
  const raw      = parseFloat(rawInput) || 0;

  // Convert raw input to dpm/100cm²
  const dpm100 = useMemo(() => {
    if (raw <= 0) return 0;
    switch (inputMode) {
      case "dpm": return raw;
      case "cpm": return raw / detEffN;
      case "bq":  return raw * 60; // 1 Bq = 60 dpm/min... wait: 1 Bq = 1 dis/s = 60 dpm, but Bq/100cm² → dpm/100cm²
      default:    return raw;
    }
  }, [raw, inputMode, detEffN]);

  // Apply smear efficiency: actual surface activity
  // dpm/100cm² measured = actual_dpm/100cm² × smear_efficiency
  // → actual_dpm/100cm² = measured / smear_efficiency
  const actualDpm100cm2 = dpm100 / smearEffN;

  // Convert surface activity to volumetric concentration
  // actualDpm/cm² = actualDpm100cm² / 100
  // actualDpm/cm³ = actualDpm/cm² / depth_cm
  // Ci/m³ = dpm/cm³ × 1e6 cm³/m³ / (2.22e12 dpm/Ci)
  const actualDpmCm2 = actualDpm100cm2 / 100;
  const actualDpmCm3 = actualDpmCm2 / depthCm;
  const ciM3 = actualDpmCm3 * 1e6 / 2.22e12;

  // Convert to μCi/g
  // μCi/g = (Ci/m³) / density_g_cm3 (derivation: Ci/m³ ÷ (density g/cm³) = Ci/m³ ÷ (density × 1e6 g/m³) = ... 
  // actually: μCi/g = Ci/m³ × 1e6 μCi/Ci / (density g/cm³ × 1e6 cm³/m³) = Ci/m³ / density)
  const uciG = ciM3 / density;

  useEffect(() => {
    if (raw > 0 && ciM3 > 0) bridgeSmear.save({ nuclide, ciM3, uciG, material });
  }, [raw, nuclide, ciM3, uciG, material]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bq/m³
  const bqM3 = ciM3 * 3.7e10;

  // Compare to 10 CFR 61 limits
  const limits = CLASS_LIMITS[nuclide] ?? CLASS_LIMITS["Other"];
  const wasteClass = classify(limits, ciM3);
  const fracA = limits.classA < Infinity ? ciM3 / limits.classA : 0;

  const handleCopy = () => {
    navigator.clipboard.writeText(fmtSci(ciM3));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const KUMC_PRESETS = [
    { label: "H-3 KUMC scan (typical)",  nuclide: "H-3",  dpm: "5000",  depth: "0.5", mat: "Concrete / masonry" },
    { label: "C-14 KUMC scan (typical)", nuclide: "C-14", dpm: "2000",  depth: "0.5", mat: "Concrete / masonry" },
  ];

  const applyPreset = (p: typeof KUMC_PRESETS[0]) => {
    setNuclide(p.nuclide);
    setRawInput(p.dpm);
    setInputMode("dpm");
    setDepth(p.depth);
    setMaterial(p.mat);
  };

  return (
    <>
      <SiteMeta
        title="Smear → Waste Class — Surface Activity to Ci/m³ | 10 CFR 61 | Nuclear D&D | Kojie"
        description="Licensed smear (swipe) result converter for nuclear decommissioning. Converts surface activity in dpm/100cm² to volumetric concentration in Ci/m³ for 10 CFR 61 waste classification. Accounts for smear efficiency, contamination depth, and material density."
        keywords="smear converter nuclear, swipe test dpm to Ci/m3, surface activity concentration calculator, nuclear smear efficiency, dpm 100cm2 to Ci m3, 10 CFR 61 waste classification input, radiological smear calculation"
        canonical="https://kojie.works/kojie-tools/smear-converter"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Smear-to-Concentration Converter",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Converts smear/swipe results (dpm/100cm²) to volumetric activity (Ci/m³) for 10 CFR 61 waste classification. Adjusts for smear efficiency, decontamination depth, and material density.",
            "url": "https://kojie.works/kojie-tools/smear-converter",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Smear Converter", "item": "https://kojie.works/kojie-tools/smear-converter" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-violet-500/40 bg-violet-500/10 text-violet-400 font-mono text-xs uppercase tracking-wider mb-6">
            <Atom className="w-3.5 h-3.5" />
            Step 2 of HP Workflow · dpm/100cm² → Ci/m³ → 10 CFR 61
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Smear → Waste Class
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Convert surface smear (swipe) readings in dpm/100cm² to volumetric activity (Ci/m³) for
            10 CFR 61 Waste Classification (Class A/B/C/GTCC). Picks up the max reading from Smear Analysis automatically.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        <RegGuideCallout
          blogSlug="smear-surface-activity-to-waste-classification"
          title="Smear Survey to Waste Classification: Converting dpm/100cm² to 10 CFR 61 Class A/B/C"
          citation="10 CFR 61.55 / NUREG-1757"
        />

        {/* B15 — Guardian QS project context (reverse-direction bridge) */}
        <GuardianContextBanner
          canApply={(c) => !!c.primaryIsotope && Object.prototype.hasOwnProperty.call(CLASS_LIMITS, c.primaryIsotope)}
          onApply={(c) => { if (c.primaryIsotope) setNuclide(c.primaryIsotope); }}
          applyLabel="Use this nuclide"
          describe={(c, enabled) => enabled
            ? <>Project's primary isotope is <span className="font-mono text-emerald-300">{c.primaryIsotope}</span> — apply to set the radionuclide for waste classification under 10 CFR 61.55.</>
            : c.primaryIsotope
              ? <>Project's primary isotope <span className="font-mono">{c.primaryIsotope}</span> is not in the 10 CFR 61.55 Table 1/2 list this calculator supports — pick the nearest applicable nuclide manually.</>
              : <>This project has no primary isotope set — open the Project Data Hub in Guardian QS to add one.</>}
        />

        {/* Bridge banner — auto-loaded from Smear Analysis */}
        {bridgeBanner && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-violet-500/8 border border-violet-500/25">
            <div className="flex items-center gap-2.5">
              <ArrowRight className="w-4 h-4 text-violet-400 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-violet-300">Loaded from Smear Analysis</p>
                <p className="text-[13px] text-muted-foreground">Max detected: {bridgeBanner.dpm.toLocaleString(undefined, { maximumFractionDigits: 1 })} dpm/100cm² · {bridgeBanner.label} group · Input pre-filled below</p>
              </div>
            </div>
            <button onClick={() => setBridgeBanner(null)} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Method */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-4">
            <Info className="w-3.5 h-3.5" /> Conversion Method
          </div>
          <div className="rounded-xl bg-muted/40 border border-border px-6 py-4 font-mono text-xs space-y-1.5 leading-relaxed">
            <div><span className="text-muted-foreground">Step 1 — Correct for smear efficiency:</span>  actual dpm/100cm² = measured / η<span className="text-[13px]">smear</span></div>
            <div><span className="text-muted-foreground">Step 2 — Convert to linear surface density:</span>  dpm/cm² = actual dpm/100cm² ÷ 100</div>
            <div><span className="text-muted-foreground">Step 3 — Convert to volumetric:</span>  dpm/cm³ = dpm/cm² ÷ depth (cm)</div>
            <div><span className="text-muted-foreground">Step 4 — Convert to Ci/m³:</span>  Ci/m³ = dpm/cm³ × 10⁶ ÷ 2.22×10¹²</div>
            <div><span className="text-muted-foreground">Step 5 — Convert to μCi/g:</span>  μCi/g = Ci/m³ ÷ ρ (g/cm³)</div>
          </div>
        </div>

        {/* Inputs */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display font-bold text-lg">Smear Measurement Input</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Enter the measured result and survey parameters</p>
            </div>
            <div className="flex gap-2">
              {KUMC_PRESETS.map(p => (
                <button key={p.label} onClick={() => applyPreset(p)}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-mono border font-bold transition-all hover:opacity-80"
                  style={{ background: "#7c3aed15", borderColor: "#7c3aed40", color: "#a78bfa" }}>
                  {p.nuclide} preset
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Left: smear inputs */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Radionuclide</label>
                <select value={nuclide} onChange={e => setNuclide(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-muted/30 text-sm font-mono appearance-none focus:outline-none focus:ring-2 focus:ring-violet-500/30">
                  {Object.keys(CLASS_LIMITS).map(s => <option key={s}>{s}</option>)}
                </select>
              </div>

              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Input Unit</label>
                <div className="flex rounded-xl border border-border overflow-hidden">
                  {([["dpm", "dpm/100cm²"], ["cpm", "cpm/100cm²"], ["bq", "Bq/100cm²"]] as const).map(([m, label]) => (
                    <button key={m} onClick={() => setInputMode(m)}
                      className={`flex-1 py-2 text-xs font-mono transition-all ${inputMode === m ? "bg-violet-500/20 text-violet-300" : "text-muted-foreground hover:text-foreground"}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">
                  Measured Result ({inputMode === "dpm" ? "dpm/100cm²" : inputMode === "cpm" ? "cpm/100cm²" : "Bq/100cm²"})
                </label>
                <input type="number" min="0" step="any"
                  value={rawInput}
                  onChange={e => setRawInput(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30" />
              </div>

              {inputMode === "cpm" && (
                <div>
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">
                    Detector Efficiency (0–1)
                  </label>
                  <input type="number" min="0.001" max="1" step="0.01"
                    value={detEff}
                    onChange={e => setDetEff(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30" />
                  <p className="text-[13px] text-muted-foreground mt-1">e.g. 0.25 = 25% (check instrument calibration record)</p>
                </div>
              )}
            </div>

            {/* Right: material and geometry */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Smear Efficiency (η)</label>
                <input type="number" min="0.01" max="1" step="0.01"
                  value={smearEff}
                  onChange={e => setSmearEff(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30" />
                <p className="text-[13px] text-muted-foreground mt-1">
                  MARSSIM default = 0.10 (10%). May be 0.20 for loose surface contamination.
                </p>
              </div>

              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Contamination Depth (cm)</label>
                <input type="number" min="0.001" step="0.1"
                  value={depth}
                  onChange={e => setDepth(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30" />
                <p className="text-[13px] text-muted-foreground mt-1">
                  Surface decon: ~0.5 cm. Floor concrete: ~1–2 cm. Core drilling required for deeper.
                </p>
              </div>

              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Material</label>
                <select value={material} onChange={e => setMaterial(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-muted/30 text-sm appearance-none focus:outline-none focus:ring-2 focus:ring-violet-500/30">
                  {Object.entries(MATERIAL_DENSITY).map(([m, d]) => (
                    <option key={m}>{m} (ρ = {d} g/cm³)</option>
                  ))}
                </select>
                <p className="text-[13px] text-muted-foreground mt-1">Density = {density} g/cm³</p>
              </div>
            </div>
          </div>
        </div>

        {/* Results */}
        {raw > 0 && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-6">
            <h3 className="font-display font-bold text-lg">Conversion Result</h3>

            {/* Primary output */}
            <div className="grid md:grid-cols-3 gap-4">
              {[
                { label: "Volumetric Activity", value: fmtSci(ciM3), unit: "Ci/m³", primary: true },
                { label: "Specific Activity",   value: fmtSci(uciG), unit: "μCi/g" },
                { label: "SI Volumetric",        value: fmtSci(bqM3), unit: "Bq/m³" },
              ].map((r, i) => (
                <div key={i} className={`rounded-xl p-4 border ${r.primary ? "border-violet-500/40 bg-violet-500/8" : "border-border bg-muted/20"}`}>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{r.label}</p>
                  <p className={`text-2xl font-display font-black ${r.primary ? "text-violet-300" : "text-foreground"}`}>
                    {r.value}
                  </p>
                  <p className="text-xs text-muted-foreground">{r.unit}</p>
                </div>
              ))}
            </div>

            {/* Conversion steps */}
            <div className="rounded-xl bg-muted/30 border border-border px-5 py-4 font-mono text-xs space-y-1.5 text-muted-foreground">
              <div>Measured: <span className="text-foreground">{fmtSci(dpm100)} dpm/100cm²</span></div>
              <div>÷ smear efficiency ({(smearEffN * 100).toFixed(0)}%) → actual surface: <span className="text-foreground">{fmtSci(actualDpm100cm2)} dpm/100cm²</span></div>
              <div>÷ 100 → <span className="text-foreground">{fmtSci(actualDpmCm2)} dpm/cm²</span></div>
              <div>÷ {depthCm} cm → <span className="text-foreground">{fmtSci(actualDpmCm3)} dpm/cm³</span></div>
              <div>× 10⁶ ÷ 2.22×10¹² → <span className="text-violet-300 font-bold">{fmtSci(ciM3)} Ci/m³</span></div>
            </div>

            {/* Waste class result */}
            {nuclide !== "Other" && (
              <div className="rounded-xl border p-4 flex items-center justify-between"
                style={{ background: `${CLASS_COLOR[wasteClass]}10`, borderColor: `${CLASS_COLOR[wasteClass]}40` }}>
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">
                    10 CFR 61 Class (single nuclide, {nuclide})
                  </p>
                  <div className="flex items-center gap-3">
                    <span className="text-2xl font-display font-black" style={{ color: CLASS_COLOR[wasteClass] }}>{wasteClass}</span>
                    {limits.classA < Infinity && (
                      <span className="text-xs text-muted-foreground">
                        {fmtSci(ciM3)} / {fmtSci(limits.classA)} Ci/m³ = {(fracA * 100).toFixed(2)}% of Class A limit
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border border-violet-500/40 text-violet-300 hover:bg-violet-500/10 transition-all">
                    {copied ? <><CheckCheck className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy Ci/m³</>}
                  </button>
                  <button onClick={() => setLoc("/waste-classification")}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border border-primary/40 text-primary hover:bg-primary/10 transition-all">
                    Waste Classifier <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Reference: common smear efficiencies */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <h3 className="font-display font-bold mb-4">Smear Efficiency Reference</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left py-2 pr-4">Surface condition</th>
                  <th className="text-right pr-4">Smear efficiency</th>
                  <th className="text-left">Notes</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Loose / transferable surface",         "20–30%", "Dry, non-fixed contamination" ],
                  ["Standard surface (MARSSIM default)",   "10%",    "NUREG-1575, §9.4 — use unless otherwise justified"],
                  ["Fixed contamination (concrete, paint)","5–10%",  "Paint filter test may be needed"],
                  ["Wet surface",                          "10–20%", "Higher transfer; wipe before smear"],
                  ["Rough / porous concrete",              "5–8%",   "Lower transfer from pores"],
                ].map(([surf, eff, note], i) => (
                  <tr key={i} className="border-b border-border/50">
                    <td className="py-2 pr-4 font-medium">{surf}</td>
                    <td className="text-right pr-4 font-mono text-violet-300">{eff}</td>
                    <td className="text-muted-foreground">{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Planning Tool Only.</strong> Smear efficiency values must be experimentally
            determined for each surface type and smear medium under your facility's Radiation Protection Program.
            The single-nuclide classification shown is for initial scoping only — multi-nuclide waste streams require
            full summing-fractions analysis per 10 CFR 61.55. Consult your HP/RSO before waste classification.
          </div>
        </div>

        <CalcLeadCapture hasResult={rawInput !== ""} source="smear-converter" />
      </div>
    </div>
    </>
  );
}
