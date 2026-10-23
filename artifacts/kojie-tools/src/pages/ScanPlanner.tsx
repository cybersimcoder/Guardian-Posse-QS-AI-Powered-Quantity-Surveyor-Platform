/**
 * MARSSIM Scan Survey Grid Planner
 *
 * Calculates scan grid spacing, total scan distance, and estimated survey time
 * per NUREG-1575 (MARSSIM) requirements for Class 1/2/3 survey units.
 * Generates an SVG floor plan showing scan lines and grid coordinates.
 */
import { useState, useMemo, useEffect } from "react";
import { Grid3x3, AlertTriangle, Clock, Ruler, Info, FileText, ChevronRight } from "lucide-react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { findInstrument } from "@/ontology/instruments";

// ── MARSSIM scan coverage requirements ───────────────────────────────────────
const MARSSIM_CLASSES = [
  {
    cls: 1, label: "Class 1", coverage: 1.00,
    desc: "100% scan coverage — highest probability of contamination, near former hot spots",
    color: "#ff4757", textColor: "text-red-400",
  },
  {
    cls: 2, label: "Class 2", coverage: 0.50,
    desc: "50% scan coverage — lower probability but not expected to be clean without survey",
    color: "var(--clr-warning)", textColor: "text-yellow-400",
  },
  {
    cls: 3, label: "Class 3", coverage: 0.25,
    desc: "25% scan coverage — very low probability of contamination at or above DCGL_W",
    color: "var(--clr-ok)", textColor: "text-primary",
  },
];

// Effective scan-pattern widths sourced from the shared ontology so that
// MdaCalculator, ScanPlanner and the data-normalizer all describe the same
// physical probe. The "Custom" sentinel stays local — it's a UI affordance,
// not a real instrument. If the ontology drops `scanWidth_cm` on one of
// these probes, the calculator throws at module-load so it can't quietly
// pick up a `0` width and report bogus grid spacing.
const SCAN_PROBE_IDS = ["ludlum-44-9", "ludlum-44-38", "rpa-1", "nai-2x2", "fidler"] as const;
const INSTRUMENTS: { label: string; width: number }[] = [
  ...SCAN_PROBE_IDS.map((id) => {
    const inst = findInstrument(id);
    if (!inst || inst.scanWidth_cm == null) {
      throw new Error(`ScanPlanner: ontology missing scanWidth_cm for "${id}"`);
    }
    return { label: inst.label, width: inst.scanWidth_cm };
  }),
  { label: "Custom / enter manually", width: 0 },
];

function fmtTime(s: number): string {
  if (s < 60)   return `${s.toFixed(0)} s`;
  if (s < 3600) return `${(s / 60).toFixed(1)} min`;
  return `${(s / 3600).toFixed(2)} hr`;
}

