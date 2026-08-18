/**
 * Point & Line Source Dose Rate Calculator
 *
 * Two fundamentally different source geometries with a single shared nuclide database:
 *
 * POINT SOURCE — Γ × A / r²
 *   The basis of all dose rate planning when the source dimension << distance.
 *   Medical: sealed sources, patients after radiopharmaceutical administration.
 *   Nuclear: sealed check sources, storage arrays, waste containers.
 *   D&D: individual contaminated components, small hot spots.
 *
 * LINE SOURCE — (Γ × λ_L / 2r) × [arctan(a/r) + arctan(b/r)]
 *   For when source length is comparable to or greater than the measurement distance.
 *   D&D: contaminated piping, process vessels, cable trays, exhaust ducting.
 *   Medical: linear accelerator heads (line source approximation in some shielding calcs).
 *   The geometry matters because ISL OVERESTIMATES the dose rate at midpoint
 *   and UNDERESTIMATES at the ends for a distributed source.
 *
 * Γ constants (R·m²)/(Ci·hr) from:
 *   Radiological Health Handbook (DHEW, 1970)
 *   Shultis & Faw, "Radiation Shielding" (2000)
 *   NCRP Report 124 (1996)
 *   Bushberg et al., "Essential Physics of Medical Imaging" (3rd Ed.)
 *
 * H (mrem/hr) = Γ × A (mCi) / r² (m)        [point source]
 * H (mrem/hr) = Γ × λ_L (mCi/m) / (2r (m)) × [arctan(a/m) + arctan(b/m)]  [line source]
 *
 * SPECIAL CASES:
 *   Beta-only emitters (H-3, Sr-90, C-14, Pu-239) have Γ ≈ 0 — external gamma dose
 *   is essentially zero but internal dose from intake can be very significant.
 *   The tool flags these explicitly.
 *
 *   I-125 and Tl-201 are low-energy photon emitters — their HVL in lead is < 1 mm;
 *   even a lead apron provides substantial attenuation.
 *
 * Refs: 10 CFR 20, 10 CFR 35.75 (patient release), 10 CFR 835.603 (area posting)
 * Medical: AAPM TG-43, AAPM TG-119, NRC Regulatory Guide 8.39
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import { AlertTriangle, CheckCircle2, Info, Radiation, Printer, Activity } from "lucide-react";
import { openNuclearReport } from "@/lib/openNuclearReport";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

// ── Nuclide database ──────────────────────────────────────────────────────────
// Γ in (R·m²)/(Ci·hr) ≡ mR·m²/(mCi·hr) ≡ mrem·m²/(mCi·hr) for photons
// betaOnly: true = essentially no external gamma dose (Γ ≈ 0)
// medGroup: which clinical/industrial category the isotope belongs to
interface Nuclide {
  symbol:    string;
  name:      string;
  halfLife:  string;
  primaryMeV: string;
  gamma:     number;    // Γ in (R·m²)/(Ci·hr)
  betaOnly?: boolean;
  lowEnergy?: boolean;  // HVL < 1 mm Pb — very penetrable, easy to shield
  group:     "medical-nuc-med" | "medical-therapy" | "industrial-dd" | "calibration" | "research";
  note?:     string;
}

const NUCLIDES: Nuclide[] = [
  // ── Nuclear Medicine — Diagnostic ──────────────────────────────────────────
  { symbol: "Tc-99m",  name: "Technetium-99m",   halfLife: "6.0 hr",   primaryMeV: "0.140",       gamma: 0.0786, group: "medical-nuc-med", note: "Most widely used diagnostic isotope. 140 keV — efficiently detected by gamma camera." },
  { symbol: "Tl-201",  name: "Thallium-201",      halfLife: "3.04 d",   primaryMeV: "0.068–0.080 X-ray, 0.135, 0.167", gamma: 0.048, lowEnergy: true, group: "medical-nuc-med", note: "Cardiac imaging. Low-energy X-rays dominate. Lead apron highly effective." },
  { symbol: "Ga-67",   name: "Gallium-67",         halfLife: "3.26 d",   primaryMeV: "0.093, 0.185, 0.300", gamma: 0.082, group: "medical-nuc-med", note: "Infection/tumor imaging. Multiple photon energies." },
  { symbol: "In-111",  name: "Indium-111",          halfLife: "2.80 d",   primaryMeV: "0.171, 0.245",  gamma: 0.321, group: "medical-nuc-med", note: "White cell and receptor studies." },
  { symbol: "I-123",   name: "Iodine-123",           halfLife: "13.2 hr",  primaryMeV: "0.159",        gamma: 0.146, group: "medical-nuc-med", note: "Thyroid imaging (preferred over I-131 for diagnostic). 159 keV." },
  { symbol: "F-18",    name: "Fluorine-18 (PET)",    halfLife: "1.83 hr",  primaryMeV: "0.511×2 annihilation", gamma: 0.568, group: "medical-nuc-med", note: "PET imaging. Two 511 keV annihilation photons → high dose rate. Need thick concrete/lead for PET suite." },
  { symbol: "Lu-177",  name: "Lutetium-177",         halfLife: "6.65 d",   primaryMeV: "0.208, 0.113",  gamma: 0.022, group: "medical-nuc-med", note: "Targeted radionuclide therapy (PSMA, DOTATATE). Low gamma; primary concern is beta dose to patient." },
  // ── Nuclear Medicine — Therapy ─────────────────────────────────────────────
  { symbol: "I-131",   name: "Iodine-131",           halfLife: "8.02 d",   primaryMeV: "0.364 (primary), 0.637, 0.723", gamma: 0.217, group: "medical-therapy", note: "Thyroid cancer therapy, hyperthyroidism. Patient release under 10 CFR 35.75. Key tool for hospital HP." },
  { symbol: "I-125",   name: "Iodine-125",            halfLife: "59.4 d",   primaryMeV: "0.027–0.035 X-ray, 0.035", gamma: 0.014, lowEnergy: true, group: "medical-therapy", note: "Brachytherapy seeds (prostate). Very low energy — 0.025 mm Pb HVL. Lead apron provides near-complete shielding." },
  { symbol: "Ir-192",  name: "Iridium-192",           halfLife: "73.8 d",   primaryMeV: "0.296–0.612 (complex)", gamma: 0.469, group: "medical-therapy", note: "HDR brachytherapy source — highest dose rate among common brachytherapy isotopes. Also used in industrial radiography." },
  { symbol: "Cs-131",  name: "Cesium-131",            halfLife: "9.69 d",   primaryMeV: "0.030 X-ray",   gamma: 0.011, lowEnergy: true, group: "medical-therapy", note: "Brachytherapy (brain, prostate). Very low energy — similar shielding characteristics to I-125." },
  { symbol: "Pd-103",  name: "Palladium-103",          halfLife: "16.99 d",  primaryMeV: "0.021 X-ray",   gamma: 0.009, lowEnergy: true, group: "medical-therapy", note: "Brachytherapy seeds. Very low energy X-rays." },
  // ── Calibration Sources ────────────────────────────────────────────────────
  { symbol: "Co-57",   name: "Cobalt-57",             halfLife: "271.8 d",  primaryMeV: "0.122, 0.136",  gamma: 0.057, group: "calibration", note: "Instrument calibration, Mössbauer spectroscopy. Relatively low gamma output for activity." },
  { symbol: "Cs-137",  name: "Cesium-137",             halfLife: "30.17 yr", primaryMeV: "0.662",         gamma: 0.330, group: "calibration", note: "Most common calibration source. 662 keV — single energy, excellent for detector calibration." },
  { symbol: "Co-60",   name: "Cobalt-60",              halfLife: "5.27 yr",  primaryMeV: "1.173, 1.332",  gamma: 1.320, group: "calibration", note: "High dose rate — two high-energy gammas. Common calibration + teletherapy source. Highest Γ of common isotopes." },
  { symbol: "Ba-133",  name: "Barium-133",             halfLife: "10.51 yr", primaryMeV: "0.356 (primary), 0.302, 0.383", gamma: 0.280, group: "calibration", note: "Multi-energy calibration source. 356 keV primary." },
  { symbol: "Na-22",   name: "Sodium-22",              halfLife: "2.60 yr",  primaryMeV: "0.511×2 annihilation, 1.275", gamma: 1.190, group: "calibration", note: "Calibration + PET phantom source. Two 511 keV + 1.275 MeV → high dose rate." },
  { symbol: "Am-241",  name: "Americium-241",          halfLife: "432 yr",   primaryMeV: "0.0595",        gamma: 0.019, lowEnergy: true, group: "calibration", note: "Smoke detectors, neutron sources, alpha spectroscopy. 59.5 keV — easily shielded. Primary concern is alpha intake if dispersed." },
  { symbol: "Eu-152",  name: "Europium-152",           halfLife: "13.5 yr",  primaryMeV: "0.122, 0.344, 1.408 (complex)", gamma: 1.450, group: "calibration", note: "Multi-energy calibration. Complex spectrum. Highest Γ in calibration category — more penetrating than Cs-137." },
  // ── Industrial / D&D ──────────────────────────────────────────────────────
  { symbol: "Mn-54",   name: "Manganese-54",          halfLife: "312 d",    primaryMeV: "0.835",         gamma: 0.470, group: "industrial-dd", note: "Common activation product in reactor cooling water and structural steel. Key Portsmouth/Paducah isotope." },
  { symbol: "Fe-59",   name: "Iron-59",                halfLife: "44.5 d",   primaryMeV: "1.099, 1.292",  gamma: 0.640, group: "industrial-dd", note: "Activation product. Steel structural components." },
  { symbol: "Zn-65",   name: "Zinc-65",                halfLife: "244 d",    primaryMeV: "1.116",         gamma: 0.270, group: "industrial-dd" },
  { symbol: "Cs-134",  name: "Cesium-134",             halfLife: "2.07 yr",  primaryMeV: "0.605, 0.796",  gamma: 0.870, group: "industrial-dd", note: "Higher Γ than Cs-137. Activation product in reactor fuel. Fukushima signature isotope." },
  { symbol: "Ra-226",  name: "Radium-226",             halfLife: "1,600 yr", primaryMeV: "complex (in secular equilibrium with daughters)", gamma: 0.825, group: "industrial-dd", note: "NORM — legacy radium paint, TENORM in oil & gas. Γ value is for Ra-226 in secular equilibrium with daughters (Rn-222 chain). Highly penetrating." },
  // ── Research / Beta-Only ───────────────────────────────────────────────────
  { symbol: "H-3",     name: "Tritium (Hydrogen-3)", halfLife: "12.32 yr", primaryMeV: "β max 0.0186 (no gamma)", gamma: 0, betaOnly: true, group: "research", note: "Pure beta emitter. External dose rate ≈ 0. Beta range in tissue: < 0.006 mm — cannot penetrate skin. Internal dose (HTO inhalation) is the primary hazard. Used in: luminescent devices, calibration sources, medical research, industrial gauges." },
  { symbol: "C-14",    name: "Carbon-14",             halfLife: "5,730 yr", primaryMeV: "β max 0.156 (no gamma)", gamma: 0, betaOnly: true, group: "research", note: "Pure beta emitter. External dose rate ≈ 0. Beta range in air: ~22 cm (max). Used in: tracer studies, carbon dating, pharmaceutical research." },
  { symbol: "Sr-90",   name: "Strontium-90 / Y-90", halfLife: "28.8 yr",  primaryMeV: "β max 0.546 / 2.28 (no gamma)", gamma: 0, betaOnly: true, group: "industrial-dd", note: "Pure beta emitter chain (Sr-90 → Y-90). Y-90 beta (2.28 MeV) produces significant bremsstrahlung X-rays in high-Z materials. Primary concern in D&D: bone-seeker behavior." },
  { symbol: "Pu-239",  name: "Plutonium-239",         halfLife: "24,110 yr",primaryMeV: "α primary; γ 0.0414, 0.0516 (very weak)", gamma: 0.010, group: "industrial-dd", note: "Primarily alpha emitter. Very weak gamma. External dose rate essentially zero for shielded source. Primary hazard: alpha intake. Special Nuclear Material (SNM) — NRC license required." },
];

const GROUPS: Record<Nuclide["group"], { label: string; color: string }> = {
  "medical-nuc-med":  { label: "Nuclear Medicine — Diagnostic", color: "text-cyan-400" },
  "medical-therapy":  { label: "Nuclear Medicine — Therapy / Brachytherapy", color: "text-violet-400" },
  "calibration":      { label: "Calibration / Reference Sources", color: "text-yellow-400" },
  "industrial-dd":    { label: "Industrial / D&D Isotopes", color: "text-orange-400" },
  "research":         { label: "Research / Beta-Only", color: "text-primary" },
};

// ── Units ─────────────────────────────────────────────────────────────────────
type ActUnit = "Ci" | "mCi" | "µCi" | "GBq" | "MBq" | "kBq" | "Bq";
type DistUnit = "m" | "cm" | "ft" | "in";
type LinActUnit = "mCi/m" | "µCi/m" | "µCi/cm" | "µCi/ft";

function toMci(v: number, u: ActUnit): number {
  switch (u) {
    case "Ci":  return v * 1000;
    case "mCi": return v;
    case "µCi": return v / 1000;
    case "GBq": return v * 1000 / 37;
    case "MBq": return v / 37;
    case "kBq": return v / 37000;
    case "Bq":  return v / 37e6;
  }
}
function fromMci(v: number, u: ActUnit): number {
  switch (u) {
    case "Ci":  return v / 1000;
    case "mCi": return v;
    case "µCi": return v * 1000;
    case "GBq": return v * 37 / 1000;
    case "MBq": return v * 37;
    case "kBq": return v * 37000;
    case "Bq":  return v * 37e6;
  }
}
function toMeters(v: number, u: DistUnit): number {
  switch (u) { case "m": return v; case "cm": return v / 100; case "ft": return v * 0.3048; case "in": return v * 0.0254; }
}
function toMciPerM(v: number, u: LinActUnit): number {
  switch (u) {
    case "mCi/m": return v;
    case "µCi/m": return v / 1000;
    case "µCi/cm": return v / 1000 * 100;  // µCi/cm → mCi/m = ×100/1000 = ×0.1
    case "µCi/ft": return v / 1000 / 0.3048;
  }
}

function fmtDose(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(2)} rem/hr`;
  if (v >= 1)    return `${v.toFixed(2)} mrem/hr`;
  if (v >= 0.001) return `${(v * 1000).toFixed(1)} µrem/hr`;
  return `${(v * 1e6).toFixed(0)} nrem/hr`;
}

function n(v: string) { return parseFloat(v) || 0; }

const SURVEY_DISTANCES_M = [0.05, 0.15, 0.30, 0.50, 1.0, 2.0, 5.0, 10.0];

function postingLabel(mremHr: number): { label: string; color: string; reg: string } {
  if (mremHr >= 500000) return { label: "VERY HIGH RADIATION AREA", color: "text-red-400", reg: "10 CFR 835.603(d)" };
  if (mremHr >= 100)    return { label: "HIGH RADIATION AREA",      color: "text-orange-400", reg: "10 CFR 835.603(c)" };
  if (mremHr >= 5)      return { label: "RADIATION AREA",           color: "text-yellow-400", reg: "10 CFR 835.603(b)" };
  return { label: "No Posting Required",                              color: "text-primary",   reg: "< 5 mrem/hr @ 30 cm" };
}

// ── Component ─────────────────────────────────────────────────────────────────
type Mode = "point" | "line";

export default function SourceGeometryCalculator() {
  useEffect(() => { trackCalcUse("source-geometry-calculator"); }, []);

  const [mode, setMode] = useState<Mode>("point");
  const [selectedSymbol, setSelectedSymbol] = useState("Cs-137");
  const [activity, setActivity]     = useState("");
  const [actUnit, setActUnit]       = useState<ActUnit>("mCi");
  const [distance, setDistance]     = useState("30");
  const [distUnit, setDistUnit]     = useState<DistUnit>("cm");
  const [showInfo, setShowInfo]     = useState(false);

  // Line source inputs
  const [sourceLen, setSourceLen]   = useState("");
  const [lenUnit, setLenUnit]       = useState<DistUnit>("ft");
  const [linMode, setLinMode]       = useState<"total" | "linear">("total"); // how linear activity is specified
  const [linAct, setLinAct]         = useState("");
  const [linActUnit, setLinActUnit] = useState<LinActUnit>("µCi/ft");
  const [position, setPosition]     = useState("0.5"); // fraction along source [0, 1]

  // Report header
  const [surveyId,   setSurveyId]   = useState("");
  const [surveyor,   setSurveyor]   = useState("");
  const [surveyDate, setSurveyDate] = useState("");
  const [site,       setSite]       = useState("");

  const nuclide = useMemo(() => NUCLIDES.find(n => n.symbol === selectedSymbol) ?? NUCLIDES[0], [selectedSymbol]);

  const results = useMemo(() => {
    const A_mCi = toMci(n(activity), actUnit);
    const r_m   = toMeters(n(distance), distUnit);
    if (A_mCi <= 0 || r_m <= 0 || nuclide.betaOnly) return null;

    const Γ = nuclide.gamma;

    if (mode === "point") {
      const H = Γ * A_mCi / (r_m * r_m);
      const table = SURVEY_DISTANCES_M.map(d => ({
        dist: d,
        dose: Γ * A_mCi / (d * d),
      }));
      return { H, table, type: "point" as const };
    } else {
      const L_m = toMeters(n(sourceLen), lenUnit);
      if (L_m <= 0) return null;

      let λ_mCiPerM: number;
      if (linMode === "total") {
        λ_mCiPerM = A_mCi / L_m;
      } else {
        λ_mCiPerM = toMciPerM(n(linAct), linActUnit);
      }

      const pos = Math.max(0, Math.min(1, n(position)));
      const a = pos * L_m;           // distance from one end to perpendicular foot
      const b = (1 - pos) * L_m;    // distance from other end to perpendicular foot

      const H = (Γ * λ_mCiPerM / (2 * r_m)) * (Math.atan(a / r_m) + Math.atan(b / r_m));

      // Table at measurement position
      const table = SURVEY_DISTANCES_M.map(d => {
        const H_d = (Γ * λ_mCiPerM / (2 * d)) * (Math.atan(a / d) + Math.atan(b / d));
        const H_point = Γ * (λ_mCiPerM * L_m) / (d * d);
        return { dist: d, dose: H_d, pointDose: H_point };
      });

      const midH = (Γ * λ_mCiPerM / r_m) * Math.atan(L_m / (2 * r_m));
      const endH = (Γ * λ_mCiPerM / (2 * r_m)) * Math.atan(L_m / r_m);
      const infH = (Γ * λ_mCiPerM * Math.PI) / (2 * r_m);

      return { H, table, type: "line" as const, λ_mCiPerM, L_m, a, b, midH, endH, infH };
    }
  }, [mode, nuclide, activity, actUnit, distance, distUnit, sourceLen, lenUnit, linMode, linAct, linActUnit, position]);

  const posting = results ? postingLabel(results.H) : null;
  const hasResult = !!results;

  const fieldCls = "w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40";
  const labelCls = "text-[13px] font-mono text-muted-foreground uppercase tracking-wider";
  const selCls   = `${fieldCls} cursor-pointer`;

  function handlePrint() {
    if (!results) return;
    const isLine = results.type === "line" && "λ_mCiPerM" in results;
    const lineR  = isLine ? results as typeof results & { λ_mCiPerM: number; L_m: number; a: number; b: number; midH: number; endH: number; infH: number } : null;
    openNuclearReport({
      title:    "External Photon Dose Rate Calculation Sheet",
      subtitle: mode === "point" ? "Point Source Geometry — Inverse Square Law" : "Finite Line Source Geometry — Finite-Source Arctangent Formula",
      standard: "10 CFR 835.603 · NCRP Report 49 · Unger & Trinkle Gamma Constants",
      surveyId:    surveyId,
      date:        surveyDate || new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      facility:    site,
      preparedBy:  surveyor,
      inputs: [
        { label: "Source Geometry",              value: mode === "point" ? "Point Source" : "Finite Line Source" },
        { label: "Radionuclide",                 value: `${nuclide.name} (${nuclide.symbol})` },
        { label: "Primary Energy",               value: nuclide.primaryMeV, unit: "MeV" },
        { label: "Half-Life",                    value: nuclide.halfLife },
        { label: "Gamma Constant (Γ)",           value: nuclide.gamma.toExponential(4), unit: "mR·m²/(mCi·hr)" },
        { label: "Source Activity",              value: `${activity} ${actUnit}`, note: `= ${(parseFloat(activity) || 0).toFixed(4)} mCi normalized` },
        { label: "Measurement Distance",         value: `${distance} ${distUnit}`, note: `= ${(parseFloat(distance) || 0).toFixed(4)} m` },
        ...( isLine && lineR ? [
          { label: "Source Length",              value: `${sourceLen} ${lenUnit}`, note: `= ${lineR.L_m.toFixed(4)} m` },
          { label: "Measurement Position (frac)",value: position, note: `a = ${lineR.a.toFixed(4)} m, b = ${lineR.b.toFixed(4)} m` },
          { label: "Linear Activity (λ)",        value: lineR.λ_mCiPerM.toExponential(4), unit: "mCi/m" },
        ] : []),
      ],
      calcChain: [
        mode === "point" ? {
          step:    "Point Source Dose Rate",
          formula: `H = Γ × A / r² = ${nuclide.gamma.toExponential(4)} × ${(parseFloat(activity) || 0).toFixed(4)} mCi / (${(parseFloat(distance) || 0).toFixed(4)} m)²`,
          result:  fmtDose(results.H),
        } : {
          step:    "Finite Line Source (Sievert integral)",
          formula: `H = (Γ × λ / 2r) × [arctan(a/r) + arctan(b/r)]`,
          result:  fmtDose(results.H),
        },
        ...( isLine && lineR ? [
          { step: "Midpoint (max dose position)",  formula: `H_mid = (Γ × λ / r) × arctan(L/2r)`,   result: fmtDose(lineR.midH) },
          { step: "End-on geometry",               formula: `H_end = (Γ × λ / 2r) × arctan(L/r)`,   result: fmtDose(lineR.endH) },
          { step: "Infinite line limiting value",  formula: `H_inf = (Γ × λ × π) / (2r)`,           result: fmtDose(lineR.infH) },
        ] : []),
        {
          step:    "10 CFR 835.603 Posting Determination",
          formula: "Compare H at 30 cm against RA (≥5), HRA (≥100), VHRA (≥500,000 mrem/hr) thresholds",
          result:  posting ? `${posting.label} — ${posting.reg}` : "No posting required",
        },
      ],
      results: [
        { label: "Dose Rate at Measurement Point", value: fmtDose(results.H),            status: results.H >= 100000 ? "FAIL" : results.H >= 100 ? "WARN" : results.H >= 5 ? "INFO" : "PASS" },
        { label: "Area Posting Category",           value: posting?.label ?? "No Posting Required",  status: posting?.label.includes("Very High") ? "FAIL" as const : posting?.label.includes("High") ? "WARN" as const : posting ? "INFO" as const : "PASS" as const, note: posting?.reg },
        ...( isLine && lineR ? [
          { label: "Dose Rate — Midpoint (max)",   value: fmtDose(lineR.midH),  status: "INFO" as const },
          { label: "Dose Rate — End-on",           value: fmtDose(lineR.endH),  status: "INFO" as const },
          { label: "Dose Rate — Infinite Line",    value: fmtDose(lineR.infH),  status: "INFO" as const },
        ] : []),
      ],
      pointTable: {
        headers: ["Distance", "Dose Rate", ...(isLine ? ["ISL Estimate", "ISL Error %"] : []), "Posting"],
        rows: results.table.map(row => {
          const p = posting ? { label: posting.label } : { label: "None" };
          const pt = "pointDose" in row ? row as typeof row & { pointDose: number } : null;
          const islErr = pt ? ((pt.pointDose - row.dose) / row.dose * 100) : 0;
          return {
            cells: [
              `${row.dist} m`,
              fmtDose(row.dose),
              ...( isLine && pt ? [fmtDose(pt.pointDose), `${islErr > 0 ? "+" : ""}${islErr.toFixed(1)}%`] : []),
              p.label,
            ],
            status: row.dose >= 100000 ? "FAIL" as const : row.dose >= 100 ? "WARN" as const : row.dose >= 5 ? "INFO" as const : "PASS" as const,
          };
        }),
      },
      findings: [
        posting ? `${posting.label}: ${posting.reg}.` : "Dose rate below all posting thresholds at measurement point. No area posting required.",
        ...( results.H >= 100 ? ["HIGH RADIATION AREA: Continuous communication or direct observation of worker required. Dose-alarming dosimeter required (10 CFR 835.502)."] : []),
        ...( results.H >= 100000 ? ["VERY HIGH RADIATION AREA: Physical barrier preventing inadvertent entry REQUIRED. RADIOLOGICAL CONTROL APPROVAL REQUIRED."] : []),
        ...( isLine ? ["Line source result: ISL (point source approximation) overestimates dose near the source midpoint and underestimates away from it. Use line-source formula for shielding/ALARA planning."] : []),
      ],
      references: [
        "10 CFR 835.603 — Posting requirements: Radiation Area, High Radiation Area, Very High Radiation Area",
        "10 CFR 835.502 — Dosimetry requirements for High Radiation Areas",
        "NCRP Report 49 — Structural Shielding Design and Evaluation",
        "Unger & Trinkle — Photon Dose Factors (gamma constants Γ by nuclide)",
        "DOE-STD-1098-2008 — Radiological Control Standard",
      ],
    });
  }

  // Group nuclides for grouped <select>
  const groupOrder: Nuclide["group"][] = ["medical-nuc-med", "medical-therapy", "calibration", "industrial-dd", "research"];

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Point & Line Source Dose Rate Calculator — Nuclear & Medical Physics | Kojie"
        description="Calculate dose rate from point sources (sealed sources, radiopharmaceuticals) and line sources (contaminated piping, linear sources) using Gamma constant database for 30+ medical and industrial isotopes."
        keywords="point source dose rate calculator, line source dose rate, gamma ray constant, contaminated pipe dose rate, brachytherapy dose rate, Ir-192 dose rate, Cs-137 dose rate, nuclear HP calculator"
        canonical={`${PLATFORM_URL}/source-geometry-calculator`}
        jsonLd={[{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Point & Line Source Dose Rate Calculator",
          "applicationCategory": "BusinessApplication",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "url": "https://kojie.works/kojie-tools/source-geometry-calculator",
          "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
        }]}
      />

      <div className="max-w-4xl mx-auto space-y-6">

        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Radiation className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">
            Point & Line Source Dose Rate
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            Theoretical dose rate from source activity and geometry — before you take the instrument
            out. Point source (sealed sources, patients, hot spots) and line source (contaminated
            piping, distributed sources) using a published Γ-constant database for 30+ medical and
            industrial isotopes.
          </p>
          <button onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary">
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} formula reference
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-2 max-w-3xl leading-relaxed">
              <p><strong className="text-foreground">Point Source:</strong> H (mrem/hr) = Γ × A (mCi) / r² (m) — The ISL dose rate equation. Valid when source dimension is small relative to the measurement distance (dim &lt; r/10 as a rule of thumb).</p>
              <p><strong className="text-foreground">Line Source:</strong> H (mrem/hr) = Γ × λ_L (mCi/m) / (2r) × [arctan(a/r) + arctan(b/r)] — where a and b are distances from the measurement point's perpendicular foot to each end of the source. As L→∞, H → Γ × λ_L × π / (2r) (infinite line source limit). At end of source: H = Γ × λ_L / (2r) × arctan(L/r).</p>
              <p><strong className="text-foreground">Γ (Gamma Constant):</strong> The specific gamma-ray constant, in (R·m²)/(Ci·hr). Converts activity × distance to dose rate for each isotope based on its photon emission spectrum and abundance. Values from Radiological Health Handbook and Shultis & Faw.</p>
              <p><strong className="text-foreground">Line vs. Point:</strong> For a contaminated 30-ft pipe at 1 m perpendicular distance, ISL overestimates the midpoint dose rate (the ends contribute less than their ISL share). At the pipe ends, ISL underestimates because there's only one direction of source contribution. The line source formula handles both correctly.</p>
              <p><strong className="text-foreground">Beta-only emitters:</strong> H-3, C-14, Sr-90 — no gamma component. External dose rate ≈ 0. Internal dose from intake is the primary pathway. Sr-90/Y-90 produces bremsstrahlung X-rays in high-Z materials.</p>
            </div>
          )}
        </div>

        {/* ── Source Geometry Mode ─────────────────────────────────────────── */}
        <div className="grid sm:grid-cols-2 gap-2">
          {(["point", "line"] as Mode[]).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`border rounded-xl px-4 py-3 text-left transition ${mode === m ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40"}`}>
              <p className={`text-xs font-mono uppercase tracking-widest mb-1 ${mode === m ? "text-primary" : "text-muted-foreground"}`}>
                {m === "point" ? "Point Source" : "Line Source"}
              </p>
              <p className="text-sm font-bold text-foreground">
                {m === "point" ? "H = Γ × A / r²" : "H = Γ × λ / (2r) × [arctan(a/r) + arctan(b/r)]"}
              </p>
              <p className="text-[13px] text-muted-foreground mt-1">
                {m === "point"
                  ? "Sealed sources · patients · waste containers · hot spots"
                  : "Contaminated piping · linear sources · process vessels"}
              </p>
            </button>
          ))}
        </div>

        {/* ── Report Header ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-foreground">Survey Information</h2>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="space-y-1"><label className={labelCls}>Survey ID / Job No.</label><input value={surveyId} onChange={e => setSurveyId(e.target.value)} placeholder="DS-2024-0412" className={fieldCls} /></div>
            <div className="space-y-1"><label className={labelCls}>Survey Date</label><input type="date" value={surveyDate} onChange={e => setSurveyDate(e.target.value)} className={fieldCls} /></div>
            <div className="space-y-1"><label className={labelCls}>Site</label><input value={site} onChange={e => setSite(e.target.value)} placeholder="Portsmouth GDP" className={fieldCls} /></div>
            <div className="space-y-1"><label className={labelCls}>HP Technician</label><input value={surveyor} onChange={e => setSurveyor(e.target.value)} placeholder="Name" className={fieldCls} /></div>
          </div>
        </div>

        {/* ── Source Inputs ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
          <h2 className="text-sm font-bold text-foreground">Source Parameters</h2>

          {/* Nuclide selector */}
          <div className="space-y-1">
            <label className={labelCls}>Nuclide</label>
            <select value={selectedSymbol} onChange={e => setSelectedSymbol(e.target.value)} className={selCls}>
              {groupOrder.map(g => (
                <optgroup key={g} label={GROUPS[g].label}>
                  {NUCLIDES.filter(n => n.group === g).map(n => (
                    <option key={n.symbol} value={n.symbol}>
                      {n.symbol} — {n.name} (T½ {n.halfLife}){n.betaOnly ? " [beta only]" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Nuclide card */}
          <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-xs ${nuclide.betaOnly ? "border-yellow-400/30 bg-yellow-400/5" : nuclide.lowEnergy ? "border-cyan-400/20 bg-cyan-400/5" : "border-border bg-muted/10"}`}>
            <Radiation className={`w-4 h-4 shrink-0 mt-0.5 ${nuclide.betaOnly ? "text-yellow-400" : nuclide.lowEnergy ? "text-cyan-400" : "text-primary"}`} />
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-bold text-foreground">{nuclide.symbol} — {nuclide.name}</p>
                <span className={`text-[13px] px-1.5 py-0.5 rounded border ${GROUPS[nuclide.group].color} border-current/20`}>{GROUPS[nuclide.group].label}</span>
                {nuclide.betaOnly && <span className="text-[13px] px-1.5 py-0.5 rounded border border-yellow-400/30 text-yellow-400 bg-yellow-400/5">Beta-only — Γ ≈ 0</span>}
                {nuclide.lowEnergy && !nuclide.betaOnly && <span className="text-[13px] px-1.5 py-0.5 rounded border border-cyan-400/30 text-cyan-400 bg-cyan-400/5">Low-energy photon</span>}
              </div>
              <p className="text-muted-foreground">T½: {nuclide.halfLife} · Primary: {nuclide.primaryMeV} MeV · Γ = {nuclide.gamma} R·m²/(Ci·hr)</p>
              {nuclide.note && <p className="text-muted-foreground leading-relaxed">{nuclide.note}</p>}
            </div>
          </div>

          {/* Beta-only alert */}
          {nuclide.betaOnly && (
            <div className="flex items-start gap-2.5 bg-yellow-400/10 border border-yellow-400/30 rounded-xl px-4 py-3 text-xs">
              <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-yellow-400 font-bold">Beta-Only Emitter — External Gamma Dose Rate = 0</p>
                <p className="text-muted-foreground mt-0.5">
                  {selectedSymbol === "H-3" && "Tritium beta particles (E_max = 18.6 keV) cannot penetrate dead skin layer (0.07 mm). External dose rate is negligible. Primary hazard: inhalation of HTO (tritiated water vapor) or HT gas → internal dose. Skin absorption of aqueous tritium is also possible. Minimize exposure time near open tritium sources."}
                  {selectedSymbol === "C-14" && "Carbon-14 beta particles (E_max = 156 keV) have a range of ~22 cm in air but are absorbed by very thin material. External dose is negligible. Handle as contamination hazard; prevent ingestion/inhalation in laboratory settings."}
                  {selectedSymbol === "Sr-90" && "Strontium-90/Y-90 is a pure beta chain. The Y-90 beta (2.28 MeV) produces significant bremsstrahlung X-rays in high-Z shield materials. In D&D: primary concern is bone-seeker behavior. Do not shield Sr-90 with lead — use low-Z material (water, HDPE, plastic) to minimize bremsstrahlung."}
                  {selectedSymbol === "Pu-239" && "Plutonium-239 is primarily an alpha emitter with very weak gamma (0.041 MeV). External dose from Pu-239 is essentially zero from shielded material. The alpha hazard is severe if dispersed — inhalation of even very small quantities (µg range) creates a significant lung dose. SNM — requires NRC license."}
                </p>
              </div>
            </div>
          )}

          {!nuclide.betaOnly && (
            <>
              {/* Activity */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className={labelCls}>Source Activity</label>
                  <div className="flex gap-2">
                    <input type="text" value={activity} onChange={e => setActivity(e.target.value)}
                      placeholder="0" className={`${fieldCls} flex-1`} />
                    <select value={actUnit} onChange={e => setActUnit(e.target.value as ActUnit)} className="bg-background/60 border border-border rounded-lg px-2 py-2 text-sm text-foreground">
                      {(["Ci","mCi","µCi","GBq","MBq","kBq","Bq"] as ActUnit[]).map(u => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className={labelCls}>Measurement Distance {mode === "line" ? "(from pipe centerline)" : "(from source center)"}</label>
                  <div className="flex gap-2">
                    <input type="text" value={distance} onChange={e => setDistance(e.target.value)}
                      placeholder="30" className={`${fieldCls} flex-1`} />
                    <select value={distUnit} onChange={e => setDistUnit(e.target.value as DistUnit)} className="bg-background/60 border border-border rounded-lg px-2 py-2 text-sm text-foreground">
                      {(["cm","m","ft","in"] as DistUnit[]).map(u => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Line source extra inputs */}
              {mode === "line" && (
                <div className="space-y-4 border-t border-border/40 pt-4">
                  <p className="text-[13px] font-mono text-primary uppercase tracking-widest">Line Source Geometry</p>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className={labelCls}>Source Length</label>
                      <div className="flex gap-2">
                        <input type="text" value={sourceLen} onChange={e => setSourceLen(e.target.value)}
                          placeholder="e.g. 30" className={`${fieldCls} flex-1`} />
                        <select value={lenUnit} onChange={e => setLenUnit(e.target.value as DistUnit)} className="bg-background/60 border border-border rounded-lg px-2 py-2 text-sm text-foreground">
                          {(["ft","m","cm","in"] as DistUnit[]).map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>Activity Specification</label>
                      <select value={linMode} onChange={e => setLinMode(e.target.value as "total" | "linear")} className={selCls}>
                        <option value="total">Total activity over full length (auto-computes λ)</option>
                        <option value="linear">Linear activity concentration (λ) — enter directly</option>
                      </select>
                    </div>
                    {linMode === "linear" && (
                      <div className="space-y-1">
                        <label className={labelCls}>Linear Activity (λ)</label>
                        <div className="flex gap-2">
                          <input type="text" value={linAct} onChange={e => setLinAct(e.target.value)}
                            placeholder="0" className={`${fieldCls} flex-1`} />
                          <select value={linActUnit} onChange={e => setLinActUnit(e.target.value as LinActUnit)} className="bg-background/60 border border-border rounded-lg px-2 py-2 text-sm text-foreground">
                            {(["µCi/ft","µCi/cm","µCi/m","mCi/m"] as LinActUnit[]).map(u => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1 max-w-xs">
                    <label className={labelCls}>Measurement Position Along Source</label>
                    <div className="space-y-1">
                      <input type="range" min="0" max="1" step="0.05" value={position}
                        onChange={e => setPosition(e.target.value)} className="w-full accent-primary" />
                      <div className="flex justify-between text-[13px] text-muted-foreground font-mono">
                        <span>0 — End of pipe</span>
                        <span className="text-primary font-bold">{(parseFloat(position)*100).toFixed(0)}%</span>
                        <span>1.0 — Other end</span>
                      </div>
                      <p className="text-[13px] text-muted-foreground">0.5 = midpoint of source (maximum dose rate for uniform source)</p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Results ───────────────────────────────────────────────────────── */}
        {results && (
          <div className="space-y-4">
            {/* Primary result */}
            <div className={`rounded-2xl border p-6 space-y-4 ${posting!.color === "text-red-400" ? "border-red-400/30 bg-red-400/5" : posting!.color === "text-orange-400" ? "border-orange-400/30 bg-orange-400/5" : posting!.color === "text-yellow-400" ? "border-yellow-400/30 bg-yellow-400/5" : "border-primary/30 bg-primary/5"}`}>
              <div className="flex items-start justify-between flex-wrap gap-3">
                <div>
                  <p className={`text-[13px] font-mono uppercase tracking-widest ${posting!.color}`}>
                    {mode === "point" ? "Point Source" : `Line Source — ${(parseFloat(position)*100).toFixed(0)}% along pipe`}
                  </p>
                  <p className="text-4xl font-display font-bold text-foreground mt-1">{fmtDose(results.H)}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    at {distance} {distUnit} from {nuclide.symbol} source
                    {mode === "line" && results.type === "line" ? ` (${sourceLen} ${lenUnit} pipe)` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-bold ${posting!.color}`}>{posting!.label}</p>
                  <p className="text-[13px] text-muted-foreground mt-0.5">{posting!.reg}</p>
                </div>
              </div>

              {/* Line source position context */}
              {results.type === "line" && (
                <div className="grid grid-cols-3 gap-3 border-t border-border/40 pt-4">
                  <div className="text-center">
                    <p className={labelCls}>At Midpoint</p>
                    <p className="text-lg font-bold text-foreground">{fmtDose(results.midH)}</p>
                    <p className="text-[13px] text-muted-foreground">Max dose position</p>
                  </div>
                  <div className="text-center">
                    <p className={labelCls}>At End of Pipe</p>
                    <p className="text-lg font-bold text-foreground">{fmtDose(results.endH)}</p>
                    <p className="text-[13px] text-muted-foreground">End-on geometry</p>
                  </div>
                  <div className="text-center">
                    <p className={labelCls}>Infinite Line Limit</p>
                    <p className="text-lg font-bold text-foreground">{fmtDose(results.infH)}</p>
                    <p className="text-[13px] text-muted-foreground">L → ∞</p>
                  </div>
                </div>
              )}
            </div>

            {/* Distance table */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <div className="bg-muted/40 border-b border-border px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
                <h2 className="text-sm font-bold text-foreground">Dose Rate vs. Distance</h2>
                <button onClick={handlePrint}
                  className="flex items-center gap-1 text-xs bg-primary text-primary-foreground px-3 py-1.5 rounded-lg hover:bg-primary/90">
                  <Printer className="w-3 h-3" /> Print Calc Sheet
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/20">
                      <th className="px-4 py-2 text-left font-mono text-muted-foreground uppercase tracking-wider">Distance</th>
                      <th className="px-4 py-2 text-right font-mono text-muted-foreground uppercase tracking-wider">Dose Rate</th>
                      {results.type === "line" && <th className="px-4 py-2 text-right font-mono text-muted-foreground uppercase tracking-wider">ISL Estimate</th>}
                      {results.type === "line" && <th className="px-4 py-2 text-right font-mono text-muted-foreground uppercase tracking-wider">ISL Error</th>}
                      <th className="px-4 py-2 text-left font-mono text-muted-foreground uppercase tracking-wider">10 CFR 835 Posting</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.table.map(row => {
                      const p = postingLabel(row.dose);
                      const isl = results.type === "line" ? (row as { pointDose: number }).pointDose : null;
                      const islErr = isl ? ((isl - row.dose) / row.dose * 100) : null;
                      return (
                        <tr key={row.dist} className={`border-b border-border/40 ${row.dist === toMeters(n(distance), distUnit) ? "bg-primary/5" : ""}`}>
                          <td className="px-4 py-2 font-mono text-foreground">
                            {row.dist >= 1 ? `${row.dist} m` : `${(row.dist * 100).toFixed(0)} cm`}
                            {row.dist === 0.30 && <span className="ml-2 text-[13px] text-primary">← standard survey</span>}
                          </td>
                          <td className="px-4 py-2 text-right font-mono font-bold text-foreground">{fmtDose(row.dose)}</td>
                          {results.type === "line" && isl !== null && (
                            <td className="px-4 py-2 text-right font-mono text-muted-foreground">{fmtDose(isl)}</td>
                          )}
                          {results.type === "line" && islErr !== null && (
                            <td className={`px-4 py-2 text-right font-mono text-xs ${Math.abs(islErr) > 20 ? "text-yellow-400" : "text-muted-foreground"}`}>
                              {islErr > 0 ? "+" : ""}{islErr.toFixed(0)}%
                            </td>
                          )}
                          <td className={`px-4 py-2 font-bold ${p.color}`}>{p.label}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {results.type === "line" && (
                <div className="px-4 pb-3 pt-1">
                  <p className="text-[13px] text-muted-foreground">ISL Error = (ISL dose − line source dose) / line source dose. Positive = ISL overestimates. Negative = ISL underestimates.</p>
                </div>
              )}
            </div>

            {/* Formal calculation sheet */}
            <div className="border border-border rounded-2xl overflow-hidden">
              <div className="bg-muted/40 border-b border-border px-5 py-3">
                <h2 className="text-sm font-bold text-foreground">Radiological Source Geometry Calculation Sheet</h2>
                <p className="text-[13px] text-muted-foreground">For radiological records file · {new Date().toLocaleDateString("en-US")}</p>
              </div>
              <div className="divide-y divide-border">
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
                  {[["Survey ID", surveyId || "—"], ["Survey Date", surveyDate ? new Date(surveyDate).toLocaleDateString("en-US") : "—"], ["Site", site || "—"], ["HP Technician", surveyor || "—"]].map(([k, v]) => (
                    <div key={k} className="px-4 py-3"><p className={labelCls + " mb-1"}>{k}</p><p className="text-foreground font-medium">{v}</p></div>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
                  {[
                    ["Nuclide", `${nuclide.symbol} — ${nuclide.name}`],
                    ["Γ Constant", `${nuclide.gamma} R·m²/(Ci·hr)`],
                    ["Primary Photon Energy", nuclide.primaryMeV + " MeV"],
                    ["Half-Life", nuclide.halfLife],
                  ].map(([k, v]) => (
                    <div key={k} className="px-4 py-3"><p className={labelCls + " mb-1"}>{k}</p><p className="text-foreground font-medium">{v}</p></div>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
                  {[
                    ["Source Geometry", mode === "point" ? "Point Source" : "Line Source"],
                    ["Source Activity", `${activity} ${actUnit} = ${toMci(n(activity), actUnit).toFixed(4)} mCi`],
                    mode === "line" ? ["Source Length", `${sourceLen} ${lenUnit} = ${toMeters(n(sourceLen), lenUnit).toFixed(2)} m`] : ["—", "—"],
                    ["Measurement Distance", `${distance} ${distUnit} = ${toMeters(n(distance), distUnit).toFixed(3)} m`],
                  ].map(([k, v]) => (
                    <div key={k} className="px-4 py-3"><p className={labelCls + " mb-1"}>{k}</p><p className="text-foreground font-medium">{v}</p></div>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
                  {[
                    ["Calculated Dose Rate", fmtDose(results.H)],
                    ["Area Posting (10 CFR 835)", posting!.label],
                    ["Regulation Reference", posting!.reg],
                    ["Formula Used", mode === "point" ? "H = Γ × A / r²" : "H = Γ × λ / (2r) × [arctan(a/r) + arctan(b/r)]"],
                  ].map(([k, v]) => (
                    <div key={k} className="px-4 py-3"><p className={labelCls + " mb-1"}>{k}</p><p className={`font-bold ${k === "Area Posting (10 CFR 835)" ? posting!.color : "text-foreground"}`}>{v}</p></div>
                  ))}
                </div>
                <div className="grid grid-cols-2 divide-x divide-border text-xs">
                  {["Calculated by (HP Technician)", "Reviewed by (RSO / HP Supervisor)"].map(label => (
                    <div key={label} className="px-5 py-5 space-y-4">
                      <p className={labelCls}>{label}</p>
                      <div className="grid grid-cols-2 gap-4">
                        <div><p className="text-[13px] text-muted-foreground mb-1">Signature / Name</p><div className="border-b border-border h-6" /></div>
                        <div><p className="text-[13px] text-muted-foreground mb-1">Date</p><div className="border-b border-border h-6" /></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="px-5 pb-3 pt-1">
                <p className="text-[13px] text-muted-foreground">
                  Generated by Kojie AI · kojie.works · {new Date().toLocaleDateString()} · Gamma constants from Radiological Health Handbook (DHEW, 1970) and Shultis & Faw "Radiation Shielding" (2000). These are theoretical dose rates — actual measurements may differ due to buildup, oblique geometry, and partial source shielding. Verify with calibrated instrumentation before authorising work. 10 CFR 835.603 posting thresholds.
                </p>
              </div>
            </div>
          </div>
        )}

        <CalcLeadCapture hasResult={hasResult} source="source-geometry-calculator" />
      </div>
    </div>
  );
}
