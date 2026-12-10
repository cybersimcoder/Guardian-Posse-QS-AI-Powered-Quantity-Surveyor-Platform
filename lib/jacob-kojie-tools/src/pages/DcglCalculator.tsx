import { useState, useEffect } from "react";
import { Calculator, CheckCircle2, AlertTriangle, Info, ChevronDown, FileText, ChevronRight } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import RegGuideCallout from "@/components/RegGuideCallout";
import { PLATFORM_URL } from "@/lib/platform";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeDcgl, bridgeNuclide } from "@/lib/calcDataBridge";
import GuardianContextBanner from "@/components/GuardianContextBanner";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import PrintButton from "@/components/PrintButton";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { findNuclide } from "@/ontology";
import { ScreeningEvidencePanel } from "@/components/MarssimEvidence";
import DcglGovernedRuns from "@/components/DcglGovernedRuns";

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
  { id: "custom", label: "Custom Isotope (enter a screening value)", dcglW: 0, unit: "dpm/100cm²" as const, scannable: true, halfLife: "—", notes: "Enter a DCGL_W value to compare. This tool does not verify its source, site applicability, or approval." },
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
    organization: "", reportTitle: "",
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
      ? `Above the entered DCGL_W screening value at ${ratio}% — measured ${measuredVal.toLocaleString()} dpm exceeds the entered ${scaledDcgl.toLocaleString()} dpm comparison value for ${isotopeId}. Verify the DCGL source and applicability, measurement basis, surface-area treatment, and relevant site procedure. This single-point comparison does not determine disposition, release, or dose.`
    : Number(ratio) > 90
      ? `At or below, and near, the entered DCGL_W screening value at ${ratio}% for ${isotopeId}. A single-point comparison does not determine survey-unit status. Confirm the DCGL source and measurement basis, then follow applicable site survey procedures.`
    : Number(ratio) > 50
      ? `At or below the entered DCGL_W screening value at ${ratio}% for ${isotopeId}. Retain the result with its measurement basis and uncertainty; this tool does not derive dose or determine survey-unit status.`
      : `Well below the entered DCGL_W screening value at ${ratio}% for ${isotopeId}. Retain the result with its measurement basis; a single-point comparison does not determine survey-unit status or release.`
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
    const esc = (s: string) => s ? String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;") : "";
    const safe = (s: string, fallback = "—") => esc(s) || fallback;
    if (!hasResult) return;
    const now = new Date();
    const verdictColor = "#b45309";
    const methodLabel = method === "direct-scan" ? "Direct Scan Survey (GM Detector)"
      : method === "smear" ? "Smear / Wipe Survey"
      : "Liquid Scintillation Counting (LSC)";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(meta.reportTitle) || "DCGL Measurement Record"}${meta.sampleId ? " — " + esc(meta.sampleId) : ""}${meta.reportNo ? " — " + esc(meta.reportNo) : ""}</title>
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
      <h1>${esc(meta.reportTitle) || "DCGL Screening Comparison — Individual Measurement Record"}</h1>
      ${meta.organization ? `<div style="margin-top:8px;font-weight:bold;color:#fff">${esc(meta.organization)}</div>` : ""}
      <div class="sub">Entered DCGL_W Screening Comparison · Not a release determination</div>
      <div class="sub" style="color:#fdba74;font-size:9pt;margin-top:4px">10 CFR 20.1402 dose criterion · NUREG-1757 and NUREG-1575 provide guidance</div>
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${safe(meta.reportNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${safe(meta.reportDate)}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${safe(meta.facility)}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${safe(meta.projectNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit ID</span><span class="meta-value">${safe(meta.surveyUnit)}</span></div>
      <div class="meta-cell"><span class="meta-label">Sample / Location ID</span><span class="meta-value">${safe(meta.sampleId)}</span></div>
      <div class="meta-cell"><span class="meta-label">Location Description</span><span class="meta-value">${safe(meta.location)}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide</span><span class="meta-value">${isotopeId}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${safe(meta.preparedBy)}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${safe(meta.reviewedBy)}</span></div>
    </div>
  </div>

  <div class="caveat">
    <strong>Screening only:</strong> This record compares one measured value with an entered DCGL_W value. It does not verify the source, approval, or site applicability of the entered value; calculate dose; determine an EMC outcome; or establish survey-unit disposition, unrestricted release, or regulatory compliance.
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
        <tr><td>Measurement date</td><td>${safe(meta.reportDate)}</td></tr>
        <tr><td>Instrument / method reference</td><td>${methodLabel}</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>2. DCGL Comparison</h2>
    <table>
      <thead><tr><th>Parameter</th><th>Value</th><th>Source</th></tr></thead>
      <tbody>
        <tr><td>DCGL<sub>W</sub> entered for screening</td><td>${dcglW.toLocaleString()} dpm/100cm²</td><td>Source, site applicability, and approval are not verified</td></tr>
        <tr><td>DCGL<sub>W</sub> scaled to survey area (${area} cm²)</td><td>${scaledDcgl.toLocaleString()} dpm</td><td>DCGL<sub>W</sub> × (${area} / 100)</td></tr>
        <tr><td>Measured activity</td><td>${measuredVal.toLocaleString()} dpm</td><td>Field measurement</td></tr>
        <tr><td>Fraction of DCGL<sub>W</sub></td><td>${ratio}%</td><td>${Number(ratio) > 90 ? "High — marginal" : Number(ratio) > 50 ? "Moderate" : "Low"}</td></tr>
        <tr><td>Dose / release / survey-unit determination</td><td>Not calculated</td><td>Outside this single-point comparison</td></tr>
        <tr><td>Elevated Measurement Comparison (EMC)</td><td>Not evaluated</td><td>Requires applicable site-specific basis and procedure</td></tr>
      </tbody>
    </table>

    <div class="verdict-box">
      <div class="verdict-label">Screening Comparison Result</div>
      <div class="verdict-text">${pass ? "At or below" : "Above"} entered screening value — ${ratio}%</div>
      <div class="verdict-sub">
        ${measuredVal.toLocaleString()} dpm ${pass ? "≤" : ">"} ${scaledDcgl.toLocaleString()} dpm (entered DCGL<sub>W</sub> scaled to ${area} cm²) ·
        This comparison does not verify the DCGL basis or determine dose, clearance, or disposition
      </div>
    </div>

  </section>

  <section>
    <h2>3. Scope and Follow-up</h2>
    <p>This result is ${pass ? "at or below" : "above"} the entered screening value. No remediation, reporting, resurvey, survey-unit status, or release action is determined by this comparison.</p>
    <p>Verify the entered value and its source, units, measurement basis, and applicability. Any further evaluation or action depends on the applicable site-specific license basis, survey design, and procedures.</p>
  </section>

  <section>
    <h2>4. Regulatory Context and References</h2>
    <p class="reg-cite"><strong>Regulation:</strong> 10 CFR 20.1402 sets radiological criteria for unrestricted use. This calculation does not determine whether those criteria are met.</p>
    <p class="reg-cite"><strong>NRC guidance:</strong> NUREG-1757, Vol. 2, Rev. 2 (July 2022), provides decommissioning guidance.</p>
    <p class="reg-cite"><strong>Multi-agency guidance:</strong> NUREG-1575 / MARSSIM Rev. 2 (2026) provides survey methodology guidance.</p>
    <p class="reg-cite">These references do not verify the entered DCGL<sub>W</sub>, site basis, or applicability. Consult the applicable site-specific license basis and procedures.</p>
  </section>

  <section>
    <h2>5. Attestation</h2>
    <p>Any signatures below are provided by the individuals named; this software does not verify measurement accuracy, site-procedure compliance, regulatory acceptance, or approval of the entered DCGL<sub>W</sub>.</p>
    <div class="sig-grid">
      <div class="sig-block">
        <div class="sig-label">Measured By / Prepared By</div>
        <div class="sig-name">${safe(meta.preparedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${safe(meta.reportDate)}</div>
      </div>
      <div class="sig-block">
        <div class="sig-label">Reviewed By (Health Physicist / RSO)</div>
        <div class="sig-name">${safe(meta.reviewedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ____________________</div>
      </div>
    </div>
  </section>

  <div class="footer">
    Generated ${now.toISOString().replace("T"," ").slice(0,19)} UTC by Kojie DCGL Calculator · kojie.works/kojie-tools/dcgl-calculator ·
    Screening record only. It does not establish regulatory compliance or authorize release.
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
    <div className="min-h-screen marssim-grid pb-20">
      <SiteMeta
        title="DCGL Calculator — C-14, H-3, Nuclear Decommissioning | Kojie"
        description="Compare surface-activity measurements with entered or catalog DCGL_W screening values. This calculator does not derive or verify site DCGLs, determine compliance with 10 CFR 20.1402, or authorize release."
        keywords="DCGL screening comparison, derived concentration guideline level, C-14 DCGL reference, H-3 tritium DCGL reference, nuclear decommissioning calculator, 10 CFR 20.1402 dose criterion, MARSSIM survey guidance, NUREG-1757 guidance"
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
            "description": "Compares measured surface activity with entered or catalog DCGL_W screening values. Catalog values are references, not verified site limits. It does not calculate dose, establish 10 CFR 20.1402 compliance, calculate an EMC result, or authorize release.",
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
                "name": "What does the Carbon-14 (C-14) value mean?",
                "acceptedAnswer": { "@type": "Answer", "text": "The 5,000 dpm/100cm² C-14 value in this calculator is a catalog screening reference, not an approved site DCGL_W. Its source, applicability, and relationship to a site's dose model and license basis must be independently established. 10 CFR 20.1402 states dose criteria for unrestricted use; this calculator does not determine whether they are met. Instrument suitability and survey methods depend on the approved survey design." }
              },
              {
                "@type": "Question",
                "name": "What does the Tritium (H-3) value mean?",
                "acceptedAnswer": { "@type": "Answer", "text": "The 15,000 dpm/100cm² H-3 value in this calculator is a catalog screening reference, not an approved site DCGL_W. Its source, applicability, and relationship to a site's dose model and license basis must be independently established. Tritium's low-energy beta emissions are not suitable for direct surface scanning; confirm measurement method and sample handling against the applicable survey procedure." }
              },
              {
                "@type": "Question",
                "name": "Does this calculator determine DCGL_EMC or survey-unit status?",
                "acceptedAnswer": { "@type": "Answer", "text": "No. This calculator compares one measurement with the entered or catalog DCGL_W screening value. It does not calculate DCGL_EMC, determine whether an elevated-measurement criterion applies, perform a survey-unit statistical test, or determine survey-unit status. Any such evaluation depends on the applicable site-specific basis, survey design, and procedures." }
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
            Compare a surface-activity measurement with an entered or catalog DCGL_W screening value. This calculator does not derive or verify site-specific DCGLs, determine compliance with the dose criteria in <strong className="text-foreground">10 CFR 20.1402</strong>, or decide survey-unit status or release.
          </p>
        </div>

        <RegGuideCallout
          blogSlug="dcgl-calculator-guide"
          title="DCGL Values, 10 CFR 20.1402, and Decommissioning Guidance"
          citation="10 CFR 20.1402 (dose criterion) · NUREG-1757 (guidance)"
        />

        {/* B15 — Guardian QS project context (reverse-direction bridge) */}
        <GuardianContextBanner
          canApply={(c) => {
            if (!c.primaryIsotope || !c.dcglValues) return false;
            const v = c.dcglValues[c.primaryIsotope];
            const hasProjectDcgl = typeof v === "number" && Number.isFinite(v) && v > 0;
            // Enable only when apply would actually do something — either the
            // isotope is in the catalog OR a project comparison value exists.
            return hasProjectDcgl || !!ISOTOPES.find(i => i.id === c.primaryIsotope);
          }}
          onApply={(c) => {
            const projectDcgl = (c.dcglValues ?? {})[c.primaryIsotope ?? ""];
            const hasProjectDcgl = typeof projectDcgl === "number" && Number.isFinite(projectDcgl) && projectDcgl > 0;
            if (hasProjectDcgl) {
              // Load the project value for comparison; this tool does not verify its approval or applicability.
              setIsotopeId("custom");
              setCustomDcgl(String(projectDcgl));
            } else {
              // Use the catalog value as a screening reference only.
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
              return <>Project Data Hub provides a DCGL_W value for <span className="font-mono text-emerald-300">{c.primaryIsotope}</span> = <span className="font-mono text-emerald-300">{projectDcgl.toLocaleString()}</span> {c.dcglUnits}. Apply to compare against this value; its source, approval, and applicability are not verified here.</>;
            }
            if (inList) {
              return <>Project's primary isotope is <span className="font-mono text-emerald-300">{c.primaryIsotope}</span>. Apply to use the catalog DCGL_W screening reference ({inList.dcglW.toLocaleString()} {inList.unit}); it is not verified as a site limit.</>;
            }
            return <>Project's primary isotope <span className="font-mono">{c.primaryIsotope}</span> is not in the standard table; add a site-specific DCGL_W in the Project Data Hub then re-apply.</>;
          }}
        />

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="marssim-card rounded-2xl p-6 space-y-5">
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
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Custom DCGL_W screening value (dpm/100cm²)</label>
                <input
                  type="number"
                  value={customDcgl}
                  onChange={e => setCustomDcgl(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground"
                />
                <p className="text-[13px] text-muted-foreground">Enter a value for comparison. This tool does not verify its source, site applicability, or approval.</p>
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
                DCGL Screening Reference Values
              </h2>
              <p className="text-xs text-muted-foreground">Catalog values are screening references only. This tool does not verify their source, assumptions, site applicability, or approval.</p>
              <div className="space-y-3">
                {[
                  { label: "Isotope", value: isotopeId === "custom" ? "Custom" : isotope.label },
                  { label: "Half-Life", value: isotopeId === "custom" ? "—" : isotope.halfLife },
                  { label: "Entered DCGL_W screening reference (per 100cm²)", value: dcglW > 0 ? `${dcglW.toLocaleString()} dpm/100cm²` : "Enter a comparison value above" },
                  { label: "Scaled screening value", value: dcglW > 0 ? `${scaledDcgl.toLocaleString()} dpm / ${area}cm²` : "—" },
                  { label: "Method", value: METHODS.find(m => m.id === method)?.label ?? "—" },
                  { label: "Regulatory context", value: "10 CFR 20.1402: dose criterion, not calculated here" },
                ].map(row => (
                  <div key={row.label} className="flex justify-between items-center py-1.5 border-b border-border/40 last:border-0">
                    <span className="text-xs text-muted-foreground">{row.label}</span>
                    <span className="text-xs font-mono text-foreground">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Entered-value screening comparison */}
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
                    <p className="text-xs text-muted-foreground mt-1">Select LSC to make the H-3 screening comparison.</p>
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
                        {pass ? "At or below" : "Above"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        the entered DCGL_W screening value
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2 pt-2 border-t border-border/40">
                    {[
                      { label: "Measured Activity", value: `${Number(measured).toLocaleString()} dpm` },
                      { label: "DCGL_W (scaled)", value: `${scaledDcgl.toLocaleString()} dpm` },
                      { label: "% of entered screening value", value: `${ratio}%`, color: pass ? "text-primary" : "text-red-400" },
                      { label: "Difference", value: `${Math.abs(scaledDcgl - measuredVal).toLocaleString()} dpm ${pass ? "below" : "above"} entered value` },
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
                    toolLabel="DCGL Screening Comparison"
                    inputs={{ isotope: isotopeId, dcglW, measured, method, area: areaInput }}
                    outputs={{ pass, ratio, scaledDcgl, measuredVal, ...(dcglEngNote ? { engineeringNote: dcglEngNote } : {}) }}
                    resultSummary={`${isotopeId} ${pass ? "at or below" : "above"} entered screening value — ${ratio}%`}
                  />
                </div>
                <PrintButton />
              </div>
            )}

            {hasResult && (
              <ScreeningEvidencePanel
                value={measuredVal}
                limit={scaledDcgl}
                unit="dpm"
                isotope={isotopeId}
                method={METHODS.find((entry) => entry.id === method)?.label ?? method}
              />
            )}
            <DcglGovernedRuns calculation={{ isotopeId, method, measured, dcglW, area: areaInput }} />

            {/* Decision context */}
            {hasResult && (
              <div className="p-5 bg-card border border-border rounded-xl space-y-3">
                <p className="text-xs font-bold text-foreground flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center">i</span>
                  Screening comparison context
                </p>
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  This screen compares one measurement with an entered value. Catalog values are references, not approved site limits. This comparison does not derive dose, determine compliance with 10 CFR 20.1402, evaluate an EMC criterion, or establish survey-unit status or release.
                </p>
                <div className="space-y-2">
                  {[
                    {
                      label: "Screening result",
                      value: pass ? "At or below entered DCGL_W" : "Above entered DCGL_W",
                      color: pass ? "text-primary" : "text-red-400",
                    },
                    {
                      label: "Value source and approval",
                      value: "Not verified by this tool",
                      color: "text-muted-foreground",
                    },
                    {
                      label: "Survey-unit status",
                      value: "Not calculated",
                      color: "text-muted-foreground",
                    },
                    {
                      label: "Regulatory context",
                      value: "10 CFR 20.1402: dose criterion",
                      color: "text-muted-foreground",
                    },
                  ].map(r => (
                    <div key={r.label} className="flex justify-between items-center">
                      <span className="text-[13px] text-muted-foreground">{r.label}</span>
                      <span className={`text-[13px] font-mono font-bold ${r.color}`}>{r.value}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  NUREG-1757 (Rev. 2, July 2022) and NUREG-1575 / MARSSIM (Rev. 2, 2026) are guidance. Apply the survey design and site-specific procedures that govern the work; neither this comparison nor the cited guidance verifies the basis entered here.
                </p>
              </div>
            )}

            {/* ── Screening context ────────────────────────────────────────────── */}
            {hasResult && (() => {
              const ratioNum = Number(ratio);

              // These descriptive bands do not determine survey-unit status.
              const zone = ratioNum <= 50  ? "clear"
                         : ratioNum <= 80  ? "margin"
                         : ratioNum <= 100 ? "boundary"
                         :                   "exceed";

              const zoneMessages: Record<string, { title: string; color: string; body: string }> = {
                clear: {
                  title: "Well below the entered screening value",
                  color: "text-primary",
                  body: `The measured value is ${ratioNum}% of the entered DCGL_W screening value. Retain the measurement with its source, calibration/measurement basis, and uncertainty for review under the applicable site procedures. This comparison does not establish survey-unit status or release.`,
                },
                margin: {
                  title: "At or below the entered screening value",
                  color: "text-primary",
                  body: `The measured value is ${ratioNum}% of the entered DCGL_W screening value. A single measurement does not establish survey-unit status; any further evaluation depends on the applicable survey design and site-specific procedures.`,
                },
                boundary: {
                  title: "Near the entered screening value",
                  color: "text-yellow-400",
                  body: `The measured value is ${ratioNum}% of the entered DCGL_W screening value. This tool does not determine whether any elevated-measurement or survey-unit statistical evaluation applies. Follow the applicable survey design and site-specific procedures.`,
                },
                exceed: {
                  title: "Above the entered screening value",
                  color: "text-red-400",
                  body: `The measured value is ${ratioNum}% of the entered DCGL_W screening value. Verify the value's source, site applicability, and measurement basis. This result alone does not determine remediation, reporting, resurvey, or another disposition.`,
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

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
                    {[
                      { label: "Comparison", value: pass ? "At or below entered value" : "Above entered value" },
                      { label: "Value status", value: "Source and approval not verified" },
                      { label: "EMC outcome", value: "Not evaluated" },
                      { label: "Survey-unit status", value: "Not calculated" },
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
                      ["organization", "Organization Name"],
                      ["reportTitle", "Report Title"],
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
              <p>A <strong>Derived Concentration Guideline Level (DCGL_W)</strong> is a surface-activity concentration derived from dose criteria, modeled exposure pathways, and site assumptions. <strong>10 CFR 20.1402 states dose criteria for unrestricted use; it does not provide the surface-activity value this calculator compares.</strong> This calculator does not derive a DCGL_W or calculate dose.</p>
              <h3>How DCGL_W is Determined</h3>
              <p>DCGL_W values are calculated by dividing the applicable dose criterion by the dose conversion factor (DCF) for the specific isotope and exposure scenario. The DCF accounts for pathways including external exposure, inhalation of resuspended material, and ingestion.</p>
              <p>Site-specific DCGL_W values depend on the facility's dose model, exposure scenario, and applicable license basis. The catalog values in this tool are screening references only; their source, assumptions, site applicability, and approval have not been verified here. A project value loaded from the Data Hub is also only a supplied comparison value.</p>
              <h3>Carbon-14 Specific Notes</h3>
              <p>The catalog C-14 value (<strong>5,000 dpm/100cm²</strong>) is provided only as a screening reference, not as a verified unrestricted-release limit or approved site DCGL_W. Instrument suitability and sample methods depend on the measurement basis and applicable survey procedure.</p>
              <h3>Tritium (H-3) Critical Requirement</h3>
              <p>H-3's low-energy beta radiation (maximum 18.6 keV) is not suitable for direct surface scanning; confirm the measurement method and sample handling against the applicable survey procedure. The catalog H-3 value (<strong>15,000 dpm/100cm²</strong>) is a screening reference only, not a verified site limit.</p>
              <h3>References</h3>
              <ul>
                <li>10 CFR 20.1402 — NRC regulation stating radiological dose criteria for unrestricted use</li>
                <li>NRC NUREG-1757, Vol. 2, Rev. 2 (July 2022) — NRC consolidated decommissioning guidance</li>
                <li>NUREG-1575 / MARSSIM, Rev. 2 (2026) — multi-agency survey-methodology guidance</li>
                <li>These references do not establish this calculator's catalog values as site-approved DCGL_W values.</li>
              </ul>
            </div>
          )}
        </div>

        <CalcLeadCapture hasResult={hasResult} source="dcgl" />
      </div>
    </div>
  );
}