export default function ScanPlanner() {
  const [mClass, setMClass] = useState(1);
  const [lengthFt, setLengthFt] = useState("40");
  const [widthFt, setWidthFt]  = useState("20");
  const [instrIdx, setInstrIdx] = useState(1);
  const [customWidth, setCustomWidth] = useState("30");
  const [speedCmS, setSpeedCmS] = useState("5");
  const [showCoords, setShowCoords] = useState(true);
  const [showMeta, setShowMeta] = useState(false);
  const [meta, setMeta] = useState({
    organization: "", reportTitle: "",
    facility: "", surveyUnit: "", instrument: "", preparedBy: "",
    reviewedBy: "", reportDate: new Date().toISOString().slice(0, 10),
    reportNo: "", projectNo: "", isotope: "",
  });
  const setMetaField = (k: keyof typeof meta) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setMeta(p => ({ ...p, [k]: e.target.value }));

  useEffect(() => { trackCalcUse("scan-planner"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const clsConfig = MARSSIM_CLASSES.find(c => c.cls === mClass)!;

  // Instrument width
  const instrWidth = instrIdx === INSTRUMENTS.length - 1
    ? (parseFloat(customWidth) || 30)
    : INSTRUMENTS[instrIdx].width;

  const L_ft = parseFloat(lengthFt) || 0;
  const W_ft = parseFloat(widthFt)  || 0;
  const speed = parseFloat(speedCmS) || 5;

  // Convert to cm
  const L_cm = L_ft * 30.48;
  const W_cm = W_ft * 30.48;

  // Grid spacing: spacing = instrument_width / coverage_fraction
  const spacing_cm = instrWidth / clsConfig.coverage;
  const spacing_ft  = spacing_cm / 30.48;
  const spacing_in  = spacing_cm / 2.54;

  // Number of scan lines (along the width direction)
  const nLines = Math.ceil(W_cm / spacing_cm) + 1;

  // Total scan distance (serpentine pattern — lines run along length)
  const totalDistCm = nLines * L_cm;
  const totalDistFt = totalDistCm / 30.48;

  // Survey time
  const timeSec = totalDistCm / speed;

  // Area
  const areaSqFt = L_ft * W_ft;

  // Scan line positions for SVG (in ft units, will scale to SVG)
  const SVG_W = 540;
  const SVG_H = Math.round(SVG_W * (W_ft / Math.max(L_ft, 0.01)));
  const svgH = Math.min(Math.max(SVG_H, 120), 340);

  const scaleX = (SVG_W - 40) / Math.max(L_ft, 1);
  const scaleY = (svgH - 40) / Math.max(W_ft, 1);
  const ox = 20; const oy = 20;

  const scanLines = useMemo(() => {
    if (!L_ft || !W_ft || instrWidth <= 0) return [];
    const lines: { y: number; idx: number }[] = [];
    for (let i = 0; i < nLines; i++) {
      const yFt = Math.min(i * spacing_ft, W_ft);
      lines.push({ y: yFt, idx: i });
    }
    return lines;
  }, [nLines, spacing_ft, W_ft, L_ft]);

  function generateScanReport() {
    const esc = (s: string) => s ? String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;") : "";
    const safe = (s: string, fallback = "—") => esc(s) || fallback;
    if (!L_ft || !W_ft || instrWidth <= 0) return;
    const now = new Date();
    const instrLabel = instrIdx === INSTRUMENTS.length - 1
      ? `Custom / ${instrWidth} cm probe`
      : INSTRUMENTS[instrIdx].label;
    const fieldInstructions = scanLines.map((line, i) => {
      const even = i % 2 === 0;
      return `<tr>
        <td>${i + 1}</td>
        <td>${line.y.toFixed(1)}'</td>
        <td>${(line.y * 30.48).toFixed(0)} cm</td>
        <td>${even ? "→ West to East" : "← East to West"}</td>
        <td>${L_ft.toFixed(0)} ft (${(L_ft * 30.48).toFixed(0)} cm)</td>
      </tr>`;
    }).join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(meta.reportTitle) || "MARSSIM Scan Survey Plan"}${meta.surveyUnit ? " — " + esc(meta.surveyUnit) : ""}${meta.reportNo ? " — " + esc(meta.reportNo) : ""}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #111; background: #fff; }
  .page { max-width: 8.5in; margin: 0 auto; padding: 0.75in 0.85in 1in; }
  h1 { font-size: 14pt; font-weight: bold; text-align: center; }
  h2 { font-size: 11pt; font-weight: bold; margin: 22px 0 8px; border-bottom: 1.5px solid #222; padding-bottom: 3px; text-transform: uppercase; letter-spacing: 0.04em; }
  h3 { font-size: 10.5pt; font-weight: bold; margin: 14px 0 6px; }
  p { margin: 6px 0; line-height: 1.55; }
  .header-box { border: 2px solid #111; margin-bottom: 20px; }
  .header-top { background: #0c4a6e; color: #fff; text-align: center; padding: 10px 14px 8px; }
  .header-top h1 { color: #fff; font-size: 15pt; margin-bottom: 2px; }
  .header-top .sub { color: #bae6fd; font-size: 10pt; margin: 2px 0; }
  .header-meta { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid #111; }
  .meta-cell { padding: 6px 12px; font-size: 9.5pt; border-right: 1px solid #ccc; }
  .meta-cell:nth-child(even) { border-right: none; }
  .meta-cell:nth-child(n+3) { border-top: 1px solid #ccc; }
  .meta-label { font-weight: bold; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #555; display: block; }
  .meta-value { font-size: 10pt; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 9.5pt; }
  th { background: #0c4a6e; color: #fff; padding: 6px 9px; text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; }
  td { padding: 5px 9px; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f0f9ff; }
  .params-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 10px 0 16px; }
  .params-box { border: 1px solid #cbd5e1; border-radius: 3px; padding: 10px 14px; }
  .params-box h3 { font-size: 9pt; margin: 0 0 8px; }
  .params-row { display: flex; justify-content: space-between; font-size: 9.5pt; padding: 2px 0; border-bottom: 1px dotted #e2e8f0; }
  .params-row:last-child { border: none; }
  .class-badge { display: inline-block; padding: 4px 12px; border-radius: 3px; font-weight: bold; font-size: 10pt; margin-bottom: 10px; color: #fff; background: ${clsConfig.cls === 1 ? "#dc2626" : clsConfig.cls === 2 ? "#d97706" : "#16a34a"}; }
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
      <h1>${esc(meta.reportTitle) || "MARSSIM Final Status Survey — Scan Survey Procedure Sheet"}</h1>
      ${meta.organization ? `<div style="margin-top:8px;font-weight:bold;color:#fff">${esc(meta.organization)}</div>` : ""}
      <div class="sub">Scan Grid Plan · NUREG-1575 Rev. 1, §9.4 · ${clsConfig.label}</div>
      <div class="sub" style="color:#7dd3fc;font-size:9pt;margin-top:4px">10 CFR 20.1402 · MARSSIM Scan Coverage Requirements</div>
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${safe(meta.reportNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${safe(meta.reportDate)}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${safe(meta.facility)}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${safe(meta.projectNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit ID</span><span class="meta-value">${safe(meta.surveyUnit)}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide</span><span class="meta-value">${safe(meta.isotope)}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${safe(meta.preparedBy)}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${safe(meta.reviewedBy)}</span></div>
    </div>
  </div>

  <div class="caveat">
    <strong>Notice:</strong> This scan procedure sheet was generated by the Kojie MARSSIM Scan Grid Planner.
    Scan times are estimates at constant speed — actual survey time will be 2–3× larger due to setup, turnarounds, and documentation.
    This document must be reviewed and approved by a licensed health physicist before field implementation.
  </div>

  <section>
    <h2>1. Survey Classification</h2>
    <div class="class-badge">${clsConfig.label}</div>
    <p>${clsConfig.desc}</p>
    <p><strong>Required scan coverage:</strong> ${(clsConfig.coverage * 100).toFixed(0)}% — scan lines must be placed at intervals not exceeding ${spacing_cm.toFixed(1)} cm (${spacing_in.toFixed(1)} in) per NUREG-1575 §9.4.</p>
  </section>

  <section>
    <h2>2. Survey Unit Parameters</h2>
    <div class="params-grid">
      <div class="params-box">
        <h3>Room / Area Dimensions</h3>
        <div class="params-row"><span>Length (scan direction)</span><span>${L_ft.toFixed(1)} ft (${L_cm.toFixed(0)} cm)</span></div>
        <div class="params-row"><span>Width (perpendicular)</span><span>${W_ft.toFixed(1)} ft (${W_cm.toFixed(0)} cm)</span></div>
        <div class="params-row"><span>Total area</span><span>${areaSqFt.toFixed(0)} ft² (${(areaSqFt * 929.03).toFixed(0)} cm²)</span></div>
      </div>
      <div class="params-box">
        <h3>Scan Parameters</h3>
        <div class="params-row"><span>Instrument / probe</span><span>${safe(meta.instrument, instrLabel)}</span></div>
        <div class="params-row"><span>Probe effective width</span><span>${instrWidth} cm (${(instrWidth / 2.54).toFixed(1)} in)</span></div>
        <div class="params-row"><span>Grid spacing (max allowed)</span><span>${spacing_cm.toFixed(1)} cm · ${spacing_in.toFixed(1)}" · ${spacing_ft.toFixed(2)} ft</span></div>
        <div class="params-row"><span>Scan speed (target)</span><span>${speedCmS} cm/s (${(parseFloat(speedCmS) / 30.48 * 60).toFixed(1)} ft/min)</span></div>
      </div>
    </div>
  </section>

  <section>
    <h2>3. Scan Grid Summary</h2>
    <table>
      <thead><tr><th>Parameter</th><th>Value</th></tr></thead>
      <tbody>
        <tr><td>Number of scan lines</td><td><strong>${nLines}</strong></td></tr>
        <tr><td>Line spacing</td><td>${spacing_cm.toFixed(1)} cm (${spacing_in.toFixed(1)} in)</td></tr>
        <tr><td>Total scan distance</td><td>${totalDistFt.toFixed(0)} ft (${totalDistCm.toFixed(0)} cm)</td></tr>
        <tr><td>Estimated minimum scan time (at ${speedCmS} cm/s)</td><td>${timeSec < 60 ? timeSec.toFixed(0) + " s" : timeSec < 3600 ? (timeSec/60).toFixed(1) + " min" : (timeSec/3600).toFixed(2) + " hr"}</td></tr>
        <tr><td>Practical survey time (2–3× estimate for setup/turnaround)</td><td>${(timeSec * 2 / 60).toFixed(0)} – ${(timeSec * 3 / 60).toFixed(0)} min</td></tr>
        <tr><td>Scan pattern</td><td>Serpentine (alternating direction each line)</td></tr>
        <tr><td>Coverage achieved</td><td>${(clsConfig.coverage * 100).toFixed(0)}% (${clsConfig.label} requirement)</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>4. Field Instructions — Scan Line Positions</h2>
    <p>Starting at the south/west corner of the survey unit, proceed along each scan line in the direction indicated. Use measurement tape or chalk line to mark scan line positions before beginning. Announce each line number verbally for the recorder.</p>
    <table>
      <thead>
        <tr>
          <th>Line #</th>
          <th>Position (from start edge)</th>
          <th>Position (cm)</th>
          <th>Direction</th>
          <th>Distance to scan</th>
        </tr>
      </thead>
      <tbody>${fieldInstructions}</tbody>
    </table>
    ${nLines > 30 ? `<p style="font-size:8.5pt;color:#64748b;font-style:italic">Table shows all ${nLines} scan lines. Print additional copies if needed for field use.</p>` : ""}
  </section>

  <section>
    <h2>5. Field Documentation Requirements</h2>
    <p>The surveyor must record the following for each scan line per NUREG-1575 §9.4 and site-specific procedures:</p>
    <p>□ Surveyor name, date, and time of each scan pass</p>
    <p>□ Instrument ID, serial number, and calibration date</p>
    <p>□ Background count rate measured before and after each survey unit</p>
    <p>□ Any elevated readings (&gt; 2× background) — location and maximum reading</p>
    <p>□ Any areas skipped (fixed equipment, etc.) — documented with dimensions</p>
    <p>□ Actual scan speed estimated (count any 10-second intervals)</p>
  </section>

  <section>
    <h2>6. Regulatory Basis</h2>
    <p class="reg-cite">• NUREG-1575, Rev. 1 — MARSSIM, §9.4: Scan Survey Coverage Requirements</p>
    <p class="reg-cite">• NUREG-1575, Table 7.1: Scanning minimum detectable concentrations</p>
    <p class="reg-cite">• NUREG-1757, Vol. 2 — Consolidated Decommissioning Guidance</p>
    <p class="reg-cite">• 10 CFR 20.1402 — Radiological criteria for unrestricted use</p>
  </section>

  <section>
    <h2>7. Approvals</h2>
    <div class="sig-grid">
      <div class="sig-block">
        <div class="sig-label">Prepared By (Health Physicist / RSO)</div>
        <div class="sig-name">${safe(meta.preparedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${safe(meta.reportDate)}</div>
      </div>
      <div class="sig-block">
        <div class="sig-label">Reviewed By (Senior HP / Consultant of Record)</div>
        <div class="sig-name">${safe(meta.reviewedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ____________________</div>
      </div>
    </div>
  </section>

  <div class="footer">
    Generated ${now.toISOString().replace("T"," ").slice(0,19)} UTC by Kojie MARSSIM Scan Grid Planner · kojie.works/kojie-tools/scan-planner ·
    For regulatory submissions, this procedure must be reviewed and countersigned by a licensed health physicist.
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
        title="MARSSIM Scan Survey Grid Planner — Scan Spacing, Distance, Time | Kojie"
        description="Licensed MARSSIM scan survey grid planner for nuclear decommissioning. Calculate scan grid spacing, total scan distance, and estimated survey time for Class 1/2/3 survey units per NUREG-1575 Rev.1. Includes SVG floor plan visualisation."
        keywords="MARSSIM scan planner, radiation scan grid spacing, FSS scan survey calculator, NUREG-1575 scan spacing, Class 1 scan coverage, nuclear decommissioning scan time, MARSSIM scan pattern, 100 percent scan coverage Class 1"
        canonical="https://kojie.works/kojie-tools/scan-planner"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie MARSSIM Scan Survey Grid Planner",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Calculates MARSSIM scan grid spacing, total scan distance, and estimated survey time per NUREG-1575 Rev.1. Generates SVG floor plan with scan lines and grid coordinates.",
            "url": "https://kojie.works/kojie-tools/scan-planner",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Scan Survey Grid Planner", "item": "https://kojie.works/kojie-tools/scan-planner" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground marssim-grid">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-400 font-mono text-xs uppercase tracking-wider mb-6">
            <Grid3x3 className="w-3.5 h-3.5" />
            MARSSIM · NUREG-1575 Rev. 1
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Scan Survey<br />
            <span className="text-sky-400">Grid Planner</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Calculate scan grid spacing, total scan distance, and estimated survey time for
            MARSSIM Class 1/2/3 survey units. Generates a visual floor plan with scan lines
            and grid coordinates for documentation.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        {/* MARSSIM class selector */}
        <div className="rounded-2xl border border-border marssim-card p-6">
          <h2 className="font-display font-bold text-lg mb-4">Survey Unit Classification</h2>
          <div className="grid md:grid-cols-3 gap-3">
            {MARSSIM_CLASSES.map(c => (
              <button key={c.cls} onClick={() => setMClass(c.cls)}
                className={`rounded-xl border p-4 text-left transition-all ${mClass === c.cls ? `border-[${c.color}]` : "border-border bg-muted/10 hover:bg-muted/20"}`}
                style={mClass === c.cls ? { borderColor: c.color, background: `${c.color}12` } : {}}>
                <div className="font-black font-display text-2xl mb-1" style={{ color: c.color }}>{c.label}</div>
                <div className="text-xs font-mono" style={{ color: c.color }}>
                  {(c.coverage * 100).toFixed(0)}% scan coverage
                </div>
                <div className="text-[13px] text-muted-foreground mt-1 leading-snug">{c.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Inputs */}
        <div className="rounded-2xl border border-border marssim-card p-6">
          <h2 className="font-display font-bold text-lg mb-5">Survey Unit &amp; Instrument Parameters</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Length (ft)</label>
                  <input type="number" min="1" step="0.5" value={lengthFt}
                    onChange={e => setLengthFt(e.target.value)} placeholder="40"
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/30" />
                </div>
                <div>
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Width (ft)</label>
                  <input type="number" min="1" step="0.5" value={widthFt}
                    onChange={e => setWidthFt(e.target.value)} placeholder="20"
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/30" />
                </div>
              </div>
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Instrument / Probe</label>
                <select value={instrIdx} onChange={e => setInstrIdx(parseInt(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-muted/30 text-sm appearance-none focus:outline-none focus:ring-2 focus:ring-sky-500/30">
                  {INSTRUMENTS.map((ins, i) => (
                    <option key={i} value={i}>{ins.label}{ins.width ? ` — ${ins.width} cm` : ""}</option>
                  ))}
                </select>
                {instrIdx === INSTRUMENTS.length - 1 && (
                  <input type="number" min="1" max="100" value={customWidth}
                    onChange={e => setCustomWidth(e.target.value)} placeholder="Probe width (cm)"
                    className="mt-2 w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/30" />
                )}
              </div>
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Scan Speed (cm/s)</label>
                <input type="number" min="1" max="30" step="0.5" value={speedCmS}
                  onChange={e => setSpeedCmS(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/30" />
                <div className="mt-1 flex gap-2">
                  {[["3","3 — careful scan"],["5","5 — MARSSIM default"],["10","10 — rapid scan"]].map(([v,l]) => (
                    <button key={v} onClick={() => setSpeedCmS(v)}
                      className="px-2 py-0.5 rounded text-[13px] font-mono border border-border hover:border-sky-500/40 hover:text-sky-300 transition-all">
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              {/* KUMC presets */}
              <div className="flex gap-2">
                <button onClick={() => { setLengthFt("40"); setWidthFt("20"); setMClass(2); }}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-mono border font-bold hover:opacity-80 transition-all"
                  style={{ background: "#0ea5e915", borderColor: "#0ea5e940", color: "#38bdf8" }}>
                  KUMC lab room (Class 2)
                </button>
                <button onClick={() => { setLengthFt("80"); setWidthFt("15"); setMClass(1); }}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-mono border font-bold hover:opacity-80 transition-all"
                  style={{ background: "#ff475715", borderColor: "#ff475740", color: "#ff6b6b" }}>
                  KUMC corridor (Class 1)
                </button>
              </div>
            </div>

            {/* Results summary */}
            {L_ft > 0 && W_ft > 0 && instrWidth > 0 && (
              <div className="space-y-3">
                {[
                  { label: "Scan Line Spacing", value: `${spacing_cm.toFixed(1)} cm`, sub: `${spacing_in.toFixed(1)} inches · ${spacing_ft.toFixed(2)} ft`, icon: Ruler },
                  { label: "Number of Scan Lines", value: `${nLines}`, sub: `across ${widthFt} ft width`, icon: Grid3x3 },
                  { label: "Total Scan Distance", value: `${(totalDistFt).toFixed(0)} ft`, sub: `${(totalDistCm / 100).toFixed(0)} m`, icon: Ruler },
                  { label: "Estimated Survey Time", value: fmtTime(timeSec), sub: `at ${speedCmS} cm/s scan speed`, icon: Clock },
                ].map(({ label, value, sub, icon: Icon }) => (
                  <div key={label} className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 flex items-center gap-3">
                    <Icon className="w-4 h-4 text-sky-400 shrink-0" />
                    <div className="flex-1">
                      <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
                      <p className="text-lg font-display font-black text-sky-300">{value}</p>
                      <p className="text-[13px] text-muted-foreground">{sub}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* SVG Grid Visualization */}
        {L_ft > 0 && W_ft > 0 && scanLines.length > 0 && (
          <div className="rounded-2xl border border-border marssim-card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display font-bold">Survey Unit Floor Plan — Scan Grid</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {L_ft} ft × {W_ft} ft · {clsConfig.label} · {nLines} scan lines at {spacing_cm.toFixed(1)} cm spacing
                </p>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={showCoords} onChange={e => setShowCoords(e.target.checked)} className="accent-sky-500" />
                Show coordinates
              </label>
            </div>

            <div className="overflow-x-auto">
              <svg width="100%" viewBox={`0 0 ${SVG_W} ${svgH + 60}`} style={{ maxWidth: SVG_W }}>
                {/* Room outline */}
                <rect x={ox} y={oy} width={L_ft * scaleX} height={W_ft * scaleY}
                  fill="#0f172a" stroke="#334155" strokeWidth="1.5" />

                {/* Scan bands (colored alternating) */}
                {scanLines.map((line, i) => {
                  const y = oy + line.y * scaleY;
                  const nextY = i < scanLines.length - 1 ? oy + scanLines[i + 1].y * scaleY : oy + W_ft * scaleY;
                  const bandH = nextY - y;
                  return (
                    <rect key={i} x={ox} y={y} width={L_ft * scaleX} height={Math.max(0, bandH)}
                      fill={i % 2 === 0 ? `${clsConfig.color}18` : `${clsConfig.color}08`}
                      stroke="none" />
                  );
                })}

                {/* Scan lines */}
                {scanLines.map(line => {
                  const y = oy + line.y * scaleY;
                  return (
                    <line key={line.idx} x1={ox} y1={y} x2={ox + L_ft * scaleX} y2={y}
                      stroke={clsConfig.color} strokeWidth="1" strokeOpacity="0.7"
                      strokeDasharray={mClass === 1 ? "none" : mClass === 2 ? "none" : "4 2"} />
                  );
                })}

                {/* Coordinate labels on scan lines (every 3rd line) */}
                {showCoords && scanLines.filter((_, i) => i % Math.max(1, Math.floor(nLines / 8)) === 0).map(line => {
                  const y = oy + line.y * scaleY;
                  const yFt = (line.y).toFixed(1);
                  return (
                    <g key={`label-${line.idx}`}>
                      <text x={ox - 3} y={y + 3} textAnchor="end" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                        {yFt}'
                      </text>
                    </g>
                  );
                })}

                {/* X-axis ruler */}
                {[0, L_ft * 0.25, L_ft * 0.5, L_ft * 0.75, L_ft].map(xVal => (
                  <g key={xVal}>
                    <line x1={ox + xVal * scaleX} y1={oy + W_ft * scaleY} x2={ox + xVal * scaleX} y2={oy + W_ft * scaleY + 6}
                      stroke="#475569" strokeWidth="1" />
                    <text x={ox + xVal * scaleX} y={oy + W_ft * scaleY + 15} textAnchor="middle"
                      fill="#94a3b8" fontSize="8" fontFamily="monospace">{xVal.toFixed(0)}'</text>
                  </g>
                ))}

                {/* Dimension labels */}
                <text x={ox + (L_ft * scaleX) / 2} y={oy + W_ft * scaleY + 30}
                  textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="monospace">
                  Length: {L_ft} ft
                </text>
                <text x={ox - 15} y={oy + (W_ft * scaleY) / 2}
                  textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="monospace"
                  transform={`rotate(-90, ${ox - 15}, ${oy + (W_ft * scaleY) / 2})`}>
                  Width: {W_ft} ft
                </text>

                {/* Legend */}
                <g transform={`translate(${ox}, ${oy + W_ft * scaleY + 42})`}>
                  <line x1={0} y1={4} x2={20} y2={4} stroke={clsConfig.color} strokeWidth="1.5" />
                  <text x={25} y={7} fill="#94a3b8" fontSize="9" fontFamily="monospace">
                    Scan line (spacing: {spacing_cm.toFixed(1)} cm · {spacing_in.toFixed(1)}")
                  </text>
                  <text x={200} y={7} fill="#94a3b8" fontSize="9" fontFamily="monospace">
                    {clsConfig.label} · {(clsConfig.coverage * 100).toFixed(0)}% coverage · {nLines} lines · {fmtTime(timeSec)}
                  </text>
                </g>
              </svg>
            </div>
          </div>
        )}

        {/* MARSSIM scan requirements reference */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Info className="w-4 h-4 text-sky-400" />
            <h3 className="font-display font-bold">MARSSIM Scan Survey Requirements (NUREG-1575 §9.4)</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left py-2 pr-4">Class</th>
                  <th className="text-right pr-4">Coverage</th>
                  <th className="text-right pr-4">Spacing (30 cm probe)</th>
                  <th className="text-right pr-4">Spacing (15 cm probe)</th>
                  <th className="text-left">Definition</th>
                </tr>
              </thead>
              <tbody>
                {MARSSIM_CLASSES.map(c => (
                  <tr key={c.cls} className={`border-b border-border/50 ${c.cls === mClass ? "bg-sky-500/5" : ""}`}>
                    <td className="py-2 pr-4 font-black font-display text-sm" style={{ color: c.color }}>{c.label}</td>
                    <td className="text-right pr-4 font-mono">{(c.coverage * 100).toFixed(0)}%</td>
                    <td className="text-right pr-4 font-mono">{(30 / c.coverage).toFixed(0)} cm</td>
                    <td className="text-right pr-4 font-mono">{(15 / c.coverage).toFixed(0)} cm</td>
                    <td className="text-muted-foreground text-[13px]">{c.desc.split(" — ")[0]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[13px] text-muted-foreground/60 mt-3">
            Scan MDC must be ≤ DCGL_W ÷ 3 to ensure adequate sensitivity. Verify instrument MDC against DCGL_W before survey.
            MARSSIM allows reduced scan coverage for Class 2/3 units when supported by ICS data showing low contamination probability.
          </p>
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Planning Tool.</strong> Scan times are estimates based on a continuous serpentine scan pattern
            at constant speed. Actual survey times include setup, turnarounds, background pauses, probe positioning, and documentation —
            typically 2–3× the calculated scan time. Scan grid must be documented in the Final Status Survey Plan per NUREG-1575 §9.
          </div>
        </div>

        {/* Report header info + Generate Report */}
        {L_ft > 0 && W_ft > 0 && instrWidth > 0 && (
          <div className="space-y-3">
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <button
                onClick={() => setShowMeta(p => !p)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-muted/30 transition-colors"
              >
                <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <FileText className="w-4 h-4 text-sky-400" /> Report Header Info
                  <span className="text-xs font-normal text-muted-foreground">(optional — fills the procedure sheet)</span>
                </span>
                <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${showMeta ? "rotate-90" : ""}`} />
              </button>
              {showMeta && (
                <div className="px-5 pb-5 border-t border-border grid grid-cols-2 gap-3 pt-4">
                  {([
                    ["organization", "Organization Name"],
                    ["reportTitle", "Approval Report Title"],
                    ["facility",    "Facility / Site Name"],
                    ["surveyUnit",  "Survey Unit ID"],
                    ["isotope",     "Radionuclide"],
                    ["instrument",  "Instrument / Serial No."],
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
                        className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder={label}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={generateScanReport}
              className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-sm transition-colors"
            >
              <FileText className="w-4 h-4" />
              Generate Professional Report (Scan Survey Procedure Sheet)
            </button>
          </div>
        )}

        <CalcLeadCapture hasResult={true} source="scan-planner" />
      </div>
    </div>
    </>
  );
}
