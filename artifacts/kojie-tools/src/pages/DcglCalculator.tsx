import { useState, useEffect } from "react";
import { Calculator, CheckCircle2, AlertTriangle, Info, ChevronDown } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import RegGuideCallout from "@/components/RegGuideCallout";
import { PLATFORM_URL } from "@/lib/platform";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import FailCTA from "@/components/FailCTA";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeDcgl, bridgeNuclide } from "@/lib/calcDataBridge";
import GuardianContextBanner from "@/components/GuardianContextBanner";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import PrintButton from "@/components/PrintButton";
import NuclearAIPanel from "@/components/NuclearAIPanel";

const ISOTOPES = [
  { id: "C-14",   label: "Carbon-14 (C-14)",        dcglW: 5000,  unit: "dpm/100cm²", scannable: true,  halfLife: "5,730 years",      notes: "Direct scan or smear survey. DCGL_W per NUREG-1757 Vol. 2. Detectable with Ludlum 44-9 pancake GM probe (beta, 156 keV max)." },
  { id: "H-3",    label: "Tritium (H-3)",            dcglW: 15000, unit: "dpm/100cm²", scannable: false, halfLife: "12.3 years",        notes: "LSC ONLY — H-3 (18.6 keV beta) is NOT detectable by direct scanning. All H-3 measurements must use liquid scintillation counting per NUREG-1757 Vol.2 §3.4." },
  { id: "Cs-137", label: "Cesium-137 (Cs-137)",      dcglW: 8300,  unit: "dpm/100cm²", scannable: true,  halfLife: "30.2 years",        notes: "Gamma emitter (661.7 keV). Detectable by direct scan (GM or NaI). Common medical/industrial source." },
  { id: "Co-60",  label: "Cobalt-60 (Co-60)",        dcglW: 3700,  unit: "dpm/100cm²", scannable: true,  halfLife: "5.27 years",        notes: "Gamma emitter (1.17 & 1.33 MeV). Easily detectable. Common activation product in reactor decommissioning." },
  { id: "Sr-90",  label: "Strontium-90 (Sr-90)",     dcglW: 4200,  unit: "dpm/100cm²", scannable: true,  halfLife: "28.8 years",        notes: "Beta emitter (546 keV). Use pancake probe for surface survey. Y-90 daughter provides high-energy beta." },
  { id: "Tc-99",  label: "Technetium-99 (Tc-99)",    dcglW: 1100,  unit: "dpm/100cm²", scannable: true,  halfLife: "211,000 years",     notes: "Beta emitter (294 keV max). Long half-life — must plan for long-term disposal. Mobile in groundwater. Use thin-window GM or proportional counter. DCGL_W is a generic estimate — verify with site-specific RESRAD modeling." },
  { id: "U-238",  label: "Uranium-238 (U-238)",      dcglW: 15,    unit: "dpm/100cm²", scannable: false, halfLife: "4.47 billion yr",   notes: "Alpha emitter. Extremely low DCGL_W — alpha inhalation pathway dominates dose. Decay chain progeny (Th-234, Ra-226) add dose. Use ZnS alpha scintillation probe or alpha spectrometry. Cannot be detected by standard GM probes. DCGL_W is generic estimate; site-specific derivation required." },
  { id: "U-235",  label: "Uranium-235 (U-235)",      dcglW: 31,    unit: "dpm/100cm²", scannable: false, halfLife: "704 million yr",    notes: "Alpha + 185.7 keV gamma. Enriched/depleted uranium sites must use enrichment-specific DCGL. Gross gamma (1001 keV via Pa-234m) can be used for screening. Alpha spectrometry required for quantification." },
  { id: "Pu-239", label: "Plutonium-239 (Pu-239)",  dcglW: 3,     unit: "dpm/100cm²", scannable: false, halfLife: "24,110 years",      notes: "Alpha emitter. Extremely low DCGL_W — any detectable surface contamination is significant. Standard beta/gamma instruments CANNOT detect Pu-239. Requires alpha track detector or smear + alpha spectrometry. MARSSIM Class 1 mandatory for all Pu-239 areas." },
  { id: "Pu-240", label: "Plutonium-240 (Pu-240)",  dcglW: 3,     unit: "dpm/100cm²", scannable: false, halfLife: "6,563 years",       notes: "Alpha emitter. Co-present with Pu-239 in reactor-grade and weapons material. Alpha spectrum overlaps Pu-239 — high-resolution alpha spectrometry needed for isotopic separation. Same DCGL_W as Pu-239." },
  { id: "Am-241", label: "Americium-241 (Am-241)",  dcglW: 1,     unit: "dpm/100cm²", scannable: false, halfLife: "432 years",          notes: "Alpha emitter (+ 59.5 keV gamma). Decay product of Pu-241. DCGL_W is extremely low. The 59.5 keV gamma allows rough localization with a NaI detector, but LSC + alpha spectrometry required for quantification. Check for in-growth from Pu-241 decay." },
  { id: "Th-232", label: "Thorium-232 (Th-232)",    dcglW: 1,     unit: "dpm/100cm²", scannable: false, halfLife: "14 billion yr",     notes: "Alpha emitter in secular equilibrium with its decay chain (Ra-228, Ra-224). Total dose is much higher than Th-232 alone. Detect via progeny gamma lines (Tl-208 at 2.6 MeV, Bi-212). Smear + alpha spectrometry for surface contamination quantification." },
  { id: "Ra-226", label: "Radium-226 (Ra-226)",     dcglW: 1,     unit: "dpm/100cm²", scannable: false, halfLife: "1,600 years",       notes: "Alpha emitter with radon gas (Rn-222) progeny. Radon hazard requires continuous air monitoring in enclosed spaces. In equilibrium: detectable by gamma spec via Pb-214 (352 keV) and Bi-214 (609 keV). Common in NORM/TENORM, hospital radiography, and radium dial facilities." },
  { id: "Ni-63",  label: "Nickel-63 (Ni-63)",       dcglW: 18000, unit: "dpm/100cm²", scannable: true,  halfLife: "101 years",         notes: "Low-energy beta emitter (66 keV max). Common activation product in reactor steel. Detectable with thin-window GM or LSC. Higher DCGL_W due to very low beta energy — limited external dose." },
  { id: "Eu-152", label: "Europium-152 (Eu-152)",   dcglW: 2000,  unit: "dpm/100cm²", scannable: true,  halfLife: "13.5 years",        notes: "Gamma emitter. Activation product from concrete and structural steel in reactor facilities. Multiple gamma lines (122, 344, 779, 964, 1408 keV). Use NaI or HPGe for detection. Distinguish from Eu-154 with spectroscopy." },
  { id: "Eu-154", label: "Europium-154 (Eu-154)",   dcglW: 1000,  unit: "dpm/100cm²", scannable: true,  halfLife: "8.59 years",        notes: "Gamma emitter (harder spectrum than Eu-152). Higher dose contribution per unit activity. Common in graphite-moderated and concrete-shielded reactors. HPGe spectrometry required for isotope-specific quantification." },
  { id: "Mn-54",  label: "Manganese-54 (Mn-54)",    dcglW: 4000,  unit: "dpm/100cm²", scannable: true,  halfLife: "312 days",          notes: "Gamma emitter (834.8 keV, ~100% intensity). Short half-life — consider decay-in-storage. Activation product in stainless steel. Easily detectable with NaI or GM detector." },
  { id: "Fe-55",  label: "Iron-55 (Fe-55)",          dcglW: 50000, unit: "dpm/100cm²", scannable: false, halfLife: "2.73 years",        notes: "Low-energy X-ray emitter (5.9 keV). Cannot be detected by standard GM probes or most portable instruments. Requires liquid scintillation counting or X-ray proportional counter. High DCGL_W due to very short range of 5.9 keV X-rays." },
  { id: "I-129",  label: "Iodine-129 (I-129)",       dcglW: 30,    unit: "dpm/100cm²", scannable: false, halfLife: "15.7 million yr",   notes: "Beta + very low energy gamma. Extremely long half-life means any release has perpetual environmental consequences. Requires gamma spectrometry (39.6 keV line) or mass spectrometry (AMS/ICP-MS). Mobilizes in groundwater. Site-specific DCGL critical." },
  { id: "custom", label: "Custom Isotope (enter DCGL_W)", dcglW: 0, unit: "dpm/100cm²", scannable: true, halfLife: "—", notes: "Enter the site-specific DCGL_W approved by your Radiation Protection Supervisor and accepted by the NRC/EPA." },
];

