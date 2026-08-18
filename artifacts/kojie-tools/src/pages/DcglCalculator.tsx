import { useState, useEffect } from "react";
import { Calculator, CheckCircle2, AlertTriangle, Info, ChevronDown, FileText, ChevronRight } from "lucide-react";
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
import { findNuclide } from "@/ontology";

// Wired through the ontology so DCGL_W changes propagate to every
// calculator that imports the same nuclide registry (SumOfFractions,
// MDA, etc.). Display order is pinned explicitly via DCGL_ORDER to
// match the pre-ontology UX (C-14 default first). The local "custom"
// sentinel stays — it's UI state, not ontology data.
const DCGL_ORDER = [
  "C-14","H-3","Cs-137","Co-60","Sr-90","Tc-99",
  "U-238","U-235","Pu-239","Pu-240","Am-241",
  "Th-232","Ra-226","Ni-63","Eu-152","Eu-154",
  "Mn-54","Fe-55","I-129",
];
const ISOTOPES = [
  ...DCGL_ORDER
    .map((id) => findNuclide(id))
    .filter((n): n is NonNullable<typeof n> => !!n && typeof n.dcglW_dpm_100cm2 === "number")
    .map((n) => ({
      id: n.id,
      label: n.label,
      dcglW: n.dcglW_dpm_100cm2!,
      unit: "dpm/100cm²" as const,
      scannable: n.scannable ?? false,
      halfLife: n.halfLife,
      notes: n.notes ?? "",
    })),
  { id: "custom", label: "Custom Isotope (enter DCGL_W)", dcglW: 0, unit: "dpm/100cm²" as const, scannable: true, halfLife: "—", notes: "Enter the site-specific DCGL_W approved by your Radiation Protection Supervisor and accepted by the NRC/EPA." },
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
  const [showMeta, setShowMeta] = useState(false);
  const [meta, setMeta] = useState({
    facility: "", surveyUnit: "", location: "", preparedBy: "",
    reviewedBy: "", reportDate: new Date().toISOString().slice(0, 10),
    reportNo: "", projectNo: "", sampleId: "",
  });
  const setMetaField = (k: keyof typeof meta) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setMeta(p => ({ ...p, [k]: e.target.value }));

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

  function generateDcglReport() {
    if (!hasResult) return;
    const now = new Date();
    const verdictColor = pass ? "#16a34a" : "#dc2626";
    const emcThreshold = dcglW * 3;
    const isEmc = measuredVal > emcThreshold;
    const methodLabel = method === "direct-scan" ? "Direct Scan Survey (GM Detector)"
      : method === "smear" ? "Smear / Wipe Survey"
      : "Liquid Scintillation Counting (LSC)";
    const residualDose = ratio ? ((measuredVal / scaledDcgl) * 25).toFixed(1) : "—";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>DCGL Measurement Record${meta.sampleId ? " — " + meta.sampleId : ""}${meta.reportNo ? " — " + meta.reportNo : ""}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #111; background: #fff; }
  .page { max-width: 8.5in; margin: 0 auto; padding: 0.75in 0.85in 1in; }
  h1 { font-size: 14pt; font-weight: bold; text-align: center; }
  h2 { font-size: 11pt; font-weight: bold; margin: 22px 0 8px; border-bottom: 1.5px solid #222; padding-bottom: 3px; text-transform: uppercase; letter-spacing: 0.04em; }
  h3 { font-size: 10.5pt; font-weight: bold; margin: 14px 0 6px; }
  p { margin: 6px 0; line-height: 1.55; }
  .header-box { border: 2px solid #111; margin-bottom: 20px; }
  .header-top { background: #7c2d12; color: #fff; text-align: center; padding: 10px 14px 8px; }
  .header-top h1 { color: #fff; font-size: 15pt; margin-bottom: 2px; }
  .header-top .sub { color: #fed7aa; font-size: 10pt; margin: 2px 0; }
  .header-meta { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid #111; }
  .meta-cell { padding: 6px 12px; font-size: 9.5pt; border-right: 1px solid #ccc; }
  .meta-cell:nth-child(even) { border-right: none; }
  .meta-cell:nth-child(n+3) { border-top: 1px solid #ccc; }
  .meta-label { font-weight: bold; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #555; display: block; }
  .meta-value { font-size: 10pt; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 9.5pt; }
  th { background: #7c2d12; color: #fff; padding: 6px 9px; text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; }
  td { padding: 5px 9px; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
  .verdict-box { border: 3px solid ${verdictColor}; border-radius: 4px; padding: 14px 20px; margin: 16px 0; text-align: center; }
  .verdict-label { font-size: 8.5pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: ${verdictColor}; }
  .verdict-text { font-size: 16pt; font-weight: bold; color: ${verdictColor}; margin: 4px 0; }
  .verdict-sub { font-size: 9pt; color: #555; }
  .emc-box { background: #fef2f2; border: 2px solid #dc2626; border-radius: 3px; padding: 10px 14px; margin: 12px 0; }
  .emc-title { font-weight: bold; color: #dc2626; font-size: 10pt; }
  .caveat { background: #fefce8; border: 1px solid #fde68a; padding: 8px 12px; font-size: 8.5pt; color: #78350f; margin: 12px 0; border-radius: 3px; }
  .reg-cite { font-size: 8.5pt; color: #475569; margin: 3px 0; padding-left: 14px; }
  section { margin-bottom: 4px; }
  .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 8px; }
  .sig-block { border-top: 1.5px solid #111; padding-top: 6px; }
  .sig-label { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; color: #555; }
  .sig-name { font-size: 10pt; margin-top: 2px; }
  .sig-date { font-size: 9pt; color: #555; margin-top: 2px; }
  .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 8pt; color: #64748b; text-align: center; }
  @media print { body { padding: 0; } .page { padding: 0.5in 0.65in 0.75in; } }
</style>
</head>
<body>
<div class="page">

  <div class="header-box">
    <div class="header-top">
      <h1>MARSSIM Final Status Survey — Individual Measurement Record</h1>
      <div class="sub">DCGL Comparison · 10 CFR 20.1402 Unrestricted Release Criterion</div>
      <div class="sub" style="color:#fdba74;font-size:9pt;margin-top:4px">NUREG-1575 Rev. 1 · NUREG-1757 Vol. 2 · EMC Check per §8.5</div>
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${meta.reportNo || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${meta.reportDate}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${meta.facility || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${meta.projectNo || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit ID</span><span class="meta-value">${meta.surveyUnit || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Sample / Location ID</span><span class="meta-value">${meta.sampleId || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Location Description</span><span class="meta-value">${meta.location || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide</span><span class="meta-value">${isotopeId}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${meta.preparedBy || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${meta.reviewedBy || "—"}</span></div>
    </div>
  </div>

  <div class="caveat">
    <strong>Notice:</strong> This record was generated by the Kojie DCGL Calculator.
    A single-point DCGL comparison does not constitute survey unit clearance —
    the governing clearance decision is the WRS or Sign Test at survey unit level per NUREG-1575 Ch. 9.
    Results must be reviewed and countersigned by a licensed health physicist.
  </div>

  <section>
    <h2>1. Measurement Details</h2>
    <table>
      <thead><tr><th>Parameter</th><th>Value</th></tr></thead>
      <tbody>
        <tr><td>Radionuclide</td><td>${isotopeId}${isotope.halfLife !== "—" ? " (t½ = " + isotope.halfLife + ")" : ""}</td></tr>
        <tr><td>Measurement method</td><td>${methodLabel}</td></tr>
        <tr><td>Measured activity</td><td>${measuredVal.toLocaleString()} dpm${area !== 100 ? ` (over ${area} cm² surface area)` : " / 100 cm²"}</td></tr>
        <tr><td>Survey area</td><td>${area.toLocaleString()} cm²</td></tr>
        <tr><td>Measurement date</td><td>${meta.reportDate}</td></tr>
        <tr><td>Instrument / method reference</td><td>${methodLabel}</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>2. DCGL Comparison</h2>
    <table>
      <thead><tr><th>Parameter</th><th>Value</th><th>Source</th></tr></thead>
      <tbody>
        <tr><td>DCGL<sub>W</sub> (unrestricted release criterion)</td><td>${dcglW.toLocaleString()} dpm/100cm²</td><td>NUREG-1757 Vol. 2 / site-specific</td></tr>
        <tr><td>DCGL<sub>W</sub> scaled to survey area (${area} cm²)</td><td>${scaledDcgl.toLocaleString()} dpm</td><td>DCGL<sub>W</sub> × (${area} / 100)</td></tr>
        <tr><td>Measured activity</td><td>${measuredVal.toLocaleString()} dpm</td><td>Field measurement</td></tr>
        <tr><td>Fraction of DCGL<sub>W</sub></td><td>${ratio}%</td><td>${Number(ratio) > 90 ? "⚠ High — marginal" : Number(ratio) > 50 ? "Moderate" : "✓ Low"}</td></tr>
        <tr><td>Residual dose estimate</td><td>${residualDose} mrem/yr</td><td>(${ratio}% of 25 mrem/yr NRC limit)</td></tr>
        <tr><td>DCGL<sub>EMC</sub> (= 3 × DCGL<sub>W</sub>)</td><td>${emcThreshold.toLocaleString()} dpm/100cm²</td><td>NUREG-1575 §8.5, NUREG-1757 Vol. 2 §4.5</td></tr>
        <tr><td>EMC exceedance</td><td class="${isEmc ? "color:#dc2626;font-weight:bold" : ""}">${isEmc ? "⛔ YES — NCR REQUIRED" : "✓ No"}</td><td>Measured ${isEmc ? ">" : "≤"} DCGL<sub>EMC</sub></td></tr>
      </tbody>
    </table>

    <div class="verdict-box">
      <div class="verdict-label">DCGL Comparison Result</div>
      <div class="verdict-text">${pass ? "PASS" : "FAIL"} — ${ratio}% of DCGL<sub>W</sub></div>
      <div class="verdict-sub">
        ${measuredVal.toLocaleString()} dpm ${pass ? "≤" : ">"} ${scaledDcgl.toLocaleString()} dpm (DCGL<sub>W</sub> scaled to ${area} cm²) · 
        Residual dose ≈ ${residualDose} mrem/yr vs. 25 mrem/yr limit
      </div>
    </div>

    ${isEmc ? `<div class="emc-box">
      <p class="emc-title">⛔ EMC EXCEEDANCE — Non-Conformance Report (NCR) Required</p>
      <p style="margin-top:6px;font-size:9.5pt">
        The measured activity (${measuredVal.toLocaleString()} dpm) exceeds DCGL<sub>EMC</sub> 
        (${emcThreshold.toLocaleString()} dpm = 3 × DCGL<sub>W</sub>). Per MARSSIM NUREG-1575 §8.5 and 
        NUREG-1757 Vol. 2 §4.5, this requires a mandatory individual investigation independent of the 
        WRS or Sign Test result. An NCR must be raised, root-cause investigated, and resolved before 
        the Final Status Survey is declared complete.
      </p>
    </div>` : ""}
  </section>

  <section>
    <h2>3. Next Steps</h2>
    ${pass
      ? `<p>✓ This individual measurement passes the DCGL<sub>W</sub> comparison.</p>
         <p>Include this data point in the survey unit dataset for the WRS or Sign Test (per survey class assignment). 
         A single-point pass does not constitute survey unit clearance — the governing statistical decision is 
         made at the unit level per NUREG-1575 §9.3.</p>
         ${Number(ratio) > 90 ? "<p>⚠ Marginal result (&gt;90% of DCGL_W): flag as an elevated data point in the Survey Unit Summary Report.</p>" : ""}`
      : `<p>This measurement fails the DCGL<sub>W</sub> criterion. Required actions:</p>
         <p>1. Issue a Non-Conformance Report (NCR) identifying the elevated location.</p>
         <p>2. Perform targeted decontamination at this location.</p>
         <p>3. Re-survey this specific location after decontamination before including in the survey unit dataset.</p>
         <p>4. Document all remediation in the Site Corrective Action Report per NUREG-1757 §3.7.</p>`}
  </section>

  <section>
    <h2>4. Regulatory Basis</h2>
    <p class="reg-cite">• 10 CFR 20.1402 — Radiological criteria for unrestricted use (25 mrem/yr TEDE)</p>
    <p class="reg-cite">• NUREG-1575, Rev. 1 — MARSSIM §8.5: Derived Concentration Guideline Level (DCGL) comparisons</p>
    <p class="reg-cite">• NUREG-1757, Vol. 2 — Consolidated Decommissioning Guidance §4.5: Elevated Measurement Comparison (EMC)</p>
    <p class="reg-cite">• NUREG-1757, Vol. 2 §4.3: Measurement methods by radionuclide</p>
  </section>

  <section>
    <h2>5. Attestation</h2>
    <p>The undersigned attest that the measurement data and calculations recorded herein are accurate and have been
    performed in accordance with site-specific radiological procedures and applicable NRC requirements.</p>
    <div class="sig-grid">
      <div class="sig-block">
        <div class="sig-label">Measured By / Prepared By</div>
        <div class="sig-name">${meta.preparedBy || "&nbsp;"}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${meta.reportDate}</div>
      </div>
      <div class="sig-block">
        <div class="sig-label">Reviewed By (Health Physicist / RSO)</div>
        <div class="sig-name">${meta.reviewedBy || "&nbsp;"}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ____________________</div>
      </div>
    </div>
  </section>

  <div class="footer">
    Generated ${now.toISOString().replace("T"," ").slice(0,19)} UTC by Kojie DCGL Calculator · kojie.works/kojie-tools/dcgl-calculator ·
    This record must be reviewed and countersigned by a licensed health physicist before inclusion in an FSS data package.
  </div>
</div>
<script>window.onload=function(){window.print();}</script>
</body></html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
  }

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
            if (!c.primaryIsotope || !c.dcglValues) return false;
            const v = c.dcglValues[c.primaryIsotope];
            const hasProjectDcgl = typeof v === "number" && Number.isFinite(v) && v > 0;
            // Enable only when apply would actually do something — either the
            // isotope is in our standard table OR a site-specific DCGL exists.
            return hasProjectDcgl || !!ISOTOPES.find(i => i.id === c.primaryIsotope);
          }}
          onApply={(c) => {
            const projectDcgl = (c.dcglValues ?? {})[c.primaryIsotope ?? ""];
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
            const projectDcgl = (c.dcglValues ?? {})[c.primaryIsotope ?? ""];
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

            {/* Report header info + Generate Report */}
            <div className="space-y-3">
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <button
                  onClick={() => setShowMeta(p => !p)}
                  className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-muted/30 transition-colors"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-foreground">
                    <FileText className="w-3.5 h-3.5 text-orange-400" /> Report Header Info
                    <span className="text-xs font-normal text-muted-foreground">(optional — fills the measurement record)</span>
                  </span>
                  <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${showMeta ? "rotate-90" : ""}`} />
                </button>
                {showMeta && (
                  <div className="px-4 pb-4 border-t border-border grid grid-cols-2 gap-2.5 pt-3.5">
                    {([
                      ["facility",    "Facility / Site Name"],
                      ["surveyUnit",  "Survey Unit ID"],
                      ["sampleId",    "Sample / Location ID"],
                      ["location",    "Location Description"],
                      ["projectNo",   "Project Number"],
                      ["reportNo",    "Report Number"],
                      ["reportDate",  "Report Date"],
                      ["preparedBy",  "Prepared By"],
                      ["reviewedBy",  "Reviewed By"],
                    ] as [keyof typeof meta, string][]).map(([k, label]) => (
                      <div key={k} className="space-y-1">
                        <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                        <input
                          type={k === "reportDate" ? "date" : "text"}
                          value={meta[k]}
                          onChange={setMetaField(k)}
                          className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary"
                          placeholder={label}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={generateDcglReport}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-orange-800 hover:bg-orange-700 text-white font-bold text-xs transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                Generate Professional Report (Individual Measurement Record)
              </button>
            </div>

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
