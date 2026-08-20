/**
 * Sum of Fractions (SOF) Calculator
 *
 * Four regulatory modes:
 *  1. Volumetric Release (pCi/g) — DOE/NRC screening level fractions
 *     SOF = Σ(C_i / SL_i) ≤ 1.0 → volumetric release is allowed
 *     Reference: NUREG-1575, DOE-STD-5400.5, facility-specific RCAs
 *  2. MARSSIM Survey Unit — SOF = Σ(C_i / DCGL_W_i) ≤ 1.0 to pass FSS
 *     Reference: NUREG-1575 Rev.1 §4.4.2; NUREG-1757 Vol.2
 *  3. Waste Classification — 10 CFR 61.55 Table 2 (short-lived) and Table 1 (long-lived)
 *  4. Mixed Airborne (DAC) — SOF_DAC = Σ(C_i / DAC_i) ≤ 1.0
 *     Reference: 10 CFR 835.209(c)
 */
import { useState, useEffect, useRef } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import FailCTA from "@/components/FailCTA";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { trackCalcUse } from "@/lib/calcTrack";
import {
  AlertTriangle, CheckCircle2, FileText, Printer, Info,
  ChevronDown, FlaskConical, Sigma,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";
import { findNuclide } from "@/ontology";
import { MultiNuclideEvidencePanel } from "@/components/MarssimEvidence";

// ── Volumetric Release screening levels (pCi/g) ───────────────────────────────
// Source: DOE-STD-5400.5 / facility-specific RCA / MARSSIM approach
// Screening levels: 3 pCi/g for TRU/alpha emitters, 30 pCi/g for beta/gamma
interface VolNuclide {
  id: string;
  label: string;
  screeningLevel: number;
  unit: string;
  note: string;
}

// ── Wiring: pull nuclide rows from the central ontology ─────────────────────
// All four arrays below were previously hard-coded duplicates of constants
// in DcglCalculator, DacCalculator, etc. They are now derived from
// `@/ontology` so a single edit to NUCLIDES propagates to every calculator.
// Display order and any non-ontology entries (e.g. "C-14m" activated metal,
// "Pu-239/240" / "U-233/234" combined alpha-spec rows) are preserved
// locally to keep the UI behaviour identical.

const ORDER_VOLUMETRIC = ["Am-241","Np-237","Pu-238","Pu-239/240","Th-228","Th-230","Th-232","Tc-99","U-233/234","U-235","U-238"];
const VOL_OVERRIDES: Record<string, { screeningLevel: number; note: string }> = {
  "Am-241":     { screeningLevel: 3,  note: "TRU alpha — DOE-STD-5400.5 Table 5.1 Class 3 (unrestricted release criterion)" },
  "Np-237":     { screeningLevel: 30, note: "Long-lived transuranic — 30 pCi/g screening level per facility RCA" },
  "Pu-238":     { screeningLevel: 3,  note: "TRU alpha — 3 pCi/g per DOE-STD-5400.5 Class 3" },
  "Pu-239/240": { screeningLevel: 3,  note: "TRU alpha — combined Pu-239/Pu-240 per alpha spec; 3 pCi/g per Class 3" },
  "Th-228":     { screeningLevel: 3,  note: "Natural series Th alpha — 3 pCi/g screening level" },
  "Th-230":     { screeningLevel: 3,  note: "Natural series Th alpha — 3 pCi/g screening level" },
  "Th-232":     { screeningLevel: 3,  note: "Natural series Th alpha — 3 pCi/g screening level" },
  "Tc-99":      { screeningLevel: 30, note: "Beta emitter — 30 pCi/g per facility volumetric screening criteria" },
  "U-233/234":  { screeningLevel: 30, note: "Combined U-233/U-234 by alpha spec — 30 pCi/g beta/gamma tier" },
  "U-235":      { screeningLevel: 30, note: "Depleted/natural uranium beta/gamma component — 30 pCi/g screening" },
  "U-238":      { screeningLevel: 30, note: "Natural/depleted uranium — 30 pCi/g beta/gamma screening level" },
};
const VOLUMETRIC_NUCLIDES: VolNuclide[] = ORDER_VOLUMETRIC.map((id) => ({
  id, label: id, unit: "pCi/g", ...VOL_OVERRIDES[id],
}));

// MARSSIM DCGL_W list (dpm/100cm²) — preserves original display order.
const MARSSIM_ORDER = ["C-14","H-3","Co-60","Cs-137","Sr-90","Tc-99","Ni-63","Fe-55","Mn-54","Eu-152","Eu-154","I-129","Ra-226","Th-232","U-238","U-235","Pu-239","Pu-240","Am-241"];
const MARSSIM_NUCLIDES = MARSSIM_ORDER
  .map((id) => findNuclide(id))
  .filter((n): n is NonNullable<typeof n> => !!n && typeof n.dcglW_dpm_100cm2 === "number")
  .map((n) => ({ id: n.id, label: n.id, dcglW: n.dcglW_dpm_100cm2!, unit: "dpm/100cm²" as const }));

// 10 CFR 61.55 waste classification (Ci/m³).
interface WCNuclide {
  id: string; label: string; table: 1 | 2;
  classA?: number; classB?: number; classC?: number;
  isTRU?: boolean; note?: string;
}
// "C-14m" (C-14 in activated metal, Table 1 Class C = 8 Ci/m³) is a
// MORE-RESTRICTIVE sub-entry of 10 CFR 61.55 Table 1 for the activated-metal
// waste form — distinct from the general "C-14" Table 1 row (classA 8,
// classC 80). Kept local because it is not a distinct nuclide in the
// ontology. (Prior comment mis-stated C-14 as a Table 2 entry —
// REVISION 2026-05-23-b reclassified it to Table 1 per 10 CFR 61.55.)
const WC_LOCAL_NOTES: Record<string, string> = {
  "H-3":  "Table 2. H-3 has only a Class A limit.",
  "C-14": "Table 1. General C-14 (not in activated metal): Class A = 8 Ci/m³, Class C = 80 Ci/m³.",
};
const WC_ORDER_TABLE2 = ["H-3","Mn-54","Fe-55","Co-58","Co-60","Ni-63","Sr-90","Cs-137"];
const WC_ORDER_TABLE1 = ["C-14","Ni-59","Nb-94","Tc-99","I-129","Ra-226","Ra-228","Th-230","Th-232","U-234","U-235","U-238","Pu-241","Pu-238","Pu-239","Pu-240","Am-241","Am-243","Cm-244","Np-237"];
const wcFromOntology = (id: string): WCNuclide | null => {
  const n = findNuclide(id);
  if (!n || n.wasteTable === undefined) return null;
  return {
    id: n.id, label: n.id, table: n.wasteTable,
    classA: n.classA_Ci_m3, classB: n.classB_Ci_m3, classC: n.classC_Ci_m3,
    isTRU: n.isTRU, note: WC_LOCAL_NOTES[n.id],
  };
};
const WC_NUCLIDES: WCNuclide[] = [
  ...WC_ORDER_TABLE2.map(wcFromOntology).filter((x): x is WCNuclide => !!x),
  { id: "C-14m", label: "C-14 (activated metal)", table: 1, classC: 8 },
  ...WC_ORDER_TABLE1.map(wcFromOntology).filter((x): x is WCNuclide => !!x),
];

// 10 CFR 835 Appendix A DAC values (μCi/mL). Display labels preserve the
// original chemical-form annotations for H-3 / C-14.
const DAC_LABELS: Record<string, string> = { "H-3": "H-3 (HTO)", "H-3g": "H-3 (gas)", "C-14": "C-14 (CO₂)" };
const DAC_ORDER = ["H-3","H-3g","C-14","Fe-55","Mn-54","Co-60","Ni-63","Sr-90","Nb-94","Tc-99","I-129","I-131","Cs-137","Ra-226","Th-232","U-234","U-235","U-238","Pu-238","Pu-239","Pu-240","Pu-241","Am-241","Cm-244","Eu-152","Eu-154"];
const DAC_NUCLIDES = DAC_ORDER
  .map((id) => findNuclide(id))
  .filter((n): n is NonNullable<typeof n> => !!n && typeof n.dac_uCi_mL === "number")
  .map((n) => ({ id: n.id, label: DAC_LABELS[n.id] ?? n.id, dac: n.dac_uCi_mL! }));

type Mode = "volumetric" | "marssim" | "waste" | "dac";

interface Row {
  id: number;
  nuclideId: string;
  measured: string;
  customLimit: string;
  useCustom: boolean;
  truNciG?: string;
}

// Volumetric rows are locked to the 11 standard nuclides
interface VolRow {
  id: number;
  nuclide: VolNuclide;
  measured: string;
  customLimit: string;
  useCustom: boolean;
}

let _nextId = 1;
const newRow = (): Row => ({ id: _nextId++, nuclideId: "", measured: "", customLimit: "", useCustom: false });
const buildVolRows = (): VolRow[] =>
  VOLUMETRIC_NUCLIDES.map(n => ({ id: _nextId++, nuclide: n, measured: "", customLimit: "", useCustom: false }));

function fmtSci(v: number, sig = 3): string {
  if (v === 0) return "0";
  if (!isFinite(v)) return "—";
  const exp = Math.floor(Math.log10(Math.abs(v)));
  const mantissa = v / Math.pow(10, exp);
  if (exp === 0) return mantissa.toFixed(sig);
  const supDigits = (n: number) => String(Math.abs(n)).split("").map(d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d]).join("");
  return `${mantissa.toFixed(2)}×10${exp < 0 ? "⁻" : ""}${supDigits(exp)}`;
}