const METHODS = [
  { id: "direct-scan", label: "Direct Scan Survey" },
  { id: "smear", label: "Smear / Wipe Survey" },
  { id: "lsc", label: "LSC (Liquid Scintillation Counting)" },
];

export default function DcglCalculator() {
  const params = useCalcParams();
  const [isotopeId, setIsotopeId] = useState(params.isotope ?? "C-14");
  const [method, setMethod] = useState(params.method ?? "direct-scan");
  const [measured, setMeasured] = useState(params.measured ?? "2840");
  const [customDcgl, setCustomDcgl] = useState(params.dcglw ?? "");
  const [areaInput, setAreaInput] = useState(params.area ?? "100");
  const [showDetails, setShowDetails] = useState(false);

  const isotope = ISOTOPES.find(i => i.id === isotopeId)!;
  const dcglW = isotopeId === "custom" ? Number(customDcgl) : isotope.dcglW;

  // H-3 + non-LSC = invalid
  const methodInvalid = isotopeId === "H-3" && method !== "lsc";

  // Scale DCGL_W by area
  const area = Math.max(1, Number(areaInput));
  const scaledDcgl = dcglW * (area / 100);
  const measuredVal = Number(measured);
  const hasResult = measured !== "" && !isNaN(measuredVal) && dcglW > 0 && !methodInvalid;
  const pass = hasResult && measuredVal <= scaledDcgl;
  const ratio = hasResult ? (measuredVal / scaledDcgl * 100).toFixed(1) : null;

  const dcglEngNote = hasResult && ratio ? (
    !pass
      ? `FAIL at ${ratio}% of DCGL_W — measured ${measuredVal.toLocaleString()} dpm exceeds the ${scaledDcgl.toLocaleString()} dpm clearance threshold for ${isotopeId}. Under MARSSIM NUREG-1575 and 10 CFR 20.1402, this survey unit cannot be released for unrestricted use. Required: (1) targeted decontamination at this location; (2) re-survey after decontamination with same or augmented sample size; (3) resubmit to the WRS statistical test. Document in a Non-Conformance Report per NUREG-1757 §3.7. Residual dose at current level: ${((measuredVal / scaledDcgl) * 25).toFixed(1)} mrem/yr vs. 25 mrem/yr NRC limit.`
    : Number(ratio) > 90
      ? `Marginal PASS at ${ratio}% of DCGL_W for ${isotopeId}. Measurement (${measuredVal.toLocaleString()} dpm) is within the limit (${scaledDcgl.toLocaleString()} dpm) but within 10% of exceedance. A single-point PASS does not constitute survey unit clearance — the governing decision is the WRS or Sign Test at unit level per NUREG-1575 Ch.9. Confirm sample size meets Table 4.1 minimums. Flag as an elevated data point in your Final Status Survey data package. Residual dose estimate: ${((measuredVal / scaledDcgl) * 25).toFixed(1)} mrem/yr.`
    : Number(ratio) > 50
      ? `PASS at ${ratio}% of DCGL_W for ${isotopeId}. Measurement (${measuredVal.toLocaleString()} dpm) is below the ${scaledDcgl.toLocaleString()} dpm clearance threshold. Record in your MARSSIM Data Summary Report. Run WRS or Sign Test at survey unit level to confirm unrestricted release eligibility. Residual dose estimate: ${((measuredVal / scaledDcgl) * 25).toFixed(1)} mrem/yr above background.`
      : `Clear PASS at ${ratio}% of DCGL_W for ${isotopeId}. Measurement (${measuredVal.toLocaleString()} dpm) is well below the clearance threshold. Residual dose estimated at ${((measuredVal / scaledDcgl) * 25).toFixed(1)} mrem/yr — well within the 25 mrem/yr NRC limit. Include in your Final Status Survey Summary for survey unit classification.`
  ) : undefined;

  useEffect(() => {
    if (hasResult) trackCalcUse("dcgl", { isotope: isotopeId, pass, ratio: ratio ?? undefined });
  }, [hasResult]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (hasResult) {
      bridgeDcgl.save({ isotope: isotopeId, dcglW, unit: "dpm/100cm²" });
      bridgeNuclide.save({ isotope: isotopeId, dcglW: typeof dcglW === "number" ? dcglW : parseFloat(String(dcglW)), dcglUnit: "dpm/100cm²", source: "dcgl-calculator" });
    }
  }, [hasResult, isotopeId, dcglW]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <SiteMeta
        title="DCGL Calculator — C-14, H-3, Nuclear Decommissioning | Kojie"
        description="Free DCGL calculator for nuclear decommissioning. Calculate Derived Concentration Guideline Levels for C-14 (5,000 dpm/100cm²) and H-3 (15,000 dpm/100cm²). Compare measurements to NRC 10 CFR 20.1402 unrestricted release criteria per MARSSIM NUREG-1575."
        keywords="DCGL calculator, derived concentration guideline level, C-14 DCGL, H-3 tritium DCGL, nuclear decommissioning calculator, NRC 10 CFR 20.1402, MARSSIM DCGL, unrestricted release criteria, NUREG-1757 DCGL"
        canonical="https://kojie.works/kojie-tools/dcgl-calculator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie DCGL Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Free DCGL_W calculator for C-14 (5,000 dpm/100cm²), H-3 (15,000 dpm/100cm²), and other isotopes. MARSSIM-aligned, 10 CFR 20.1402 compliant. Includes elevated measurement comparison (DCGL_EMC).",
            "url": "https://kojie.works/kojie-tools/dcgl-calculator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "DCGL Calculator", "item": "https://kojie.works/kojie-tools/dcgl-calculator" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "What is the DCGL_W for Carbon-14 (C-14)?",
                "acceptedAnswer": { "@type": "Answer", "text": "The DCGL_W for Carbon-14 is 5,000 dpm/100cm² (disintegrations per minute per 100 square centimetres) per NUREG-1757 Vol.2 and MARSSIM NUREG-1575 Rev.1. This value corresponds to the NRC 25 mrem/year unrestricted release criterion under 10 CFR 20.1402. C-14 can be detected directly using a Ludlum 44-9 pancake GM probe (156 keV maximum beta energy)." }
              },
              {
                "@type": "Question",
                "name": "What is the DCGL_W for Tritium (H-3)?",
                "acceptedAnswer": { "@type": "Answer", "text": "The DCGL_W for Tritium (H-3) is 15,000 dpm/100cm² per NUREG-1757 Vol.2. H-3 has a maximum beta energy of only 18.6 keV, making it undetectable by direct scanning instruments. All H-3 measurements must be performed using smear samples analysed by Liquid Scintillation Counting (LSC) per NUREG-1757 Section 3.4." }
              },
              {
                "@type": "Question",
                "name": "What is the difference between DCGL_W and DCGL_EMC?",
                "acceptedAnswer": { "@type": "Answer", "text": "DCGL_W (Weighted) is used for the Wilcoxon Rank Sum statistical test — it applies to the average contamination level across an entire survey unit. DCGL_EMC (Elevated Measurement Comparison) applies to individual measurements. Any single reading that exceeds DCGL_EMC causes an automatic survey unit failure, regardless of the WRS test result. DCGL_EMC is typically 3–10 times higher than DCGL_W depending on the survey unit class and isotope." }
              }
            ]
          }
        ]}
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Calculator className="w-3.5 h-3.5" />
            Precision Tool · Free Access · Pro: Print &amp; Export
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">DCGL Calculator</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Calculate Derived Concentration Guideline Levels (DCGL_W) and determine if your surface activity measurements meet NRC unrestricted release criteria under <strong className="text-foreground">10 CFR 20.1402</strong> and the MARSSIM methodology.
          </p>
        </div>

        <RegGuideCallout
          blogSlug="dcgl-calculator-guide"
          title="DCGL_W Calculator: How the NRC Derives the 25 mrem/yr Unrestricted Release Limit"
          citation="10 CFR 20.1402 / NUREG-1757"
        />

        {/* B15 — Guardian QS project context (reverse-direction bridge) */}
        <GuardianContextBanner
          canApply={(c) => {
            if (!c.primaryIsotope) return false;
            const v = c.dcglValues[c.primaryIsotope];
            const hasProjectDcgl = typeof v === "number" && Number.isFinite(v) && v > 0;
            // Enable only when apply would actually do something — either the
            // isotope is in our standard table OR a site-specific DCGL exists.
            return hasProjectDcgl || !!ISOTOPES.find(i => i.id === c.primaryIsotope);
          }}
          onApply={(c) => {
            const projectDcgl = c.dcglValues[c.primaryIsotope];
            const hasProjectDcgl = typeof projectDcgl === "number" && Number.isFinite(projectDcgl) && projectDcgl > 0;
            if (hasProjectDcgl) {
              // Site-specific DCGL always overrides generic table values.
              setIsotopeId("custom");
              setCustomDcgl(String(projectDcgl));
            } else {
              // No site-specific value — fall back to the standard table entry.
              const inList = ISOTOPES.find(i => i.id === c.primaryIsotope);
              if (inList) setIsotopeId(inList.id);
            }
          }}
          applyLabel="Use this isotope"
          describe={(c) => {
            const inList = ISOTOPES.find(i => i.id === c.primaryIsotope);
            const projectDcgl = c.dcglValues[c.primaryIsotope];
            const hasProjectDcgl = typeof projectDcgl === "number" && Number.isFinite(projectDcgl) && projectDcgl > 0;
            if (hasProjectDcgl) {
              return <>Project Data Hub has site-specific DCGL_W for <span className="font-mono text-emerald-300">{c.primaryIsotope}</span> = <span className="font-mono text-emerald-300">{projectDcgl.toLocaleString()}</span> {c.dcglUnits}. Apply to load via the Custom path — site-specific DCGLs always override generic NUREG-1757 table values for clearance decisions.</>;
            }
            if (inList) {
              return <>Project's primary isotope is <span className="font-mono text-emerald-300">{c.primaryIsotope}</span>. Apply to use the generic DCGL_W ({inList.dcglW.toLocaleString()} {inList.unit}) — replace with site-specific value as soon as your RESRAD modeling is complete.</>;
            }
            return <>Project's primary isotope <span className="font-mono">{c.primaryIsotope}</span> is not in the standard table; add a site-specific DCGL_W in the Project Data Hub then re-apply.</>;
          }}
        />

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">1</span>
              Input Parameters
            </h2>

            {/* Isotope */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Isotope / Radionuclide</label>
              <div className="relative">
                <select
                  value={isotopeId}
                  onChange={e => { setIsotopeId(e.target.value); setMethod("direct-scan"); }}
                  className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground appearance-none pr-8"
                >
                  {ISOTOPES.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
                </select>
                <ChevronDown className="absolute right-2.5 top-3 w-4 h-4 text-muted-foreground pointer-events-none" />
              </div>
              {isotopeId !== "custom" && (
                <p className="text-[13px] text-muted-foreground">{isotope.notes}</p>
              )}
            </div>

            {/* Custom DCGL */}
            {isotopeId === "custom" && (
              <div className="space-y-1.5">
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Custom DCGL_W (dpm/100cm²)</label>
                <input
                  type="number"
                  value={customDcgl}
                  onChange={e => setCustomDcgl(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground"
                />
                <p className="text-[13px] text-muted-foreground">Use the site-specific value approved by your RPS and NRC/KDHE.</p>
              </div>
            )}

            {/* H-3 warning */}
            {isotopeId === "H-3" && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-orange-500/5 border border-orange-500/20 text-xs text-orange-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span><strong>H-3 is NOT scannable.</strong> Tritium cannot be detected by direct scan methods. All H-3 surface activity measurements must use LSC (liquid scintillation counting). Selecting a scan method below will invalidate the calculation.</span>
              </div>
            )}

            {/* Measurement Method */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Measurement Method</label>
              <div className="space-y-2">
                {METHODS.filter(m => isotopeId === "H-3" ? m.id === "lsc" : true).map(m => (
                  <label key={m.id} className="flex items-center gap-3 cursor-pointer group">
                    <div
                      onClick={() => setMethod(m.id)}
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${method === m.id ? "border-primary bg-primary/20" : "border-border"}`}
                    >
                      {method === m.id && <div className="w-2 h-2 rounded-full bg-primary" />}
                    </div>
                    <span className={`text-sm ${method === m.id ? "text-foreground" : "text-muted-foreground"}`}>{m.label}</span>
                  </label>
                ))}
              </div>
              {methodInvalid && (
                <p className="text-xs text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> H-3 cannot be measured by scanning. Use LSC only.
                </p>
              )}
            </div>

            {/* Survey area */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Survey / Sample Area (cm²)</label>
              <input
                type="number"
                value={areaInput}
                onChange={e => setAreaInput(e.target.value)}
                className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground"
              />
              <p className="text-[13px] text-muted-foreground">DCGL_W is defined per 100cm². Enter your actual survey area to auto-scale.</p>
            </div>

            {/* Measured activity */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Measured Surface Activity (dpm)</label>
              <input
                type="number"
                value={measured}
                onChange={e => setMeasured(e.target.value)}
                placeholder={`e.g. ${Math.round(dcglW * 0.6)}`}
                className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground"
              />
            </div>
          </div>

          {/* Results */}
          <div className="space-y-4">
            {/* DCGL Panel */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">2</span>
                DCGL Reference Values
              </h2>
              <div className="space-y-3">
                {[
                  { label: "Isotope", value: isotopeId === "custom" ? "Custom" : isotope.label },
                  { label: "Half-Life", value: isotopeId === "custom" ? "—" : isotope.halfLife },
                  { label: "DCGL_W (per 100cm²)", value: dcglW > 0 ? `${dcglW.toLocaleString()} dpm/100cm²` : "Enter DCGL_W above" },
                  { label: "Scaled DCGL_W", value: dcglW > 0 ? `${scaledDcgl.toLocaleString()} dpm / ${area}cm²` : "—" },
                  { label: "Method", value: METHODS.find(m => m.id === method)?.label ?? "—" },
                  { label: "Regulatory Basis", value: "10 CFR 20.1402 / NUREG-1757" },
                ].map(row => (
                  <div key={row.label} className="flex justify-between items-center py-1.5 border-b border-border/40 last:border-0">
                    <span className="text-xs text-muted-foreground">{row.label}</span>
                    <span className="text-xs font-mono text-foreground">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pass/Fail */}
            <div className={`rounded-2xl p-6 border ${
              methodInvalid ? "bg-orange-500/5 border-orange-500/20" :
              !hasResult ? "bg-card border-border" :
              pass ? "bg-primary/5 border-primary/30" : "bg-red-500/5 border-red-500/20"
            }`}>
              {methodInvalid ? (
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 text-orange-400 shrink-0" />
                  <div>
                    <p className="font-bold text-orange-400">Invalid Method for H-3</p>
                    <p className="text-xs text-muted-foreground mt-1">Select LSC to calculate H-3 surface activity compliance.</p>
                  </div>
                </div>
              ) : !hasResult ? (
                <div className="text-center text-muted-foreground py-4">
                  <Calculator className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">Enter a measured activity value to see your result</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    {pass ? (
                      <CheckCircle2 className="w-8 h-8 text-primary shrink-0" />
                    ) : (
                      <AlertTriangle className="w-8 h-8 text-red-400 shrink-0" />
                    )}
                    <div>
                      <p className={`text-2xl font-display font-bold ${pass ? "text-primary" : "text-red-400"}`}>
                        {pass ? "PASS" : "FAIL"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {pass ? "Meets NRC unrestricted release criteria" : "Exceeds DCGL_W — remediation required"}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2 pt-2 border-t border-border/40">
                    {[
                      { label: "Measured Activity", value: `${Number(measured).toLocaleString()} dpm` },
                      { label: "DCGL_W (scaled)", value: `${scaledDcgl.toLocaleString()} dpm` },
                      { label: "% of DCGL_W", value: `${ratio}%`, color: pass ? "text-primary" : "text-red-400" },
                      { label: "Margin", value: pass ? `${(scaledDcgl - measuredVal).toLocaleString()} dpm remaining` : `${(measuredVal - scaledDcgl).toLocaleString()} dpm over limit` },
                    ].map(r => (
                      <div key={r.label} className="flex justify-between items-center">
                        <span className="text-xs text-muted-foreground">{r.label}</span>
                        <span className={`text-xs font-mono font-bold ${r.color ?? "text-foreground"}`}>{r.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Save to Project + Print */}
            {hasResult && (
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex-1">
                  <SaveToProject
                    tool="dcgl-calculator"
                    toolLabel="DCGL Calculator"
                    inputs={{ isotope: isotopeId, dcglW, measured, method, area: areaInput }}
                    outputs={{ pass, ratio, scaledDcgl, measuredVal, ...(dcglEngNote ? { engineeringNote: dcglEngNote } : {}) }}
                    resultSummary={`${isotopeId} ${pass ? "PASS" : "FAIL"} — ${ratio}% of DCGL_W`}
                  />
                </div>
                <PrintButton />
              </div>
            )}

            {/* Dose Projection */}
            {hasResult && (
              <div className="p-5 bg-card border border-border rounded-xl space-y-3">
                <p className="text-xs font-bold text-foreground flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center">⚛</span>
                  Residual Dose Projection — 10 CFR 20.1402
                </p>
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  Based on the NUREG-1757 residential exposure scenario. The DCGL_W is defined as the surface activity that yields exactly 25 mrem/yr above background. Dose scales linearly with measured activity.
                </p>
                <div className="space-y-2">
                  {[
                    {
                      label: "Residual annual dose (projected)",
                      value: `${((measuredVal / scaledDcgl) * 25).toFixed(2)} mrem/yr`,
                      color: (measuredVal / scaledDcgl) <= 1 ? "text-primary" : "text-red-400",
                    },
                    {
                      label: "NRC unrestricted release limit (10 CFR 20.1402)",
                      value: "25 mrem/yr TEDE",
                      color: "text-muted-foreground",
                    },
                    {
                      label: "% of dose limit used",
                      value: `${((measuredVal / scaledDcgl) * 100).toFixed(1)}%`,
                      color: (measuredVal / scaledDcgl) <= 1 ? "text-primary" : "text-red-400",
                    },
                    {
                      label: "Dose conversion factor (DCF)",
                      value: `${(25 / dcglW).toFixed(6)} mrem/yr per dpm/100cm²`,
                      color: "text-muted-foreground",
                    },
                  ].map(r => (
                    <div key={r.label} className="flex justify-between items-center">
                      <span className="text-[13px] text-muted-foreground">{r.label}</span>
                      <span className={`text-[13px] font-mono font-bold ${r.color}`}>{r.value}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-border/40">
                  <div className="w-full h-2 rounded-full bg-background/60 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${pass ? "bg-primary" : "bg-red-500"}`}
                      style={{ width: `${Math.min((measuredVal / scaledDcgl) * 100, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[13px] font-mono text-muted-foreground mt-1">
                    <span>0 mrem/yr</span>
                    <span className="text-orange-400">25 mrem/yr limit</span>
                  </div>
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  Exposure scenario: NUREG-1757 Vol. 2, Appendix B — Residential occupant (2,000 hr/yr indoor). Pathways: external irradiation, inhalation of resuspended material, inadvertent soil ingestion. Kansas Agreement State (KDHE) applies the same 25 mrem/yr criterion per K.A.R. 28-35.
                </p>
              </div>
            )}

            {/* ── Professional Action Chain ─────────────────────────────────────── */}
            {hasResult && (() => {
              const ratioNum = Number(ratio);
              const emcThreshold = dcglW * 3;
              const measuredNum = Number(measured);
              const isEmc = measuredNum >= emcThreshold;

              // Determine where this result sits in the FSS decision tree
              const zone = ratioNum <= 50  ? "clear"
                         : ratioNum <= 80  ? "margin"
                         : ratioNum <= 100 ? "boundary"
                         :                   "exceed";

              const zoneMessages: Record<string, { title: string; color: string; body: string }> = {
                clear: {
                  title: "Well Below DCGL_W — High-Confidence Clearance",
                  color: "text-primary",
                  body: `At ${ratioNum}% of DCGL_W, this surface has strong statistical headroom for unrestricted release. The residual dose projects at ≤${((measuredNum / scaledDcgl) * 25).toFixed(1)} mrem/yr above background — well within the 10 CFR 20.1402 criterion of 25 mrem/yr. For your Final Status Survey, this result supports documenting this survey unit as Class 2 or Class 3 if no elevated measurements exist elsewhere. No further remediation is indicated. Ensure this measurement is included in your Survey Unit Summary Report with its WRS or Sign Test statistical context.`,
                },
                margin: {
                  title: "Acceptable — Monitor Statistical Distribution",
                  color: "text-primary",
                  body: `At ${ratioNum}% of DCGL_W, this location passes but is worth watching at the survey unit level. A single measurement here is not sufficient for FSS clearance — the WRS test (Class 1) or Sign Test (Class 2/3) evaluates the full distribution of measurements across the survey unit. If other measurements in this unit trend toward DCGL_W, recalculate the test statistic. Verify that your scan sensitivity meets the SMDC (Scanning Minimum Detectable Concentration) for this isotope before closing this unit.`,
                },
                boundary: {
                  title: "Near-DCGL_W — Statistical Clearance Test Governs",
                  color: "text-yellow-400",
                  body: `At ${ratioNum}% of DCGL_W, this measurement is in the MARSSIM critical zone. A single data point cannot determine clearance — the survey unit level statistical test (WRS for Class 1; Sign Test for Class 2/3) is the governing decision. If the unit-level test fails, two options are available: (1) additional decontamination followed by re-survey, or (2) augmented sample collection to improve statistical power. Review your DQO (Data Quality Objectives) to confirm your sample size was sufficient. Check NUREG-1575 Table 4.1 for minimum sample sizes at this background ratio.`,
                },
                exceed: {
                  title: "Exceeds DCGL_W — Remediation Required",
                  color: "text-red-400",
                  body: `At ${ratioNum}% of DCGL_W, this measurement exceeds the unrestricted release criterion and projects a residual dose of ${((measuredNum / scaledDcgl) * 25).toFixed(1)} mrem/yr — above the 25 mrem/yr limit under 10 CFR 20.1402. Remediation is required before this area can proceed to Final Status Survey. Document the location, measurement method, and surveyor in your Remediation Record. After decontamination, re-survey the area and resubmit measurements to the WRS or Sign Test for the survey unit. The Consultant of record must sign off on the remediation adequacy before re-survey.`,
                },
              };

              const msg = zoneMessages[zone];

              return (
                <div className={`p-5 border rounded-xl space-y-3 ${
                  pass ? "bg-primary/5 border-primary/20" : "bg-red-500/5 border-red-500/20"
                }`}>
                  <p className={`text-xs font-bold ${msg.color} flex items-center gap-2`}>
                    <Info className="w-4 h-4" />
                    {msg.title}
                  </p>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">{msg.body}</p>

                  {isEmc && (
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/25">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[13px] font-bold text-red-400">EMC Exceedance — Individual Investigation Required</p>
                        <p className="text-[13px] text-muted-foreground mt-0.5">
                          {measuredNum.toLocaleString()} dpm exceeds the Elevated Measurement Comparison threshold ({emcThreshold.toLocaleString()} dpm = 3 × DCGL_W). Per MARSSIM and NUREG-1757 Vol. 2 §4.5, this measurement triggers a mandatory individual investigation, independent of the survey unit statistical test result. An NCR (Non-Conformance Report) must be raised and resolved before the FSS is declared complete.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
                    {[
                      { label: "Next step", value: pass ? "Include in WRS/Sign Test dataset" : "Decontaminate and re-survey" },
                      { label: "Governing standard", value: "10 CFR 20.1402 + NUREG-1575" },
                      { label: "Required document", value: pass ? "Survey Unit Summary Report" : "Remediation Record + NCR" },
                      { label: "Approval needed", value: pass ? "Consultant of record sign-off" : "RP Supervisor + Consultant" },
                    ].map(r => (
                      <div key={r.label} className="space-y-0.5">
                        <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{r.label}</p>
                        <p className="text-[13px] text-foreground font-medium">{r.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* CTA */}
            <div className="p-4 bg-card border border-border/60 rounded-xl text-center space-y-2">
              <p className="text-xs text-muted-foreground">Need to manage hundreds of survey units?</p>
              <a
                href={PLATFORM_URL}
                className="inline-block px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
              >
                Try Kojie Full Platform →
              </a>
            </div>
          </div>
        </div>

        {hasResult && (
          <NuclearAIPanel
            calculator="dcgl"
            inputs={{ isotope: isotopeId, measurementMethod: method, surveyArea_cm2: area }}
            outputs={{ dcglW_dpm100cm2: dcglW, measuredActivity_dpm100cm2: measuredVal, scaledDcgl_dpm100cm2: scaledDcgl, passesCompare: pass, measurementAsPctOfDcgl: Number(ratio) }}
          />
        )}

        {/* Methodology */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="w-full flex items-center justify-between text-left"
          >
            <h2 className="font-bold text-foreground flex items-center gap-2"><Info className="w-4 h-4 text-primary" /> Methodology & Regulatory Basis</h2>
            <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showDetails ? "rotate-180" : ""}`} />
          </button>
          {showDetails && (
            <div className="prose-custom space-y-4 pt-2 border-t border-border">
              <p>The <strong>Derived Concentration Guideline Level (DCGL_W)</strong> is the surface activity concentration that corresponds to the NRC dose criterion for unrestricted release — typically 25 mrem/year total effective dose equivalent (TEDE) per 10 CFR 20.1402.</p>
              <h3>How DCGL_W is Determined</h3>
              <p>DCGL_W values are calculated by dividing the applicable dose criterion by the dose conversion factor (DCF) for the specific isotope and exposure scenario. The DCF accounts for pathways including external exposure, inhalation of resuspended material, and ingestion.</p>
              <p>Site-specific DCGL_W values must be approved by the NRC and/or the applicable Agreement State (e.g., KDHE in Kansas under K.A.R. 28-35). The values shown in this calculator are reference values from NUREG-1757 and are commonly used for research laboratory decommissioning but must be confirmed for your specific facility.</p>
              <h3>Carbon-14 Specific Notes</h3>
              <p>C-14 DCGL_W is typically <strong>5,000 dpm/100cm²</strong> for unrestricted release (NUREG-1757 Vol. 2). C-14 is a soft beta emitter detectable by direct scan (GM detector) for surface contamination surveys, or by LSC for swipe/smear samples.</p>
              <h3>Tritium (H-3) Critical Requirement</h3>
              <p>H-3 <strong>cannot be detected by direct scanning</strong>. The low-energy beta radiation (maximum 18.6 keV) does not penetrate the detector window. All H-3 surface activity measurements must use liquid scintillation counting (LSC) of smear/wipe samples. The DCGL_W for H-3 is typically <strong>15,000 dpm/100cm²</strong>.</p>
              <h3>References</h3>
              <ul>
                <li>NRC NUREG-1757, Vol. 2 — Consolidated Decommissioning Guidance: Characterization, Survey, and Determination of Radiological Criteria</li>
                <li>NRC NUREG-1575 — MARSSIM (Multi-Agency Radiation Survey and Site Investigation Manual), Rev. 1</li>
                <li>10 CFR 20.1402 — Radiological criteria for unrestricted use</li>
                <li>EPA 402-R-20-001 — MARSAME Manual</li>
              </ul>
            </div>
          )}
        </div>

        <FailCTA show={hasResult && !pass} isotope={isotopeId} />
        <CalcLeadCapture hasResult={hasResult} source="dcgl" />
      </div>
    </>
  );
}