function fmtSOF(v: number): string {
  if (!isFinite(v) || v === 0) return "0.000";
  if (v < 0.001) return v.toExponential(3);
  return v.toFixed(4);
}

// Real-world report uses 8 decimal places for volumetric fractions
function fmtVolFrac(v: number): string {
  if (!isFinite(v) || v === 0) return "0.00000000";
  return v.toFixed(8);
}

function fmtPCi(v: number): string {
  if (v === 0) return "0";
  if (Math.abs(v) < 0.001) return v.toExponential(4);
  if (Math.abs(v) >= 1000) return v.toLocaleString();
  return v.toPrecision(4).replace(/\.?0+$/, "");
}

export default function SumOfFractionsCalculator() {
  const [mode, setMode]           = useState<Mode>("volumetric");
  const [rows, setRows]           = useState<Row[]>([newRow(), newRow()]);
  const [volRows, setVolRows]     = useState<VolRow[]>(buildVolRows);
  const [facility, setFacility]   = useState("");
  const [location, setLocation]   = useState("");
  const [surveyDate, setSurveyDate] = useState(new Date().toISOString().slice(0, 10));
  const [surveyor, setSurveyor]   = useState("");
  const [surveyUnit, setSurveyUnit] = useState("");
  const [sampleId, setSampleId]   = useState("");
  const [showInfo, setShowInfo]   = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => { trackCalcUse("sum-of-fractions"); }, []);

  const addRow = () => setRows(prev => [...prev, newRow()]);
  const removeRow = (id: number) => setRows(prev => prev.filter(r => r.id !== id));
  const updateRow = (id: number, patch: Partial<Row>) =>
    setRows(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));
  const updateVolRow = (id: number, patch: Partial<VolRow>) =>
    setVolRows(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));

  // ── Volumetric calculations ───────────────────────────────────────────────
  const volCalc = volRows.map(r => {
    const sl = r.useCustom ? parseFloat(r.customLimit) : r.nuclide.screeningLevel;
    const c  = parseFloat(r.measured) || 0;
    const fraction = sl > 0 && c > 0 ? c / sl : 0;
    return { ...r, sl, c, fraction };
  });
  const sofVol  = volCalc.reduce((s, r) => s + r.fraction, 0);
  const volPass = sofVol <= 1.0;

  // ── MARSSIM calculations ──────────────────────────────────────────────────
  const marsRows = rows.map(r => {
    const nuclide = MARSSIM_NUCLIDES.find(n => n.id === r.nuclideId);
    const limit = r.useCustom ? parseFloat(r.customLimit) : nuclide?.dcglW ?? 0;
    const measured = parseFloat(r.measured) || 0;
    const fraction = limit > 0 && measured > 0 ? measured / limit : 0;
    return { ...r, nuclide, limit, measured, fraction };
  });
  const sofMars = marsRows.reduce((s, r) => s + r.fraction, 0);
  const marsPass = sofMars <= 1.0;

  // ── Waste Classification calculations ────────────────────────────────────
  const wcRows = rows.map(r => {
    const nuclide = WC_NUCLIDES.find(n => n.id === r.nuclideId);
    const measured = parseFloat(r.measured) || 0;
    const truNciG  = parseFloat(r.truNciG ?? "") || 0;
    const isTRU    = nuclide?.isTRU ?? false;
    const isGTCC   = isTRU && truNciG > 100;
    const fracA = !isTRU && nuclide?.classA && nuclide.classA > 0 ? measured / nuclide.classA : 0;
    const fracB = !isTRU && nuclide?.classB && nuclide.classB > 0 ? measured / nuclide.classB : 0;
    const fracC = !isTRU && nuclide?.classC && nuclide.classC > 0 ? measured / nuclide.classC : 0;
    return { ...r, nuclide, measured, truNciG, isTRU, isGTCC, fracA, fracB, fracC };
  });
  const sofA    = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 2).reduce((s, r) => s + r.fracA, 0);
  const sofB    = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 2).reduce((s, r) => {
    const limit = r.nuclide?.classB ?? r.nuclide?.classA;
    return s + (limit && limit > 0 ? r.measured / limit : 0);
  }, 0);
  const sofC_t2 = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 2).reduce((s, r) => {
    const limit = r.nuclide?.classC ?? r.nuclide?.classB ?? r.nuclide?.classA;
    return s + (limit && limit > 0 ? r.measured / limit : 0);
  }, 0);
  const sofC_t1 = wcRows.filter(r => !r.isTRU && r.nuclide?.table === 1).reduce((s, r) => s + r.fracC, 0);
  const hasGTCC = wcRows.some(r => r.isGTCC);
  const wcClass = (() => {
    if (hasGTCC) return "GTCC";
    if (sofA <= 1.0 && sofC_t2 <= 1.0) return "A";
    if (sofB <= 1.0 && sofC_t2 <= 1.0) return "B";
    if (sofC_t1 <= 1.0 && sofC_t2 <= 1.0) return "C";
    return "GTCC";
  })();

  // ── DAC / Airborne calculations ───────────────────────────────────────────
  const dacRows = rows.map(r => {
    const nuclide = DAC_NUCLIDES.find(n => n.id === r.nuclideId);
    const limit   = r.useCustom ? parseFloat(r.customLimit) : nuclide?.dac ?? 0;
    const measured = parseFloat(r.measured) || 0;
    const fraction = limit > 0 && measured > 0 ? measured / limit : 0;
    return { ...r, nuclide, limit, measured, fraction };
  });
  const sofDac = dacRows.reduce((s, r) => s + r.fraction, 0);
  const dacPass = sofDac <= 1.0;

  const currentSOF  = mode === "volumetric" ? sofVol : mode === "marssim" ? sofMars : mode === "dac" ? sofDac : sofC_t1 + sofC_t2;
  const currentPass = mode === "volumetric" ? volPass : mode === "marssim" ? marsPass : mode === "dac" ? dacPass : wcClass !== "GTCC";

  const MODES: { key: Mode; label: string; short: string }[] = [
    { key: "volumetric", label: "① Volumetric Release (pCi/g)", short: "Volumetric Release" },
    { key: "marssim",    label: "② MARSSIM Survey Unit",         short: "MARSSIM FSS" },
    { key: "waste",      label: "③ Waste Classification",         short: "Waste Class (10 CFR 61.55)" },
    { key: "dac",        label: "④ Mixed Airborne (DAC)",          short: "Mixed Airborne DAC" },
  ];

  const handlePrint = async (action: "print" | "email" = "print") => {
    if (currentSOF === 0) { toast.error("Add at least one nuclide measurement before printing."); return; }
    const cfg: NuclearReportConfig = {
    title:    "Sum-of-Fractions Radiological Survey Unit Assessment",
    subtitle: `MARSSIM ${MODES.find(m2 => m2.key === mode)?.label ?? mode} Mode`,
    standard: "NUREG-1575 Rev.1 (MARSSIM) · 10 CFR 20.1402 · 10 CFR 61.55 · NRC RG 1.86",
    surveyId:   sampleId,
    date:       surveyDate || new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    facility:   facility,
    location:   location,
    preparedBy: surveyor,
    purpose:    surveyUnit,
    inputs: [
      { label: "Facility",        value: facility    || "—" },
      { label: "Location",        value: location    || "—" },
      { label: "Survey Unit",     value: surveyUnit  || "—" },
      { label: "Sample ID",       value: sampleId    || "—" },
      { label: "Survey Date",     value: surveyDate  || "—" },
      { label: "Prepared By",     value: surveyor    || "—" },
      { label: "Analysis Mode",   value: MODES.find(m2 => m2.key === mode)?.label ?? mode },
      { label: "Nuclide Rows",    value: marsRows.length.toString() },
    ],
    calcChain: [
      ...(marsRows.length > 0 ? [{ step: "MARSSIM DCGL Surface — Sum of Fractions", formula: "SOF = Σ(C_i / DCGL_W_i)", result: `SOF = ${sofMars.toFixed(4)} — ${marsPass ? "PASS ≤ 1.0" : "FAIL > 1.0"}` }] : []),
      ...(wcRows.length > 0 ? [{ step: "10 CFR 61.55 Waste Classification", formula: "SOF_Class = Σ(C_i / Limit_Class_i)", result: `SOF_A = ${sofA.toFixed(4)} · SOF_C = ${sofC_t1.toFixed(4)} → ${wcClass}` }] : []),
      ...(dacRows.length > 0 ? [{ step: "10 CFR 835 DAC-Based Surface DCGL", formula: "SOF_DAC = Σ(C_i / DAC_Limit_i)", result: `SOF = ${sofDac.toFixed(4)} — ${dacPass ? "PASS ≤ 1.0" : "FAIL > 1.0"}` }] : []),
      { step: "Overall Determination", formula: "All SOF ≤ 1.0 for PASS", result: currentPass ? "PASS — all modes ≤ 1.0" : "FAIL — one or more modes > 1.0" },
    ],
    results: [
      ...(marsRows.length > 0 ? [{ label: "MARSSIM SOF", value: sofMars.toFixed(4), status: (marsPass ? "PASS" : "FAIL") as "PASS" | "FAIL", note: "NUREG-1575 §8.3 / §9.3" }] : []),
      ...(wcRows.length > 0 ? [
        { label: "10 CFR 61.55 Classification", value: `Class ${wcClass}`, status: (wcClass === "GTCC" ? "FAIL" : wcClass === "C" ? "WARN" : "INFO") as "FAIL" | "WARN" | "INFO" },
        { label: "SOF Class A",   value: sofA.toFixed(4),    status: (sofA <= 1   ? "PASS" : "WARN") as "PASS" | "WARN" },
        { label: "SOF Class C",   value: sofC_t1.toFixed(4), status: (sofC_t1 <= 1 ? "PASS" : "FAIL") as "PASS" | "FAIL" },
        { label: "GTCC Present",  value: hasGTCC ? "YES" : "NO", status: (hasGTCC ? "FAIL" : "PASS") as "FAIL" | "PASS" },
      ] : []),
      ...(dacRows.length > 0 ? [{ label: "DAC SOF", value: sofDac.toFixed(4), status: (dacPass ? "PASS" : "FAIL") as "PASS" | "FAIL" }] : []),
      { label: "Overall Result", value: currentPass ? "PASS — all SOF ≤ 1.0" : "FAIL — one or more SOF > 1.0", status: (currentPass ? "PASS" : "FAIL") as "PASS" | "FAIL" },
    ],
    pointTable: marsRows.length > 0 ? {
      headers: ["Nuclide", "Measured (Ci/m²)", "DCGL_W (Ci/m²)", "C/DCGL Fraction", "Result"],
      rows: marsRows.map(r => ({
        cells: [r.nuclide?.label ?? r.nuclide?.id ?? "—", r.measured.toExponential(4), r.limit > 0 ? r.limit.toExponential(4) : "—", r.fraction.toFixed(4), r.fraction > 1 ? "FAIL" : "PASS"],
        status: (r.fraction > 1 ? "FAIL" : r.fraction > 0.5 ? "WARN" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS",
      })),
    } : undefined,
    findings: [
      currentPass ? "All sum-of-fractions ≤ 1.0. Survey unit meets applicable DCGL thresholds per NUREG-1575." : "FAIL: One or more SOF > 1.0. Remediate and resurvey, or obtain NRC-approved site-specific release criteria.",
      ...(hasGTCC ? ["GTCC NUCLIDES PRESENT: No licensed commercial near-surface disposal available. DOE management required. Contact NRC immediately per 10 CFR 61.55(a)(2)(iv)."] : []),
      ...(wcClass === "C" ? ["CLASS C waste — near-surface disposal at a specifically licensed facility only. 500-year intruder protection period required per 10 CFR 61.56."] : []),
    ],
    references: [
      "NUREG-1575 Rev.1 (MARSSIM) — Survey Design and Implementation for Final Status Surveys",
      "NUREG-1757 Vol.2 — Consolidated NMSS Decommissioning Guidance",
      "10 CFR 20.1402 — Radiological criteria for unrestricted use",
      "10 CFR 61.55 — Waste classification: Table 1 (long-lived), Table 2 (short-lived nuclides)",
      "NRC RG 1.86 — Termination of Operating Licenses; surface contamination limits",
      "ANSI N13.12 — Control of Radioactive Surface Contamination on Materials and Facilities",
    ],
  };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  };

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Sum of Fractions Calculator — Volumetric Release · MARSSIM · DAC | Kojie"
        description="Multi-nuclide Sum of Fractions (SOF) for volumetric release (pCi/g), MARSSIM FSS, 10 CFR 61.55 waste classification, and mixed airborne DAC per 10 CFR 835.209."
        keywords="sum of fractions nuclear, SOF calculator volumetric release, MARSSIM SOF, nuclear clearance pCi/g, 10 CFR 61 sum of fractions"
        canonical={`${PLATFORM_URL}/sum-of-fractions`}
        jsonLd={[{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Kojie Sum of Fractions Calculator", "applicationCategory": "BusinessApplication",
          "applicationSubCategory": "Nuclear Engineering", "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "Multi-nuclide SOF calculator — volumetric release (pCi/g), MARSSIM FSS, waste classification (10 CFR 61.55), and airborne DAC (10 CFR 835.209).",
          "url": "https://kojie.works/kojie-tools/sum-of-fractions",
          "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
        }]}
      />

      <div className="max-w-5xl mx-auto space-y-8">

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Sigma className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Sum of Fractions
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Multi-nuclide <strong className="text-foreground">SOF = Σ(C<sub>i</sub> / L<sub>i</sub>)</strong> calculator.
            SOF ≤ 1.0 passes the regulatory criterion across all four modes.
          </p>
          <button
            onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary"
          >
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} regulatory background
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-2 max-w-3xl">
              <p><strong className="text-foreground">Volumetric Release (pCi/g)</strong> — When soil, concrete, or bulk material is assessed for unrestricted release, each radionuclide's concentration (pCi/g) is divided by its site-specific or DOE-STD-5400.5 screening level. SOF ≤ 1.0 → volumetric release is allowed. Alpha emitters (Pu, Am, Th) typically have 3 pCi/g screening levels; beta/gamma (Tc-99, U isotopes, Np-237) typically 30 pCi/g.</p>
              <p><strong className="text-foreground">MARSSIM SOF</strong> — When a survey unit contains more than one COPC, each nuclide's measured surface activity is divided by its DCGL_W and the fractions are summed. SOF ≤ 1.0 → combined dose within 25 mrem/yr. Reference: NUREG-1575 Rev.1 §4.4.2; NUREG-1757 Vol.2 §5.3.</p>
              <p><strong className="text-foreground">Waste Classification SOF</strong> — 10 CFR 61.55(a)(3): evaluate Table 2 (short-lived, A/B/C limits) and Table 1 (long-lived, Class C only) separately. TRU nuclides at &gt;100 nCi/g = GTCC regardless of other SOF values.</p>
              <p><strong className="text-foreground">Mixed Airborne (DAC) SOF</strong> — 10 CFR 835.209(c): SOF_DAC ≥ 1.0 → combined exposure equals 1 ALI/year. SOF_DAC ≥ 0.1 → Airborne Radioactivity Area posting required.</p>
            </div>
          )}
        </div>

        {/* ── Mode Tabs ──────────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-2">
          {MODES.map(m => (
            <button
              key={m.key}
              onClick={() => { setMode(m.key); if (m.key !== "volumetric") setRows([newRow(), newRow()]); }}
              className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                mode === m.key
                  ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20"
                  : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid lg:grid-cols-5 gap-6">

          {/* ── LEFT: Inputs ────────────────────────────────────────────── */}
          <div className="lg:col-span-3 space-y-5">

            {/* Sample / Survey Identification */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-foreground">
                {mode === "volumetric" ? "Sample Identification" : "Survey / Waste Stream Identification"}
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {mode === "volumetric" && (
                  <div className="space-y-1">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Sample ID / Logbook #</label>
                    <input value={sampleId} onChange={e => setSampleId(e.target.value)} placeholder="e.g. SMP-2024-0047"
                      className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                  </div>
                )}
                <div className={`space-y-1 ${mode !== "volumetric" ? "sm:col-span-2" : ""}`}>
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Facility / Project</label>
                  <input value={facility} onChange={e => setFacility(e.target.value)}
                    placeholder={mode === "volumetric" ? "e.g. Portsmouth GDP X-326 Building" : "e.g. KUMC Smith-East Lab"}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">
                    {mode === "marssim" ? "Survey Unit ID" : mode === "waste" ? "Waste Stream / Container" : mode === "volumetric" ? "Survey Unit / Location Code" : "Area / Room"}
                  </label>
                  <input value={surveyUnit} onChange={e => setSurveyUnit(e.target.value)}
                    placeholder={mode === "marssim" ? "SU-01" : mode === "waste" ? "Container 4A" : mode === "volumetric" ? "SU-B-07" : "Room 3017"}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Location / Description</label>
                  <input value={location} onChange={e => setLocation(e.target.value)}
                    placeholder={mode === "volumetric" ? "Cell 3-A, 0–6 inch depth" : "Level 3, Rm 317"}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Date</label>
                  <input type="date" value={surveyDate} onChange={e => setSurveyDate(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">
                    {mode === "volumetric" ? "Radiological Control Technician / HP" : "Radiological Engineer / HP"}
                  </label>
                  <input value={surveyor} onChange={e => setSurveyor(e.target.value)} placeholder="Name"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
              </div>
            </div>

            {/* ── VOLUMETRIC: Fixed 11-nuclide table with measured input ─ */}
            {mode === "volumetric" && (
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Sample Concentrations</h2>
                    <p className="text-[13px] text-muted-foreground mt-0.5">Enter analytical results in pCi/g. Leave blank if not detected / not applicable.</p>
                  </div>
                  <span className="text-[13px] font-mono bg-primary/10 text-primary px-2.5 py-1 rounded-lg border border-primary/20">pCi/g</span>
                </div>

                {/* Column headers */}
                <div className="grid grid-cols-12 gap-1 text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border pb-1.5">
                  <span className="col-span-4">Radionuclide</span>
                  <span className="col-span-3 text-right">Conc. (pCi/g)</span>
                  <span className="col-span-1 text-center">/</span>
                  <span className="col-span-3 text-right">Screening Level</span>
                  <span className="col-span-1" />
                </div>

                <div className="space-y-1.5">
                  {volCalc.map(r => (
                    <div key={r.id} className="grid grid-cols-12 gap-1 items-center">
                      <div className="col-span-4">
                        <span className="text-sm font-mono font-medium text-foreground">{r.nuclide.label}</span>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number" step="any" min="0"
                          value={r.measured}
                          onChange={e => updateVolRow(r.id, { measured: e.target.value })}
                          placeholder="—"
                          className="w-full bg-background/60 border border-border rounded px-2 py-1.5 text-sm text-right font-mono text-foreground placeholder:text-muted-foreground/30"
                        />
                      </div>
                      <div className="col-span-1 text-center text-muted-foreground text-sm">/</div>
                      <div className="col-span-3">
                        {r.useCustom ? (
                          <input
                            type="number" step="any" min="0"
                            value={r.customLimit}
                            onChange={e => updateVolRow(r.id, { customLimit: e.target.value })}
                            placeholder="SL"
                            className="w-full bg-background/60 border border-primary/40 rounded px-2 py-1.5 text-sm text-right font-mono text-foreground"
                          />
                        ) : (
                          <div className="w-full px-2 py-1.5 text-sm text-right font-mono text-muted-foreground">
                            {r.nuclide.screeningLevel}
                          </div>
                        )}
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          onClick={() => updateVolRow(r.id, { useCustom: !r.useCustom, customLimit: r.nuclide.screeningLevel.toString() })}
                          className="text-[13px] text-primary/50 hover:text-primary transition-colors"
                          title={r.useCustom ? "Restore default screening level" : "Override screening level"}
                        >
                          {r.useCustom ? "↩" : "✎"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-[13px] text-muted-foreground/70 pt-1 border-t border-border">
                  Default screening levels: 3 pCi/g for alpha-emitting nuclides (Pu, Am, Th); 30 pCi/g for beta/gamma (Tc-99, U, Np-237). Use ✎ to override with site-specific RCA-approved values.
                </p>
              </div>
            )}

            {/* ── MARSSIM / WASTE / DAC: Dynamic rows ─────────────────── */}
            {mode !== "volumetric" && (
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-foreground">
                    Nuclide Concentrations
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {mode === "marssim" && "dpm/100cm²"}
                      {mode === "waste"   && "Ci/m³ (or nCi/g for TRU)"}
                      {mode === "dac"     && "μCi/mL"}
                    </span>
                  </h2>
                  <button onClick={addRow}
                    className="flex items-center gap-1 text-xs text-primary border border-primary/30 px-2.5 py-1.5 rounded-lg hover:bg-primary/10 transition-colors">
                    + Add nuclide
                  </button>
                </div>

                <div className="space-y-2">
                  {rows.map((row, idx) => {
                    const mNuclide   = mode === "marssim" ? MARSSIM_NUCLIDES.find(n => n.id === row.nuclideId) : null;
                    const dNuclide   = mode === "dac"     ? DAC_NUCLIDES.find(n => n.id === row.nuclideId)     : null;
                    const wNuclide   = mode === "waste"   ? WC_NUCLIDES.find(n => n.id === row.nuclideId)      : null;
                    const autoLimit  = mode === "marssim" ? mNuclide?.dcglW : mode === "dac" ? dNuclide?.dac : null;
                    const isTRU      = wNuclide?.isTRU ?? false;

                    return (
                      <div key={row.id} className="space-y-2 pb-3 border-b border-border/40 last:border-0 last:pb-0">
                        <div className="flex gap-2 items-center">
                          <span className="text-[13px] font-mono text-muted-foreground w-5 text-right shrink-0">{idx + 1}</span>
                          <div className="relative flex-1 min-w-0">
                            <select
                              value={row.nuclideId}
                              onChange={e => updateRow(row.id, { nuclideId: e.target.value, useCustom: false })}
                              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground appearance-none pr-7"
                            >
                              <option value="">— Select nuclide —</option>
                              {mode === "marssim" && MARSSIM_NUCLIDES.map(n => (
                                <option key={n.id} value={n.id}>{n.label} (DCGL_W: {n.dcglW.toLocaleString()} dpm/100cm²)</option>
                              ))}
                              {mode === "waste" && (
                                <>
                                  <optgroup label="── Table 2: Short-Lived (A/B/C limits)">
                                    {WC_NUCLIDES.filter(n => n.table === 2).map(n => (
                                      <option key={n.id} value={n.id}>{n.label}</option>
                                    ))}
                                  </optgroup>
                                  <optgroup label="── Table 1: Long-Lived / TRU (Class C only)">
                                    {WC_NUCLIDES.filter(n => n.table === 1).map(n => (
                                      <option key={n.id} value={n.id}>{n.label}{n.isTRU ? " [TRU]" : ""}</option>
                                    ))}
                                  </optgroup>
                                </>
                              )}
                              {mode === "dac" && DAC_NUCLIDES.map(n => (
                                <option key={n.id} value={n.id}>{n.label} (DAC: {fmtSci(n.dac)} μCi/mL)</option>
                              ))}
                            </select>
                            <ChevronDown className="absolute right-2 top-2.5 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                          </div>
                          <input
                            type="number" step="any" min="0"
                            value={row.measured}
                            onChange={e => updateRow(row.id, { measured: e.target.value })}
                            placeholder="Measured"
                            className="w-28 shrink-0 bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                          />
                          {rows.length > 1 && (
                            <button onClick={() => removeRow(row.id)} className="text-muted-foreground hover:text-destructive transition-colors shrink-0 text-xs">✕</button>
                          )}
                        </div>

                        {row.nuclideId && (mode === "marssim" || mode === "dac") && (
                          <div className="flex items-center gap-3 ml-7 text-[13px]">
                            {!row.useCustom && autoLimit != null && (
                              <span className="text-muted-foreground">
                                {mode === "marssim" ? `DCGL_W = ${autoLimit.toLocaleString()} dpm/100cm²` : `DAC = ${fmtSci(autoLimit)} μCi/mL`}
                              </span>
                            )}
                            <button onClick={() => updateRow(row.id, { useCustom: !row.useCustom })}
                              className="text-primary/60 hover:text-primary underline underline-offset-2">
                              {row.useCustom ? "← use reference" : "override limit"}
                            </button>
                            {row.useCustom && (
                              <input type="number" step="any" min="0" value={row.customLimit}
                                onChange={e => updateRow(row.id, { customLimit: e.target.value })}
                                placeholder={`Site-specific ${mode === "marssim" ? "DCGL_W" : "DAC"}`}
                                className="w-40 bg-background/60 border border-primary/40 rounded px-2 py-1 text-xs text-foreground"
                              />
                            )}
                          </div>
                        )}

                        {mode === "waste" && row.nuclideId && (
                          <div className="ml-7 space-y-1">
                            {isTRU ? (
                              <div className="flex items-center gap-3 text-[13px]">
                                <span className="text-red-400 font-bold">TRU — assess nCi/g:</span>
                                <input type="number" step="any" min="0" value={row.truNciG ?? ""}
                                  onChange={e => updateRow(row.id, { truNciG: e.target.value })}
                                  placeholder="nCi/g"
                                  className="w-24 bg-background/60 border border-red-500/30 rounded px-2 py-1 text-xs text-foreground"
                                />
                                <span className="text-muted-foreground">&gt;100 nCi/g → GTCC</span>
                              </div>
                            ) : wNuclide && (
                              <div className="flex flex-wrap gap-4 text-[13px] text-muted-foreground">
                                {wNuclide.classA != null && <span>Class A: {wNuclide.classA} Ci/m³</span>}
                                {wNuclide.classB != null && <span>Class B: {wNuclide.classB} Ci/m³</span>}
                                {wNuclide.classC != null && <span>Class C: {wNuclide.classC} Ci/m³</span>}
                                {wNuclide.table === 1 && <span className="text-yellow-400/80">Table 1 (long-lived)</span>}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <p className="text-[13px] text-muted-foreground">
                  {mode === "marssim" && "Enter measured surface activities in dpm/100cm². DCGL_W values are generic NUREG-1757 — use site-specific approved values when available."}
                  {mode === "waste"   && "Enter concentrations in Ci/m³. For TRU nuclides, enter nCi/g. SOF is computed for Table 1 and Table 2 separately."}
                  {mode === "dac"     && "Enter measured air concentrations in μCi/mL. DAC values from 10 CFR 835 Appendix A (most restrictive form)."}
                </p>
              </div>
            )}
          </div>

          {/* ── RIGHT: Results ──────────────────────────────────────────── */}
          <div className="lg:col-span-2 space-y-4">

            {/* Primary SOF result */}
            <div className={`rounded-2xl border p-5 space-y-4 ${
              !currentPass ? "bg-red-500/10 border-red-500/30" : "bg-primary/10 border-primary/30"
            }`}>
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">
                {mode === "volumetric" ? "SOF = Σ(Conc / Screening Level)"
                  : mode === "marssim" ? "MARSSIM SOF = Σ(C / DCGL_W)"
                  : mode === "dac" ? "DAC SOF = Σ(C / DAC)"
                  : "Waste Classification"}
              </p>

              {mode !== "waste" && (
                <>
                  <p className="text-5xl font-display font-bold text-foreground">{fmtSOF(currentSOF)}</p>
                  <div className="h-3 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${currentSOF > 1 ? "bg-red-500" : currentSOF > 0.75 ? "bg-yellow-500" : "bg-primary"}`}
                      style={{ width: `${Math.min(currentSOF * 100, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[13px] font-mono text-muted-foreground">
                    <span>0</span><span>0.5</span><span>1.0 LIMIT</span>
                  </div>
                  <div className={`flex items-center gap-2 text-sm font-bold ${currentPass ? "text-primary" : "text-red-400"}`}>
                    {currentPass
                      ? <><CheckCircle2 className="w-4 h-4" />
                          {mode === "volumetric" ? "PASS — Volumetric Release Allowed" : "PASS — SOF ≤ 1.0"}
                        </>
                      : <><AlertTriangle className="w-4 h-4" />
                          {mode === "volumetric" ? "FAIL — Release Not Allowed" : "FAIL — SOF > 1.0"}
                        </>
                    }
                  </div>
                </>
              )}

              {mode === "waste" && (
                <div className="space-y-3">
                  <div className={`text-3xl font-display font-bold ${
                    wcClass === "A" ? "text-primary" : wcClass === "B" ? "text-yellow-400"
                    : wcClass === "C" ? "text-orange-400" : "text-red-400"
                  }`}>Class {wcClass}</div>
                  {hasGTCC && (
                    <div className="flex items-center gap-2 text-xs text-red-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      TRU nuclide(s) exceed 100 nCi/g → GTCC.
                    </div>
                  )}
                  <div className="space-y-1.5 text-xs">
                    {[
                      { label: "Table 2 SOF (Class A)", val: sofA,    pass: sofA <= 1.0 },
                      { label: "Table 2 SOF (Class B)", val: sofB,    pass: sofB <= 1.0 },
                      { label: "Table 2 SOF (Class C)", val: sofC_t2, pass: sofC_t2 <= 1.0 },
                      { label: "Table 1 SOF (Class C)", val: sofC_t1, pass: sofC_t1 <= 1.0 },
                    ].map(s => (
                      <div key={s.label} className="flex items-center justify-between gap-2 bg-background/30 rounded-lg px-3 py-2">
                        <p className="font-mono text-foreground">{s.label}</p>
                        <div className="text-right shrink-0">
                          <p className={`font-mono font-bold ${s.val > 0 ? (s.pass ? "text-primary" : "text-red-400") : "text-muted-foreground"}`}>
                            {fmtSOF(s.val)}
                          </p>
                          <p className={`text-[13px] font-bold ${s.pass ? "text-primary" : "text-red-400"}`}>
                            {s.val > 0 ? (s.pass ? "PASS" : "FAIL") : "—"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Per-nuclide fractions */}
            <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-foreground">Individual Fractions</h3>
              <div className="space-y-1.5">
                {mode === "volumetric" ? volCalc.map(r => (
                  <div key={r.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono text-foreground">{r.nuclide.label}</span>
                      <span className={`font-mono font-bold ${r.fraction > 1 ? "text-red-400" : r.fraction > 0.5 ? "text-yellow-400" : r.fraction > 0 ? "text-foreground" : "text-muted-foreground"}`}>
                        {r.c > 0 ? fmtVolFrac(r.fraction) : "—"}
                      </span>
                    </div>
                    {r.c > 0 && r.fraction > 0 && (
                      <div className="h-1 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${r.fraction > 1 ? "bg-red-500" : r.fraction > 0.5 ? "bg-yellow-500" : "bg-primary"}`}
                          style={{ width: `${Math.min(r.fraction * 100, 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                )) : (mode === "marssim" ? marsRows : mode === "dac" ? dacRows : wcRows).map((r: any, idx: number) => {
                  const frac = mode === "marssim" ? r.fraction : mode === "dac" ? r.fraction : Math.max(r.fracA, r.fracB, r.fracC);
                  const hasValue = r.measured > 0 && (r.nuclideId || r.useCustom);
                  return (
                    <div key={r.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className={`font-mono ${r.nuclideId ? "text-foreground" : "text-muted-foreground"}`}>
                          {r.nuclideId || `Row ${idx + 1}`}
                        </span>
                        <span className={`font-mono font-bold ${frac > 1 ? "text-red-400" : frac > 0.5 ? "text-yellow-400" : frac > 0 ? "text-foreground" : "text-muted-foreground"}`}>
                          {hasValue ? fmtSOF(frac) : "—"}
                        </span>
                      </div>
                      {hasValue && frac > 0 && (
                        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${frac > 1 ? "bg-red-500" : frac > 0.5 ? "bg-yellow-500" : "bg-primary"}`}
                            style={{ width: `${Math.min(frac * 100, 100)}%` }} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {mode !== "waste" && (
                <div className="border-t border-border pt-3 flex justify-between items-center text-sm">
                  <span className="font-bold text-foreground">TOTAL SOF</span>
                  <span className={`font-display font-bold text-lg ${!currentPass ? "text-red-400" : currentSOF > 0.75 ? "text-yellow-400" : "text-primary"}`}>
                    {mode === "volumetric" ? fmtVolFrac(sofVol) : fmtSOF(currentSOF)}
                  </span>
                </div>
              )}
            </div>

            {/* Regulatory note */}
            {mode === "marssim" && (
              <MultiNuclideEvidencePanel
                rows={marsRows.map((row, index) => {
                  const raw = rows[index]?.measured ?? "";
                  const parsed = raw.trim() === "" ? null : Number(raw);
                  const state = raw.trim() === "" ? "missing" : Number.isFinite(parsed) ? "measured" : "invalid";
                  return {
                    id: `${row.nuclideId || "row"}-${index}`,
                    nuclide: row.nuclide?.label ?? row.nuclideId,
                    raw,
                    measured: state === "measured" ? parsed : null,
                    limit: row.limit,
                    fraction: state === "measured" && row.limit > 0 ? (parsed as number) / row.limit : 0,
                    state,
                  };
                })}
              />
            )}

            {/* Regulatory note */}
            <div className="bg-card border border-border rounded-xl p-3 text-[13px] text-muted-foreground space-y-1">
              {mode === "volumetric" && <>
                <p className="font-bold text-foreground text-xs">DOE-STD-5400.5 / NUREG-1575 / Facility RCA</p>
                <p>SOF = Σ(C<sub>i</sub>/SL<sub>i</sub>) ≤ 1.0 → Volumetric Release is Allowed. Alpha-emitting nuclides (Pu, Am, Th) use 3 pCi/g; beta/gamma nuclides (Tc-99, U, Np-237) use 30 pCi/g unless site-specific criteria are more restrictive.</p>
                <p className="mt-1">Enter ND (non-detected) results as the detection limit or MDA for a conservative evaluation. Override individual screening levels with the ✎ button.</p>
              </>}
              {mode === "marssim" && <>
                <p className="font-bold text-foreground text-xs">NUREG-1575 Rev.1 §4.4.2</p>
                <p>SOF = Σ(C<sub>i</sub>/DCGL_W<sub>i</sub>) ≤ 1.0 required for survey unit to satisfy the 25 mrem/yr criterion when multiple COPCs are present.</p>
              </>}
              {mode === "waste" && <>
                <p className="font-bold text-foreground text-xs">10 CFR 61.55(a)(2)(iii) and (a)(3)</p>
                <p>Evaluate Table 2 (short-lived) and Table 1 (long-lived) nuclides separately per 10 CFR 61.55. GTCC must go to a deep geologic repository.</p>
              </>}
              {mode === "dac" && <>
                <p className="font-bold text-foreground text-xs">10 CFR 835.209(c)</p>
                <p>SOF_DAC ≥ 1.0 → combined exposure equals 1 ALI for a full working year. SOF_DAC ≥ 0.1 → Airborne Radioactivity Area posting.</p>
              </>}
            </div>
          </div>
        </div>

        {/* ── Formal Report Block ─────────────────────────────────────────── */}
        <div ref={printRef} className="bg-card border border-border rounded-2xl overflow-hidden">
          {/* Report header bar */}
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">
                {mode === "volumetric" ? "Sum of Fractions — Volumetric Release Report"
                  : mode === "marssim" ? "Sum of Fractions — MARSSIM FSS Report"
                  : mode === "waste"   ? "Sum of Fractions — Waste Classification Report"
                  : "Sum of Fractions — Mixed Airborne DAC Report"}
              </h2>
            </div>
            <button
              onClick={() => handlePrint()}
              className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-4 py-2 rounded-lg font-bold hover:bg-primary/90 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
          </div>

          <div className="p-6 space-y-0">
            {/* Identification header */}
            <div className="border border-border rounded-lg overflow-hidden mb-0">
              <div className="bg-muted/20 px-4 py-2 border-b border-border">
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest">Sample / Survey Identification</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-0 text-xs divide-x divide-border">
                {[
                  ...(mode === "volumetric" ? [["Sample ID", sampleId || "—"]] : []),
                  ["Facility / Project", facility || "—"],
                  [mode === "marssim" ? "Survey Unit" : mode === "waste" ? "Waste Stream" : mode === "volumetric" ? "Survey Unit" : "Area", surveyUnit || "—"],
                  ["Location", location || "—"],
                  ["Date", surveyDate],
                  ["Performed by", surveyor || "—"],
                  ["Regulatory Basis",
                    mode === "volumetric" ? "DOE-STD-5400.5 / Facility RCA"
                    : mode === "marssim"  ? "NUREG-1575 Rev.1 §4.4.2"
                    : mode === "waste"    ? "10 CFR 61.55(a)(2)(iii)"
                    : "10 CFR 835.209(c)"],
                ].map(([k, v]) => (
                  <div key={k} className="px-3 py-2">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                    <p className="text-foreground font-medium truncate">{v}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* ── VOLUMETRIC: Formal table matching real-world report ── */}
            {mode === "volumetric" && (
              <div className="border border-border border-t-0 rounded-b-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="text-left px-4 py-2.5 text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wide">Radionuclide</th>
                      <th className="text-right px-4 py-2.5 text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wide">
                        Sample Concentration<br /><span className="font-normal normal-case">(pCi/g)</span>
                      </th>
                      <th className="text-center px-2 py-2.5 text-xs font-mono font-semibold text-muted-foreground">/</th>
                      <th className="text-right px-4 py-2.5 text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wide">
                        Screening Level<br /><span className="font-normal normal-case">(pCi/g)</span>
                      </th>
                      <th className="text-center px-2 py-2.5 text-xs font-mono font-semibold text-muted-foreground">=</th>
                      <th className="text-right px-4 py-2.5 text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wide">
                        Sample/Screening<br /><span className="font-normal normal-case">Level Fraction</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {volCalc.map((r, i) => (
                      <tr key={r.id} className={`border-b border-border/50 ${i % 2 === 0 ? "bg-background/30" : ""}`}>
                        <td className="px-4 py-2 font-mono font-semibold text-foreground">{r.nuclide.label}</td>
                        <td className="px-4 py-2 text-right font-mono text-foreground">
                          {r.c > 0 ? fmtPCi(r.c) : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-2 py-2 text-center text-muted-foreground font-mono">/</td>
                        <td className="px-4 py-2 text-right font-mono text-muted-foreground">{r.sl}</td>
                        <td className="px-2 py-2 text-center text-muted-foreground font-mono">=</td>
                        <td className={`px-4 py-2 text-right font-mono font-semibold ${r.fraction > 1 ? "text-red-400" : r.fraction > 0 ? "text-foreground" : "text-muted-foreground"}`}>
                          {r.c > 0 ? fmtVolFrac(r.fraction) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/40 border-t-2 border-border font-bold">
                      <td colSpan={5} className="px-4 py-3 text-sm font-mono text-foreground">Sum of Fractions</td>
                      <td className={`px-4 py-3 text-right font-mono text-lg ${volPass ? "text-primary" : "text-red-400"}`}>
                        {fmtVolFrac(sofVol)}
                      </td>
                    </tr>
                    <tr className={volPass ? "bg-primary/10" : "bg-red-500/10"}>
                      <td colSpan={6} className="px-4 py-3">
                        <div className={`flex items-center gap-2 text-sm font-bold ${volPass ? "text-primary" : "text-red-400"}`}>
                          {volPass
                            ? <><CheckCircle2 className="w-4 h-4 shrink-0" /> If Sum of Fractions ≤ 1.0, Then Volumetric Release is Allowed</>
                            : <><AlertTriangle className="w-4 h-4 shrink-0" /> Sum of Fractions &gt; 1.0 — Volumetric Release is NOT Allowed</>
                          }
                        </div>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* ── OTHER MODES: Standard report table ────────────────────── */}
            {mode !== "volumetric" && (
              <div className="border border-border border-t-0 rounded-b-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="text-left px-4 py-2.5 text-[13px] font-mono font-semibold text-muted-foreground uppercase tracking-wide">Nuclide</th>
                      <th className="text-right px-4 py-2.5 text-[13px] font-mono font-semibold text-muted-foreground uppercase tracking-wide">Measured</th>
                      <th className="text-right px-4 py-2.5 text-[13px] font-mono font-semibold text-muted-foreground uppercase tracking-wide">
                        {mode === "marssim" ? "DCGL_W" : mode === "dac" ? "DAC" : "Limit"}
                      </th>
                      <th className="text-right px-4 py-2.5 text-[13px] font-mono font-semibold text-muted-foreground uppercase tracking-wide">Fraction (C/L)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(mode === "marssim" ? marsRows : mode === "dac" ? dacRows : wcRows).map((r: any, i: number) => {
                      const frac = mode === "marssim" ? r.fraction : mode === "dac" ? r.fraction : r.fracC;
                      const limitStr = mode === "marssim" ? (r.limit > 0 ? `${r.limit.toLocaleString()} dpm/100cm²` : "—")
                        : mode === "dac" ? (r.limit > 0 ? `${fmtSci(r.limit)} μCi/mL` : "—")
                        : r.isTRU ? `${r.truNciG || "—"} nCi/g (TRU)` : `${r.nuclide?.classC ?? "—"} Ci/m³`;
                      return (
                        <tr key={r.id} className={`border-b border-border/50 ${i % 2 === 0 ? "bg-background/30" : ""}`}>
                          <td className="px-4 py-2 font-mono font-semibold text-foreground">{r.nuclideId || "—"}</td>
                          <td className="px-4 py-2 text-right font-mono text-foreground">{r.measured > 0 ? r.measured : "—"}</td>
                          <td className="px-4 py-2 text-right font-mono text-muted-foreground">{limitStr}</td>
                          <td className={`px-4 py-2 text-right font-mono font-bold ${frac > 1 ? "text-red-400" : "text-foreground"}`}>
                            {r.measured > 0 && r.nuclideId ? fmtSOF(frac) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/40 border-t-2 border-border font-bold">
                      <td colSpan={3} className="px-4 py-3 text-sm font-mono text-foreground">
                        {mode === "waste" ? "Classification Result" : "TOTAL SOF = Σ(C/L)"}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono text-lg ${!currentPass ? "text-red-400" : "text-primary"}`}>
                        {mode === "waste" ? `Class ${wcClass}` : fmtSOF(currentSOF)}
                      </td>
                    </tr>
                    {mode !== "waste" && (
                      <tr className={currentPass ? "bg-primary/10" : "bg-red-500/10"}>
                        <td colSpan={4} className={`px-4 py-2.5 text-sm font-bold text-right ${currentPass ? "text-primary" : "text-red-400"}`}>
                          {currentPass ? "✓ PASS — SOF ≤ 1.0" : "✗ FAIL — SOF > 1.0"}
                        </td>
                      </tr>
                    )}
                  </tfoot>
                </table>
              </div>
            )}

            {/* Signature block */}
            <div className="border border-border border-t-0 grid grid-cols-3 divide-x divide-border text-xs">
              {[
                "Radiological Engineer / HP",
                "RP Supervisor Review",
                "RSO / Authorized Reviewer",
              ].map(label => (
                <div key={label} className="px-4 py-4 space-y-5">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide">{label}</p>
                  <div className="space-y-3">
                    <div>
                      <p className="text-[13px] text-muted-foreground mb-1">Signature / Badge #</p>
                      <div className="border-b border-border h-5" />
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground mb-1">Date</p>
                      <div className="border-b border-border h-5" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="px-6 pb-4 pt-2">
            <p className="text-[13px] text-muted-foreground">
              Generated by Kojie AI — Nuclear Decommissioning Tools · kojie.works · {new Date().toLocaleDateString()} ·
              Reference values are generic. Verify against site-specific approved screening criteria, RCA, and current regulatory guidance before use in official records.
            </p>
          </div>
        </div>

        <NuclearAIPanel
          calculator="sum-of-fractions"
          inputs={{ mode, nuclideCount: mode === "volumetric" ? volRows.length : rows.length }}
          outputs={mode === "volumetric"
            ? { sumOfFractions: sofVol, pass: volPass, mode: "Volumetric Release Screening" }
            : mode === "marssim"
            ? { sumOfFractions: sofMars, pass: marsPass, mode: "MARSSIM Survey Unit" }
            : { mode: "Waste Classification / DAC" }
          }
        />
        <FailCTA
          show={(mode === "marssim" && sofMars > 1.0) || (mode === "volumetric" && sofVol > 1.0)}
          context={
            mode === "volumetric"
              ? "The Sum of Fractions exceeds 1.0 — volumetric release is not allowed. Each contributing nuclide must be remediated until Σ(C_i/SL_i) ≤ 1.0."
              : "The Sum of Fractions exceeds 1.0 — this survey unit fails MARSSIM clearance. Remediate until Σ(C_i/DCGL_W_i) ≤ 1.0."
          }
        />
        <CalcLeadCapture
          hasResult={mode === "volumetric" ? volRows.some(r => r.measured !== "") : rows.some(r => r.measured !== "")}
          source="sum-of-fractions"
        />
      </div>
    </div>
  );
}
