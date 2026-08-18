/**
 * DAC Calculator — Derived Air Concentration
 *
 * Field Mode (default): Two gross counts — one alpha, one beta/gamma.
 * Select isotopes known/suspected present. Conservative method assigns
 * all gross alpha activity to the most restrictive (lowest DAC) alpha
 * isotope selected; same for beta/gamma. This is standard HP practice.
 *
 * Analytical Mode: Enter individual concentration per isotope
 * (when isotopic ratios are known from HPGe or alpha spec).
 *
 * Total DAC fraction = α_fraction + β/γ_fraction (field mode)
 *                    = Σ(C_i / DAC_i) (analytical mode)
 *
 * DAC-hours = total fraction × time (hrs)
 * 2000 DAC-hrs = 1 ALI | ≥ 0.1 DAC → Airborne Radioactivity Area
 *
 * 10 CFR 835.209(c) | DOE-STD-1098-2008 | 29 CFR 1910.134
 */
import { useState, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeDac } from "@/lib/calcDataBridge";
import {
  Wind, Plus, Trash2, AlertTriangle, CheckCircle2,
  ChevronDown, FileText, Printer, Info, ShieldCheck,
  FlaskConical, BarChart3,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { findNuclide } from "@/ontology";
import { openNuclearReport } from "@/lib/openNuclearReport";

// ── 10 CFR 835 Appendix A DAC values (μCi/mL) ────────────────────────────────
//
// Wiring policy: the DAC number itself and the inhalation `dacForm`
// come from `@/ontology` (single regulatory source of truth — same
// values DcglCalculator, MdaCalculator, and waste-class tools see).
// Per-isotope display strings tailored to the airborne / respirator
// context (calculator-specific notes, condensed half-life formatting,
// and DAC-tailored names like "Tritium (HTO)" or "Sr-90 (+Y-90)") stay
// local so other calculators can render the same nuclide differently
// without coupling. If any of these symbols is removed from the
// ontology, this module will throw at load — that's intentional.
interface Nuclide {
  symbol: string;
  name: string;
  dac: number;
  halfLife: string;
  form: string;
  type: "alpha" | "beta" | "gamma";
  notes: string;
}

function dacOf(id: string): number {
  const n = findNuclide(id);
  if (!n || typeof n.dac_uCi_mL !== "number") {
    throw new Error(`DacCalculator: ontology is missing dac_uCi_mL for "${id}"`);
  }
  return n.dac_uCi_mL;
}
function dacForm(id: string): string {
  const n = findNuclide(id);
  if (!n || !n.dacForm) {
    throw new Error(`DacCalculator: ontology is missing dacForm for "${id}"`);
  }
  return n.dacForm;
}

const NUCLIDES: Nuclide[] = [
  // ── Alpha ──
  { symbol: "Ra-226", name: "Radium-226",             dac: dacOf("Ra-226"), halfLife: "1,600 yr",   form: dacForm("Ra-226"), type: "alpha", notes: "Alpha emitter with Rn-222 progeny. Radon daughters add dose in enclosed spaces." },
  { symbol: "Th-228", name: "Thorium-228",            dac: dacOf("Th-228"), halfLife: "1.91 yr",    form: dacForm("Th-228"), type: "alpha", notes: "Alpha emitter, Th-232 chain. Decay chain daughters add significant dose." },
  { symbol: "Th-230", name: "Thorium-230",            dac: dacOf("Th-230"), halfLife: "75,400 yr",  form: dacForm("Th-230"), type: "alpha", notes: "Alpha emitter, uranium decay chain. Class Y — very slow lung clearance." },
  { symbol: "Th-232", name: "Thorium-232",            dac: dacOf("Th-232"), halfLife: "14 Gyr",     form: dacForm("Th-232"), type: "alpha", notes: "Alpha emitter. Extremely low DAC. Full decay chain in equilibrium multiplies dose." },
  { symbol: "U-234",  name: "Uranium-234",            dac: dacOf("U-234"),  halfLife: "246,000 yr", form: dacForm("U-234"),  type: "alpha", notes: "Soluble uranium. Kidney toxicity and radiation both critical." },
  { symbol: "U-235",  name: "Uranium-235",            dac: dacOf("U-235"),  halfLife: "704 Myr",    form: dacForm("U-235"),  type: "alpha", notes: "LEU/HEU. Check enrichment-specific DAC in facility RCM." },
  { symbol: "U-238",  name: "Uranium-238",            dac: dacOf("U-238"),  halfLife: "4.47 Gyr",   form: dacForm("U-238"),  type: "alpha", notes: "Natural and depleted uranium. DU machining — HEPA and full-face respirator minimum." },
  { symbol: "Pu-238", name: "Plutonium-238",          dac: dacOf("Pu-238"), halfLife: "87.7 yr",    form: dacForm("Pu-238"), type: "alpha", notes: "Extremely hazardous by inhalation. Lung dose dominates. Full-face APR minimum; SAR/SCBA at elevated conc." },
  { symbol: "Pu-239", name: "Plutonium-239",          dac: dacOf("Pu-239"), halfLife: "24,110 yr",  form: dacForm("Pu-239"), type: "alpha", notes: "Any detectable airborne Pu-239 is significant. Full-face minimum." },
  { symbol: "Pu-240", name: "Plutonium-240",          dac: dacOf("Pu-240"), halfLife: "6,563 yr",   form: dacForm("Pu-240"), type: "alpha", notes: "Co-present with Pu-239. Cannot be distinguished by standard field instruments." },
  { symbol: "Am-241", name: "Americium-241",          dac: dacOf("Am-241"), halfLife: "432 yr",     form: dacForm("Am-241"), type: "alpha", notes: "Decay product of Pu-241. Low DAC. Hotspot resuspension is a critical airborne hazard." },
  { symbol: "Am-243", name: "Americium-243",          dac: dacOf("Am-243"), halfLife: "7,370 yr",   form: dacForm("Am-243"), type: "alpha", notes: "Similar chemistry to Am-241. Same DAC. Long-lived TRU alpha emitter." },
  { symbol: "Cm-244", name: "Curium-244",             dac: dacOf("Cm-244"), halfLife: "18.1 yr",    form: dacForm("Cm-244"), type: "alpha", notes: "Very high specific activity. Extremely low DAC. Strict containment required." },
  { symbol: "Np-237", name: "Neptunium-237",          dac: dacOf("Np-237"), halfLife: "2.14 Myr",   form: dacForm("Np-237"), type: "alpha", notes: "Long-lived transuranic alpha emitter. Found with Pu in irradiated fuel environments." },
  // ── Beta ──
  { symbol: "H-3",    name: "Tritium (HTO)",           dac: dacOf("H-3"),    halfLife: "12.3 yr",    form: dacForm("H-3"),    type: "beta",  notes: "CRITICAL: APRs DO NOT protect against HTO — diffuses through HEPA filters and is absorbed through skin. Only SAR or SCBA." },
  { symbol: "H-3g",   name: "Tritium (elemental gas)", dac: dacOf("H-3g"),   halfLife: "12.3 yr",    form: dacForm("H-3g"),   type: "beta",  notes: "Elemental tritium gas. APRs also ineffective. Use HTO value if form is uncertain." },
  { symbol: "C-14",   name: "Carbon-14",               dac: dacOf("C-14"),   halfLife: "5,730 yr",   form: dacForm("C-14"),   type: "beta",  notes: "C-14 as CO₂. Organic labeled forms may have lower effective DAC." },
  { symbol: "Ni-63",  name: "Nickel-63",               dac: dacOf("Ni-63"),  halfLife: "101 yr",     form: dacForm("Ni-63"),  type: "beta",  notes: "Low-energy beta (66 keV). Activation product in reactor steel." },
  { symbol: "Sr-90",  name: "Strontium-90 (+Y-90)",    dac: dacOf("Sr-90"),  halfLife: "28.8 yr",    form: dacForm("Sr-90"),  type: "beta",  notes: "Bone-seeking beta emitter. Y-90 daughter adds dose. Very low DAC." },
  { symbol: "Tc-99",  name: "Technetium-99",           dac: dacOf("Tc-99"),  halfLife: "211,000 yr", form: dacForm("Tc-99"),  type: "beta",  notes: "Beta emitter as pertechnetate (TcO₄⁻). Highly mobile in environment." },
  { symbol: "I-129",  name: "Iodine-129",              dac: dacOf("I-129"),  halfLife: "15.7 Myr",   form: dacForm("I-129"),  type: "beta",  notes: "Thyroid dose pathway. Extremely low DAC. Requires HEPA + TEDA charcoal or supplied air." },
  { symbol: "Pu-241", name: "Plutonium-241",           dac: dacOf("Pu-241"), halfLife: "14.35 yr",   form: dacForm("Pu-241"), type: "beta",  notes: "Beta emitter decaying to Am-241. In-growth of Am-241 must be tracked." },
  // ── Gamma ──
  { symbol: "Fe-55",  name: "Iron-55",                 dac: dacOf("Fe-55"),  halfLife: "2.73 yr",    form: dacForm("Fe-55"),  type: "gamma", notes: "Low-energy X-ray (5.9 keV). Relatively high DAC — common activation product." },
  { symbol: "Mn-54",  name: "Manganese-54",            dac: dacOf("Mn-54"),  halfLife: "312 days",   form: dacForm("Mn-54"),  type: "gamma", notes: "Gamma emitter (834 keV). Activation product from stainless steel." },
  { symbol: "Co-57",  name: "Cobalt-57",               dac: dacOf("Co-57"),  halfLife: "271 days",   form: dacForm("Co-57"),  type: "gamma", notes: "Low-energy gamma (122 keV). Often found alongside Co-60." },
  { symbol: "Co-60",  name: "Cobalt-60",               dac: dacOf("Co-60"),  halfLife: "5.27 yr",    form: dacForm("Co-60"),  type: "gamma", notes: "High-energy gamma (1.17 + 1.33 MeV). Most common nuclide in reactor D&D." },
  { symbol: "Nb-94",  name: "Niobium-94",              dac: dacOf("Nb-94"),  halfLife: "20,300 yr",  form: dacForm("Nb-94"),  type: "gamma", notes: "Long-lived gamma emitter. Activation product in reactor components." },
  { symbol: "I-131",  name: "Iodine-131",              dac: dacOf("I-131"),  halfLife: "8.02 days",  form: dacForm("I-131"),  type: "gamma", notes: "Short-lived thyroid dose. HEPA + charcoal required. Decay-in-storage often practical." },
  { symbol: "Cs-134", name: "Cesium-134",              dac: dacOf("Cs-134"), halfLife: "2.06 yr",    form: dacForm("Cs-134"), type: "gamma", notes: "Fission product co-present with Cs-137. Class F most restrictive." },
  { symbol: "Cs-137", name: "Cesium-137 (+Ba-137m)",   dac: dacOf("Cs-137"), halfLife: "30.2 yr",    form: dacForm("Cs-137"), type: "gamma", notes: "Gamma emitter (661 keV). Very common in nuclear facilities." },
  { symbol: "Ba-133", name: "Barium-133",              dac: dacOf("Ba-133"), halfLife: "10.5 yr",    form: dacForm("Ba-133"), type: "gamma", notes: "Multi-gamma emitter. Relatively high DAC." },
  { symbol: "Eu-152", name: "Europium-152",            dac: dacOf("Eu-152"), halfLife: "13.5 yr",    form: dacForm("Eu-152"), type: "gamma", notes: "Gamma emitter. Activation product from concrete and structural steel." },
  { symbol: "Eu-154", name: "Europium-154",            dac: dacOf("Eu-154"), halfLife: "8.59 yr",    form: dacForm("Eu-154"), type: "gamma", notes: "Gamma emitter (harder spectrum than Eu-152). Common in reactor D&D." },
  { symbol: "Eu-155", name: "Europium-155",            dac: dacOf("Eu-155"), halfLife: "4.76 yr",    form: dacForm("Eu-155"), type: "gamma", notes: "Low-energy gamma. Less restrictive than Eu-152/154." },
];

const ALPHA_NUCLIDES  = NUCLIDES.filter(n => n.type === "alpha");
const BETAGAMMA_NUCLIDES = NUCLIDES.filter(n => n.type === "beta" || n.type === "gamma");

// ── Respirators ───────────────────────────────────────────────────────────────
interface Respirator { id: string; name: string; shortName: string; apf: number; filterType: string; alphaOk: boolean; vaporOk: boolean; htoOk: boolean; notes: string; }

const RESPIRATORS: Respirator[] = [
  { id: "none",        name: "No Respirator",                               shortName: "None",               apf: 1,     filterType: "—",                    alphaOk: false, vaporOk: false, htoOk: false, notes: "Worker breathes unfiltered ambient air. Only acceptable when DAC fraction < 0.1 (below ARA posting threshold)." },
  { id: "hf-apr-hepa", name: "Half-Face APR — HEPA Cartridge",             shortName: "Half-Face APR",      apf: 10,    filterType: "HEPA P100",            alphaOk: true,  vaporOk: false, htoOk: false, notes: "Tight-fitting half-face APR with HEPA (P100) cartridge. APF = 10. Fit-test required. NOT effective for gases or vapors — HTO, radioiodine, volatile species penetrate." },
  { id: "ff-apr-hepa", name: "Full-Face APR — HEPA Cartridge",             shortName: "Full-Face APR",      apf: 50,    filterType: "HEPA P100",            alphaOk: true,  vaporOk: false, htoOk: false, notes: "Full-face APR with HEPA cartridge. APF = 50. Fit-test required. Standard field unit for alpha particulates in D&D operations. NOT effective for vapors." },
  { id: "ff-apr-combo",name: "Full-Face APR — HEPA + Charcoal/Iodine",    shortName: "FF APR (HEPA+I₂)",   apf: 50,    filterType: "HEPA + TEDA charcoal", alphaOk: true,  vaporOk: true,  htoOk: false, notes: "Full-face APR with HEPA + TEDA-impregnated charcoal cartridge. APF = 50. Required for radioiodine. NOT effective for H-3 HTO." },
  { id: "papr-hood",   name: "PAPR — Loose-Fitting Hood / Helmet",         shortName: "PAPR Hood",          apf: 25,    filterType: "HEPA (powered)",       alphaOk: true,  vaporOk: false, htoOk: false, notes: "PAPR with loose-fitting hood. APF = 25. No fit-test required. For workers with facial hair or glasses. NOT effective for vapors." },
  { id: "papr-hf",     name: "PAPR — Tight-Fitting Half-Face",             shortName: "PAPR Half-Face",     apf: 50,    filterType: "HEPA (powered)",       alphaOk: true,  vaporOk: false, htoOk: false, notes: "PAPR with tight half-face. APF = 50. Fit-test required. Positive pressure for extended wear." },
  { id: "papr-ff",     name: "PAPR — Tight-Fitting Full-Face",             shortName: "PAPR Full-Face",     apf: 1000,  filterType: "HEPA (powered)",       alphaOk: true,  vaporOk: false, htoOk: false, notes: "PAPR with full-face facepiece. APF = 1,000. High protection for elevated alpha concentrations." },
  { id: "sar-pd",      name: "SAR — Pressure Demand, Full-Face",           shortName: "SAR (PD)",           apf: 1000,  filterType: "Supplied breathing air",alphaOk: true,  vaporOk: true,  htoOk: true,  notes: "Supplied Air Respirator, pressure-demand, full-face. APF = 1,000. Positive pressure. Effective for ALL contaminants including H-3 HTO. Standard for DOE nuclear operations." },
  { id: "sar-cf",      name: "SAR — Continuous Flow, Full-Face / Hood",    shortName: "SAR (CF)",           apf: 1000,  filterType: "Supplied breathing air",alphaOk: true,  vaporOk: true,  htoOk: true,  notes: "SAR continuous flow. APF = 1,000. Effective for all contaminant types including vapors and HTO." },
  { id: "scba",        name: "SCBA — Pressure Demand, Open Circuit",       shortName: "SCBA",               apf: 10000, filterType: "Self-contained (SCBA)", alphaOk: true,  vaporOk: true,  htoOk: true,  notes: "SCBA open-circuit pressure-demand. APF = 10,000. Maximum protection. No airline needed. Limited by cylinder (~30-60 min)." },
  { id: "sar-scba",    name: "Combination SAR / SCBA (Escape Provision)",  shortName: "SAR + SCBA",         apf: 10000, filterType: "Supplied air + SCBA",  alphaOk: true,  vaporOk: true,  htoOk: true,  notes: "SAR with SCBA escape cylinder. APF = 10,000. Required for confined space with airborne contamination." },
];

// ── Thresholds ────────────────────────────────────────────────────────────────
const ARA_DAC  = 0.1;
const ARA_DACH = 12;
const ALI_DACH = 2000;
const ACTION   = 100;
const INVEST   = 40;

// ── Helpers ───────────────────────────────────────────────────────────────────
type ConcUnit = "uCi/mL" | "Bq/m3" | "dpm/mL" | "dpm/L" | "cpm";
type CalcMethod = "conservative" | "equal";
type InputMode = "field" | "analytical";

interface NuclideRow { id: number; symbol: string; concInput: string; concUnit: ConcUnit; }
interface Worker     { id: number; name: string; hoursInArea: string; }

function toUciMl(raw: number, unit: ConcUnit): number {
  if (raw <= 0) return 0;
  switch (unit) {
    case "uCi/mL": return raw;
    case "Bq/m3":  return raw / 3.7e10;
    case "dpm/mL": return raw / 2.22e6;
    case "dpm/L":  return raw / 2.22e9;      // dpm/L → μCi/mL (1L = 1000mL, so /1000 more)
    case "cpm":    return raw / 2.22e6;      // assumes ~100% efficiency; user must correct externally
  }
}

function fmtSci(v: number): string {
  if (v === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(v)));
  const m = v / Math.pow(10, exp);
  if (exp === 0) return m.toFixed(3);
  return `${m.toFixed(2)}×10${exp < 0 ? "⁻" : ""}${String(Math.abs(exp)).split("").map(d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d]).join("")}`;
}
function fmtDACh(v: number): string {
  if (v < 0.001) return v.toExponential(2);
  if (v < 10)    return v.toFixed(3);
  if (v < 1000)  return v.toFixed(1);
  return v.toFixed(0);
}

const T_DOT   = { alpha: "bg-red-400",     beta: "bg-yellow-400", gamma: "bg-cyan-400" };
const T_COLOR = { alpha: "text-red-400",   beta: "text-yellow-400",gamma: "text-cyan-400" };
const T_BG    = { alpha: "bg-red-500/10 border-red-500/20", beta: "bg-yellow-500/10 border-yellow-500/20", gamma: "bg-cyan-500/10 border-cyan-500/20" };

// ── Main component ────────────────────────────────────────────────────────────
export default function DacCalculator() {

  // Mode
  const [inputMode, setInputMode] = useState<InputMode>("field");

  // Field mode
  const [alphaConc, setAlphaConc]     = useState("");
  const [alphaConcUnit, setAlphaConcUnit] = useState<ConcUnit>("dpm/mL");
  const [selectedAlpha, setSelectedAlpha] = useState<string[]>([]);
  const [alphaMethod, setAlphaMethod] = useState<CalcMethod>("conservative");

  const [bgConc, setBgConc]           = useState("");
  const [bgConcUnit, setBgConcUnit]   = useState<ConcUnit>("dpm/mL");
  const [selectedBG, setSelectedBG]   = useState<string[]>([]);
  const [bgMethod, setBgMethod]       = useState<CalcMethod>("conservative");

  // Analytical mode
  const [nuclideRows, setNuclideRows] = useState<NuclideRow[]>([
    { id: 1, symbol: "Co-60", concInput: "", concUnit: "uCi/mL" },
  ]);
  const [rowNextId, setRowNextId]     = useState(2);

  // Shared
  const [respiratorId, setRespiratorId] = useState("none");
  const [workers, setWorkers]           = useState<Worker[]>([{ id: 1, name: "Worker 1", hoursInArea: "4" }]);
  const [workerNextId, setWorkerNextId] = useState(2);
  const [facility, setFacility]         = useState("");
  const [location, setLocation]         = useState("");

  useEffect(() => { trackCalcUse("dac-calculator"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [surveyDate, setSurveyDate]     = useState(new Date().toISOString().slice(0, 10));
  const [samplerName, setSamplerName]   = useState("");
  const [sampleDuration, setSampleDuration] = useState("");
  const [flowRate, setFlowRate]         = useState("");
  const [showAlphaNotes, setShowAlphaNotes] = useState(false);
  const [showBGNotes, setShowBGNotes]   = useState(false);

  // ── Field mode calculations ──
  const alphaUciMl   = toUciMl(parseFloat(alphaConc) || 0, alphaConcUnit);
  const bgUciMl      = toUciMl(parseFloat(bgConc) || 0, bgConcUnit);

  const selectedAlphaNuclides = ALPHA_NUCLIDES.filter(n => selectedAlpha.includes(n.symbol));
  const selectedBGNuclides    = BETAGAMMA_NUCLIDES.filter(n => selectedBG.includes(n.symbol));

  // Conservative: all gross activity assigned to isotope with lowest DAC (worst case)
  // Equal split: gross activity divided evenly among selected isotopes
  function calcFraction(uciMl: number, nuclides: Nuclide[], method: CalcMethod): {
    fraction: number;
    limitingNuclide: Nuclide | null;
    breakdown: { nuclide: Nuclide; allocUciMl: number; frac: number }[];
  } {
    if (uciMl <= 0 || nuclides.length === 0) return { fraction: 0, limitingNuclide: null, breakdown: [] };
    if (method === "conservative") {
      const limiting = nuclides.reduce((a, b) => a.dac < b.dac ? a : b);
      const fraction = uciMl / limiting.dac;
      const breakdown = nuclides.map(n => ({
        nuclide: n,
        allocUciMl: n.symbol === limiting.symbol ? uciMl : 0,
        frac: n.symbol === limiting.symbol ? fraction : 0,
      }));
      return { fraction, limitingNuclide: limiting, breakdown };
    } else {
      // Equal split
      const share = uciMl / nuclides.length;
      const breakdown = nuclides.map(n => ({ nuclide: n, allocUciMl: share, frac: share / n.dac }));
      const fraction = breakdown.reduce((s, b) => s + b.frac, 0);
      return { fraction, limitingNuclide: null, breakdown };
    }
  }

  const alphaCalc = calcFraction(alphaUciMl, selectedAlphaNuclides, alphaMethod);
  const bgCalc    = calcFraction(bgUciMl,    selectedBGNuclides,    bgMethod);

  // Analytical mode calculations
  const analyticalRows = nuclideRows.map(row => {
    const nuclide  = NUCLIDES.find(n => n.symbol === row.symbol)!;
    const uciMl    = toUciMl(parseFloat(row.concInput) || 0, row.concUnit);
    const fraction = nuclide.dac > 0 ? uciMl / nuclide.dac : 0;
    return { row, nuclide, uciMl, fraction };
  });

  const totalFraction = inputMode === "field"
    ? alphaCalc.fraction + bgCalc.fraction
    : analyticalRows.reduce((s, r) => s + r.fraction, 0);

  const respirator         = RESPIRATORS.find(r => r.id === respiratorId)!;
  const apf                = respirator.apf;
  const effectiveFraction  = totalFraction / apf;
  const respiratorAdequate = totalFraction === 0 || apf >= totalFraction;

  const anyHTO    = (inputMode === "field" ? selectedBG : nuclideRows.map(r => r.symbol)).includes("H-3");
  const anyAlpha  = inputMode === "field" ? selectedAlphaNuclides.length > 0 && alphaUciMl > 0
    : analyticalRows.some(r => r.nuclide.type === "alpha" && r.fraction > 0);
  const anyIodine = (inputMode === "field" ? selectedBG : nuclideRows.map(r => r.symbol)).some(s => s === "I-129" || s === "I-131");

  const respWarnings: { level: "error" | "warn"; msg: string }[] = [];
  if (anyHTO && !respirator.htoOk && respiratorId !== "none")
    respWarnings.push({ level: "error", msg: "CRITICAL: Air-purifying respirators (including HEPA) DO NOT protect against H-3 HTO vapor. HTO diffuses through filter media and is absorbed through skin. Only SAR (pressure demand or continuous flow) or SCBA provide protection. (DOE-STD-1098; 10 CFR 835.702)" });
  if (anyHTO && respiratorId === "none" && totalFraction > 0)
    respWarnings.push({ level: "error", msg: "H-3 HTO is in your mix. No APR provides protection — select SAR or SCBA." });
  if (anyIodine && !respirator.vaporOk && respiratorId !== "none")
    respWarnings.push({ level: "warn", msg: "Radioiodine (I-129 or I-131) present. HEPA-only filters will not capture elemental iodine vapor or methyl iodide. Select Full-Face APR (HEPA + Charcoal/Iodine) or supplied-air respirator." });
  if (!respiratorAdequate && respiratorId !== "none" && totalFraction > 0)
    respWarnings.push({ level: "error", msg: `Selected APF (${apf.toLocaleString()}) is less than minimum required APF (${totalFraction.toFixed(1)}). Effective concentration inside facepiece will EXCEED 1 DAC. Select a higher-APF respirator.` });
  if (anyAlpha && respiratorId === "none" && totalFraction >= ARA_DAC)
    respWarnings.push({ level: "error", msg: "Alpha-emitting nuclides at ≥ 0.1 DAC with no respiratory protection. Mandatory per 10 CFR 835.702." });

  const workerResults = workers.map(w => {
    const hrs     = parseFloat(w.hoursInArea) || 0;
    const dach    = totalFraction * hrs;
    const dachAdj = effectiveFraction * hrs;
    return { ...w, hrs, dach, dachAdj, pctALI: (dach / ALI_DACH) * 100, pctALIAdj: (dachAdj / ALI_DACH) * 100 };
  });

  const collectiveDach    = workerResults.reduce((s, w) => s + w.dach, 0);
  const collectiveDachAdj = workerResults.reduce((s, w) => s + w.dachAdj, 0);
  const maxDach           = Math.max(...workerResults.map(w => w.dach), 0);
  const maxDachAdj        = Math.max(...workerResults.map(w => w.dachAdj), 0);

  // ── Bridge: publish limiting nuclide DAC values to Air Sample Calculator (B1)
  useEffect(() => {
    if (totalFraction <= 0) return;
    if (inputMode === "field") {
      const aLim = alphaCalc.limitingNuclide;
      const bLim = bgCalc.limitingNuclide;
      if (!aLim && !bLim) return;
      bridgeDac.save({
        alphaDac_uCi_mL:  aLim ? aLim.dac : null,
        alphaIsotope:     aLim ? aLim.symbol : null,
        alphaIsotopeName: aLim ? aLim.name : null,
        betaDac_uCi_mL:   bLim ? bLim.dac : null,
        betaIsotope:      bLim ? bLim.symbol : null,
        betaIsotopeName:  bLim ? bLim.name : null,
        facility, location, inputMode,
      });
    } else {
      // Analytical: pick most-restrictive (lowest DAC) per type from selected rows
      const present = analyticalRows.filter(r => r.fraction > 0);
      const alphas = present.filter(r => r.nuclide.type === "alpha");
      const betas  = present.filter(r => r.nuclide.type !== "alpha");
      const aLim = alphas.length ? alphas.reduce((a, b) => a.nuclide.dac < b.nuclide.dac ? a : b) : null;
      const bLim = betas.length  ? betas.reduce((a, b) => a.nuclide.dac < b.nuclide.dac ? a : b)  : null;
      if (!aLim && !bLim) return;
      bridgeDac.save({
        alphaDac_uCi_mL:  aLim ? aLim.nuclide.dac : null,
        alphaIsotope:     aLim ? aLim.nuclide.symbol : null,
        alphaIsotopeName: aLim ? aLim.nuclide.name : null,
        betaDac_uCi_mL:   bLim ? bLim.nuclide.dac : null,
        betaIsotope:      bLim ? bLim.nuclide.symbol : null,
        betaIsotopeName:  bLim ? bLim.nuclide.name : null,
        facility, location, inputMode,
      });
    }
  }, [totalFraction, inputMode, alphaCalc.limitingNuclide, bgCalc.limitingNuclide, analyticalRows, facility, location]);

  const isARA      = totalFraction >= ARA_DAC;
  const isWeekly   = workerResults.some(w => w.dach >= ARA_DACH);
  const isInvest   = workerResults.some(w => w.dach >= INVEST);
  const isAction   = workerResults.some(w => w.dach >= ACTION);

  const addWorker    = () => { setWorkers(p => [...p, { id: workerNextId, name: `Worker ${workerNextId}`, hoursInArea: "1" }]); setWorkerNextId(n => n + 1); };
  const removeWorker = (id: number) => setWorkers(p => p.filter(w => w.id !== id));
  const updateWorker = (id: number, field: keyof Worker, value: string) =>
    setWorkers(p => p.map(w => w.id === id ? { ...w, [field]: value } : w));

  const addRow    = () => { setNuclideRows(p => [...p, { id: rowNextId, symbol: "Co-60", concInput: "", concUnit: "uCi/mL" }]); setRowNextId(n => n + 1); };
  const removeRow = (id: number) => setNuclideRows(p => p.filter(r => r.id !== id));
  const updateRow = <K extends keyof NuclideRow>(id: number, field: K, value: NuclideRow[K]) =>
    setNuclideRows(p => p.map(r => r.id === id ? { ...r, [field]: value } : r));

  const toggleAlpha = (sym: string) => setSelectedAlpha(p => p.includes(sym) ? p.filter(s => s !== sym) : [...p, sym]);
  const toggleBG    = (sym: string) => setSelectedBG(p => p.includes(sym) ? p.filter(s => s !== sym) : [...p, sym]);

  const alertBg = totalFraction === 0 ? "bg-card border-border"
    : isAction  ? "bg-red-500/10 border-red-500/30"
    : isInvest  ? "bg-secondary/10 border-secondary/30"
    : isARA     ? "bg-yellow-500/10 border-yellow-500/30"
    : "bg-primary/10 border-primary/30";

  const recResp = RESPIRATORS.filter(r => {
    if (r.id === "none") return false;
    if (anyHTO && !r.htoOk) return false;
    if (anyIodine && !r.vaporOk) return false;
    return r.apf >= totalFraction;
  })[0];

  function handlePrint() {
    const fmtFrac = (v: number) => v === 0 ? "0" : v < 0.0001 ? v.toExponential(3) : v.toFixed(4);
    openNuclearReport({
      title:    "DAC-Hour Airborne Radioactivity Assessment",
      subtitle: `Respiratory Protection Adequacy — ${inputMode === "field" ? "Field Method (alpha/beta-gamma)" : "Analytical Method (nuclide-specific)"}`,
      standard: "10 CFR 835.209 · 10 CFR 835.603 · 10 CFR 835.702 · DOE-STD-1098-2008 · ICRP-68",
      date:        surveyDate || new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      facility:    facility,
      location:    location,
      preparedBy:  samplerName,
      inputs: [
        { label: "Input Mode",              value: inputMode === "field" ? "Field — alpha / beta-gamma gross concentrations" : "Analytical — nuclide-specific concentrations" },
        { label: "Sample Duration",         value: sampleDuration,  unit: "min" },
        { label: "Sample Flow Rate",        value: flowRate,         unit: "L/min" },
        { label: "Respirator / PPE",        value: respirator.name, note: `APF = ${apf}` },
        ...( inputMode === "field" ? [
          { label: "Alpha Concentration",       value: alphaUciMl > 0 ? alphaUciMl.toExponential(4) : "0",  unit: "µCi/mL", note: `Method: ${alphaMethod}` },
          { label: "Beta/Gamma Concentration",  value: bgUciMl > 0 ? bgUciMl.toExponential(4) : "0",         unit: "µCi/mL", note: `Method: ${bgMethod}` },
        ] : analyticalRows.map(r => ({
          label: `${r.nuclide.name} (${r.row.symbol})`,
          value: r.uciMl > 0 ? r.uciMl.toExponential(4) : "0",
          unit:  "µCi/mL",
          note:  `DAC = ${r.nuclide.dac.toExponential(4)} µCi/mL · C/DAC = ${r.fraction.toFixed(4)}`,
        }))),
      ],
      calcChain: [
        {
          step:    "Σ(C/DAC) — Total DAC Fraction",
          formula: inputMode === "field"
            ? `(α conc / α DAC) + (β/γ conc / β/γ DAC) = ${fmtFrac(alphaCalc.fraction)} + ${fmtFrac(bgCalc.fraction)}`
            : analyticalRows.length > 0
              ? analyticalRows.map(r => `${r.row.symbol}: ${r.uciMl.toExponential(2)} / ${r.nuclide.dac.toExponential(2)}`).join(" + ")
              : "No nuclides entered",
          result:  `Σ(C/DAC) = ${fmtFrac(totalFraction)}`,
        },
        {
          step:    "Effective In-Facepiece Fraction",
          formula: `Effective = Σ(C/DAC) / APF = ${fmtFrac(totalFraction)} / ${apf}`,
          result:  `${fmtFrac(effectiveFraction)} (concentration inside facepiece)`,
        },
        {
          step:    "DAC-Hours — Max Individual Worker",
          formula: `DAC-hrs = Σ(C/DAC) × time in area`,
          result:  `Max unprotected: ${maxDach.toFixed(3)} DAC-hrs · Max APF-adjusted: ${maxDachAdj.toFixed(3)} DAC-hrs`,
        },
        {
          step:    "Collective DAC-Hours",
          formula: `Σ DAC-hrs across ${workers.length} worker(s) in area`,
          result:  `${collectiveDach.toFixed(3)} DAC-hrs unprotected · ${collectiveDachAdj.toFixed(3)} adjusted`,
        },
      ],
      results: [
        { label: "Total Σ(C/DAC)",                     value: fmtFrac(totalFraction),     status: totalFraction >= 1 ? "FAIL" : isARA ? "WARN" : totalFraction > 0 ? "PASS" : "PASS",   note: totalFraction >= 1 ? "> 1 DAC — RWP required" : isARA ? "≥ 0.1 DAC — ARA required" : "< 0.1 DAC" },
        { label: "Effective Σ(C/DAC) with APF",        value: fmtFrac(effectiveFraction), status: effectiveFraction >= 1 ? "FAIL" : effectiveFraction > 0.1 ? "WARN" : "PASS" },
        { label: "Respirator APF Adequate",             value: respiratorAdequate ? "YES" : "NO — UPGRADE REQUIRED",        status: respiratorAdequate ? "PASS" : "FAIL" },
        { label: "Airborne Radioactivity Area (ARA)",   value: isARA ? "YES" : "NO",        status: isARA ? "WARN" : "PASS",    note: "Σ(C/DAC) ≥ 0.1 · 10 CFR 835.603 Appendix A" },
        { label: "Weekly DAC-Hour Trigger (≥12)",       value: isWeekly ? "EXCEEDED" : "Not exceeded", status: isWeekly ? "WARN" : "PASS" },
        { label: "Investigation Level (≥40 DAC-hrs)",   value: isInvest ? "EXCEEDED" : "Not exceeded", status: isInvest ? "WARN" : "PASS" },
        { label: "Protective Action Level (≥100 DAC-hrs)", value: isAction ? "EXCEEDED — SUSPEND WORK" : "Not exceeded",  status: isAction ? "FAIL" : "PASS" },
        { label: "Max Individual (unprotected)",        value: `${maxDach.toFixed(3)} / ${ALI_DACH} DAC-hrs`, unit: `${(maxDach / ALI_DACH * 100).toFixed(2)}% ALI`, status: maxDach >= ACTION ? "FAIL" : maxDach >= INVEST ? "WARN" : maxDach > 0 ? "INFO" : "PASS" },
        { label: "Collective DAC-Hours (all workers)",  value: `${collectiveDach.toFixed(3)} DAC-hrs`, status: "INFO" },
      ],
      pointTable: workers.length > 0 && totalFraction > 0 ? {
        headers: ["Worker", "Hours in Area", "DAC-hrs (unprotected)", "DAC-hrs (w/ APF)", "% ALI (unprot.)"],
        rows: workerResults.map(w => ({
          cells: [w.name, w.hrs.toFixed(2), w.dach.toFixed(3), w.dachAdj.toFixed(3), `${w.pctALI.toFixed(2)}%`],
          status: w.dach >= ACTION ? "FAIL" as const : w.dach >= INVEST ? "WARN" as const : w.dach >= ARA_DACH ? "INFO" as const : "PASS" as const,
        })),
      } : undefined,
      findings: [
        ...( isAction ? ["PROTECTIVE ACTION LEVEL EXCEEDED (≥100 DAC-hrs): Suspend work immediately. Notify Radiological Control Management. Internal dose assessment required per 10 CFR 835.204."] : []),
        ...( isInvest && !isAction ? ["INVESTIGATION LEVEL (≥40 DAC-hrs): Initiate bioassay / internal dose investigation per DOE-STD-1098-2008 Section 6."] : []),
        ...( isWeekly && !isInvest ? ["WEEKLY TRIGGER (≥12 DAC-hrs): Enhanced monitoring and RWP supervisory review required."] : []),
        ...( isARA && !isWeekly ? ["ARA POSTING REQUIRED: Σ(C/DAC) ≥ 0.1. Post and control airborne radioactivity area per 10 CFR 835.603 Appendix A."] : []),
        ...( !isARA && totalFraction > 0 ? ["Below ARA threshold. Standard airborne contamination controls apply."] : []),
        ...( totalFraction === 0 ? ["No airborne radioactivity quantified. No ARA postings required for this sample period."] : []),
        ...respWarnings.map(w => `${w.level === "error" ? "CRITICAL" : "WARNING"}: ${w.msg}`),
        ...( recResp && !respiratorAdequate ? [`MINIMUM RECOMMENDED RESPIRATOR: ${recResp.name} (APF ${recResp.apf})`] : []),
        ...( anyHTO ? ["H-3 HTO PRESENT: Air-purifying respirators provide NO protection against HTO vapor. Mandatory: pressure-demand SAR or SCBA. TEDE assessment required (skin absorption pathway)."] : []),
      ],
      references: [
        "10 CFR 835.209 — Derived Air Concentrations (DAC); 2,000 DAC-hrs = 1 ALI ≈ 5,000 mrem CEDE",
        "10 CFR 835.603 / Appendix A — Airborne Radioactivity Area (ARA) posting thresholds",
        "10 CFR 835.702 — Use of respiratory protection equipment",
        "10 CFR 835.204 — Dose investigation and notification",
        "DOE-STD-1098-2008 — Radiological Control Standard, Section 6 (Internal Dosimetry)",
        "ICRP Publication 68 — Dose coefficients for intakes of radionuclides by workers",
        "ANSI/HPS N13.39 — Design of Internal Dosimetry Programs",
      ],
    });
  }

  // ── Shared sub-components ──
  function ConcInput({ value, onChange, unit, onUnit, testId, placeholder = "e.g. 1.5e-3" }: {
    value: string; onChange: (v: string) => void;
    unit: ConcUnit; onUnit: (u: ConcUnit) => void;
    testId?: string; placeholder?: string;
  }) {
    return (
      <div className="flex gap-2">
        <input value={value} onChange={e => onChange(e.target.value)} type="number" step="any" min="0"
          placeholder={placeholder}
          data-testid={testId}
          className="flex-1 bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/30" />
        <div className="relative shrink-0">
          <select value={unit} onChange={e => onUnit(e.target.value as ConcUnit)}
            className="bg-background/60 border border-border rounded-lg px-2 py-2 text-xs text-foreground appearance-none pr-6 w-24">
            <option value="dpm/mL">dpm/mL</option>
            <option value="dpm/L">dpm/L</option>
            <option value="cpm">cpm*</option>
            <option value="uCi/mL">μCi/mL</option>
            <option value="Bq/m3">Bq/m³</option>
          </select>
          <ChevronDown className="absolute right-1.5 top-2.5 w-3 h-3 text-muted-foreground pointer-events-none" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="DAC Calculator — Mixed Airborne Concentrations | Kojie"
        description="Multi-nuclide DAC calculator for field air sampling. Enter one gross alpha and one gross beta/gamma reading, select isotopes present. Conservative or equal-split calculation per 10 CFR 835.209(c)."
        keywords="DAC calculator nuclear, derived air concentration, mixed airborne nuclear, 10 CFR 835 DAC, air sampling nuclear decommissioning, DAC fraction nuclear, gross alpha DAC"
        canonical={`${PLATFORM_URL}/dac-calculator`}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie DAC Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering / Radiation Protection",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Multi-nuclide Derived Air Concentration (DAC) calculator for nuclear decommissioning air sampling. Handles gross alpha and gross beta readings with conservative or equal-split isotope attribution per 10 CFR 835.209(c).",
            "url": "https://kojie.works/kojie-tools/dac-calculator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "DAC Calculator", "item": "https://kojie.works/kojie-tools/dac-calculator" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "What is a Derived Air Concentration (DAC) in nuclear decommissioning?",
                "acceptedAnswer": { "@type": "Answer", "text": "A DAC is the airborne radioactivity concentration that, if inhaled for a working year (2,000 hours), would produce an intake of one Annual Limit on Intake (ALI). DAC values are isotope-specific and set by 10 CFR 20 Appendix B for NRC licensees and 10 CFR 835 Appendix A for DOE facilities. The DAC fraction (measured concentration / DAC limit) determines how close workers are to the annual intake limit — values above 1.0 require immediate area evacuation and investigation." }
              },
              {
                "@type": "Question",
                "name": "How is the Sum of DAC Fractions calculated for mixed airborne contamination?",
                "acceptedAnswer": { "@type": "Answer", "text": "When multiple isotopes are present simultaneously, the Sum of DAC Fractions (Σ C_i/DAC_i) must remain below 1.0 for compliant working conditions. For gross alpha and gross beta readings without isotope-specific attribution, conservative practice assigns 100% of each reading to the most restrictive isotope in the expected mix, then calculates the combined DAC fraction. This calculator performs both conservative and equal-split attribution calculations per 10 CFR 835.209(c)." }
              }
            ]
          }
        ]}
      />

      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Wind className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">DAC Calculator</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Enter your <span className="text-red-400 font-semibold">gross alpha</span> and{" "}
            <span className="text-cyan-400 font-semibold">gross beta/gamma</span> air sample readings.
            Select which isotopes are known or suspected present — the calculator uses the most restrictive DAC
            (conservative worst-case) or an equal-split method. Total Σ(C/DAC) per{" "}
            <strong className="text-foreground">10 CFR 835.209(c)</strong>.
          </p>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground pt-1">
            {["10 CFR 835.209(c) — Mixed airborne","10 CFR 835.603 — Airborne RA Area","10 CFR 835.702 — Respirator APFs","DOE-STD-1098-2008"].map(t => (
              <span key={t} className="px-2 py-1 rounded bg-card border border-border">{t}</span>
            ))}
          </div>
        </div>

        {/* Mode toggle */}
        <div className="flex gap-2">
          <button onClick={() => setInputMode("field")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${inputMode === "field" ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground"}`}>
            <FlaskConical className="w-4 h-4" /> Field Mode
          </button>
          <button onClick={() => setInputMode("analytical")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-colors ${inputMode === "analytical" ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground"}`}>
            <BarChart3 className="w-4 h-4" /> Analytical Mode
          </button>
          <span className="text-xs text-muted-foreground self-center pl-1">
            {inputMode === "field" ? "One alpha reading + one beta/gamma reading → select isotopes present" : "Individual concentration per isotope (HPGe / alpha spec results)"}
          </span>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">

          {/* ────────── LEFT ────────── */}
          <div className="space-y-5">

            {/* Step 1: Survey ID */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">1</span>
                Survey Identification
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 col-span-2">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Facility / Project</label>
                  <input value={facility} onChange={e => setFacility(e.target.value)} placeholder="e.g. KUMC Smith-East Lab, Level 3"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Survey Location</label>
                  <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Room 3017 / Hot Cell"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Survey Date</label>
                  <input type="date" value={surveyDate} onChange={e => setSurveyDate(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">HP / Sampler</label>
                  <input value={samplerName} onChange={e => setSamplerName(e.target.value)} placeholder="Radiation Surveyor"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Sample Duration (min)</label>
                  <input value={sampleDuration} onChange={e => setSampleDuration(e.target.value)} placeholder="e.g. 480" type="number" min="0"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Flow Rate (L/min)</label>
                  <input value={flowRate} onChange={e => setFlowRate(e.target.value)} placeholder="e.g. 2.0" type="number" min="0" step="0.1"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
              </div>
            </div>

            {/* Step 2: Nuclide inputs */}
            {inputMode === "field" ? (
              <div className="space-y-4">

                {/* Alpha channel */}
                <div className="bg-card border border-red-500/20 rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">2</span>
                    <span className="w-2.5 h-2.5 rounded-full bg-red-400 shrink-0" />
                    <span className="text-red-400">Alpha Channel</span>
                    <span className="text-muted-foreground font-normal text-xs">— gross alpha reading</span>
                  </h2>

                  <div className="space-y-1">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Gross Alpha Concentration</label>
                    <ConcInput value={alphaConc} onChange={setAlphaConc} unit={alphaConcUnit} onUnit={setAlphaConcUnit} testId="alpha-conc-input" />
                    {alphaConcUnit === "cpm" && (
                      <p className="text-[13px] text-yellow-400">* cpm assumes 100% counting efficiency. Divide by detector efficiency before using, or enter net dpm/mL directly.</p>
                    )}
                    {alphaUciMl > 0 && alphaConcUnit !== "uCi/mL" && (
                      <p className="text-[13px] text-muted-foreground">= {fmtSci(alphaUciMl)} μCi/mL</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Alpha Isotopes Present</label>
                      <button onClick={() => setShowAlphaNotes(v => !v)} className="text-[13px] text-primary/60 hover:text-primary flex items-center gap-1">
                        <Info className="w-3 h-3" /> {showAlphaNotes ? "Hide" : "Show"} DAC values
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1 max-h-48 overflow-y-auto pr-1">
                      {ALPHA_NUCLIDES.map(n => {
                        const checked = selectedAlpha.includes(n.symbol);
                        const isLimiting = checked && alphaCalc.limitingNuclide?.symbol === n.symbol;
                        return (
                          <label key={n.symbol}
                            className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer border text-xs transition-colors ${checked ? "bg-red-500/10 border-red-500/30 text-red-300" : "bg-background/30 border-border text-muted-foreground hover:border-red-500/20"}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleAlpha(n.symbol)} className="accent-red-400 w-3 h-3 shrink-0" />
                            <span className="font-mono font-bold">{n.symbol}</span>
                            {showAlphaNotes && <span className="text-[13px] text-muted-foreground font-mono">{fmtSci(n.dac)}</span>}
                            {isLimiting && alphaMethod === "conservative" && <span className="text-[13px] text-red-400 font-bold ml-auto">LIMIT</span>}
                          </label>
                        );
                      })}
                    </div>
                    {selectedAlpha.length === 0 && (
                      <p className="text-[13px] text-muted-foreground/60 italic">Select which alpha isotopes are known or suspected present.</p>
                    )}
                  </div>

                  {/* Method */}
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Calculation Method</label>
                    <div className="flex gap-2">
                      {(["conservative", "equal"] as CalcMethod[]).map(m => (
                        <button key={m} onClick={() => setAlphaMethod(m)}
                          className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${alphaMethod === m ? "bg-primary/20 border-primary text-primary" : "bg-background/30 border-border text-muted-foreground hover:text-foreground"}`}>
                          {m === "conservative" ? "Conservative (worst-case)" : "Equal split"}
                        </button>
                      ))}
                    </div>
                    <p className="text-[13px] text-muted-foreground">
                      {alphaMethod === "conservative"
                        ? "All gross alpha activity assigned to isotope with lowest DAC (most protective). Standard HP practice when isotopic ratios are unknown."
                        : "Gross alpha divided equally among selected isotopes. Use only when source term supports an equal mix assumption."}
                    </p>
                  </div>

                  {/* Alpha result preview */}
                  {alphaUciMl > 0 && selectedAlphaNuclides.length > 0 && (
                    <div className="bg-background/40 rounded-xl p-3 border border-red-500/20 text-xs space-y-1">
                      {alphaMethod === "conservative" && alphaCalc.limitingNuclide && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Limiting isotope</span>
                          <span className="font-mono font-bold text-red-400">{alphaCalc.limitingNuclide.symbol} (DAC {fmtSci(alphaCalc.limitingNuclide.dac)})</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">α DAC fraction</span>
                        <span className={`font-mono font-bold text-lg ${alphaCalc.fraction >= 1 ? "text-red-400" : alphaCalc.fraction >= 0.1 ? "text-yellow-400" : "text-primary"}`}>{fmtSci(alphaCalc.fraction)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Beta/Gamma channel */}
                <div className="bg-card border border-cyan-500/20 rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">3</span>
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shrink-0" />
                    <span className="text-cyan-400">Beta/Gamma Channel</span>
                    <span className="text-muted-foreground font-normal text-xs">— gross β/γ reading</span>
                  </h2>

                  <div className="space-y-1">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Gross Beta/Gamma Concentration</label>
                    <ConcInput value={bgConc} onChange={setBgConc} unit={bgConcUnit} onUnit={setBgConcUnit} testId="bg-conc-input" />
                    {bgConcUnit === "cpm" && (
                      <p className="text-[13px] text-yellow-400">* cpm assumes 100% counting efficiency. Divide by detector efficiency before using, or enter net dpm/mL directly.</p>
                    )}
                    {bgUciMl > 0 && bgConcUnit !== "uCi/mL" && (
                      <p className="text-[13px] text-muted-foreground">= {fmtSci(bgUciMl)} μCi/mL</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Beta/Gamma Isotopes Present</label>
                      <button onClick={() => setShowBGNotes(v => !v)} className="text-[13px] text-primary/60 hover:text-primary flex items-center gap-1">
                        <Info className="w-3 h-3" /> {showBGNotes ? "Hide" : "Show"} DAC values
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1 max-h-48 overflow-y-auto pr-1">
                      {BETAGAMMA_NUCLIDES.map(n => {
                        const checked = selectedBG.includes(n.symbol);
                        const isLimiting = checked && bgCalc.limitingNuclide?.symbol === n.symbol;
                        return (
                          <label key={n.symbol}
                            className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer border text-xs transition-colors ${checked ? (n.type === "beta" ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-300" : "bg-cyan-500/10 border-cyan-500/30 text-cyan-300") : "bg-background/30 border-border text-muted-foreground hover:border-cyan-500/20"}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleBG(n.symbol)} className={`w-3 h-3 shrink-0 ${n.type === "beta" ? "accent-yellow-400" : "accent-cyan-400"}`} />
                            <span className={`font-mono font-bold ${T_COLOR[n.type]}`}>{n.symbol}</span>
                            {showBGNotes && <span className="text-[13px] text-muted-foreground font-mono">{fmtSci(n.dac)}</span>}
                            {isLimiting && bgMethod === "conservative" && <span className="text-[13px] text-cyan-400 font-bold ml-auto">LIMIT</span>}
                          </label>
                        );
                      })}
                    </div>
                    {selectedBG.length === 0 && (
                      <p className="text-[13px] text-muted-foreground/60 italic">Select which beta/gamma isotopes are known or suspected present.</p>
                    )}
                  </div>

                  {/* Method */}
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Calculation Method</label>
                    <div className="flex gap-2">
                      {(["conservative", "equal"] as CalcMethod[]).map(m => (
                        <button key={m} onClick={() => setBgMethod(m)}
                          className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${bgMethod === m ? "bg-primary/20 border-primary text-primary" : "bg-background/30 border-border text-muted-foreground hover:text-foreground"}`}>
                          {m === "conservative" ? "Conservative (worst-case)" : "Equal split"}
                        </button>
                      ))}
                    </div>
                    <p className="text-[13px] text-muted-foreground">
                      {bgMethod === "conservative"
                        ? "All gross beta/gamma activity assigned to isotope with lowest DAC (most protective). Standard HP practice when isotopic ratios are unknown."
                        : "Gross beta/gamma divided equally among selected isotopes."}
                    </p>
                  </div>

                  {/* Beta/Gamma result preview */}
                  {bgUciMl > 0 && selectedBGNuclides.length > 0 && (
                    <div className="bg-background/40 rounded-xl p-3 border border-cyan-500/20 text-xs space-y-1">
                      {bgMethod === "conservative" && bgCalc.limitingNuclide && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Limiting isotope</span>
                          <span className="font-mono font-bold text-cyan-400">{bgCalc.limitingNuclide.symbol} (DAC {fmtSci(bgCalc.limitingNuclide.dac)})</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">β/γ DAC fraction</span>
                        <span className={`font-mono font-bold text-lg ${bgCalc.fraction >= 1 ? "text-red-400" : bgCalc.fraction >= 0.1 ? "text-yellow-400" : "text-primary"}`}>{fmtSci(bgCalc.fraction)}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Analytical mode */
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">2</span>
                    Radionuclides &amp; Concentrations
                  </h2>
                  <button onClick={addRow} className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 border border-primary/30 px-2.5 py-1 rounded-lg font-medium">
                    <Plus className="w-3 h-3" /> Add Isotope
                  </button>
                </div>
                <div className="space-y-2">
                  {analyticalRows.map(({ row, nuclide, fraction }) => (
                    <div key={row.id} className="flex items-center gap-2 p-2.5 rounded-xl border border-border bg-background/30">
                      <div className={`w-2 h-2 rounded-full shrink-0 ${T_DOT[nuclide.type]}`} />
                      <div className="relative flex-1 min-w-0">
                        <select value={row.symbol} onChange={e => updateRow(row.id, "symbol", e.target.value)}
                          aria-label={`Nuclide for row ${row.id}`}
                          className="w-full bg-background/60 border border-border rounded-lg px-2 py-2 text-sm text-foreground appearance-none pr-7">
                          <optgroup label="── α  ALPHA">
                            {ALPHA_NUCLIDES.map(n => <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name} · {fmtSci(n.dac)} μCi/mL</option>)}
                          </optgroup>
                          <optgroup label="── β  BETA">
                            {NUCLIDES.filter(n => n.type === "beta").map(n => <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name} · {fmtSci(n.dac)} μCi/mL</option>)}
                          </optgroup>
                          <optgroup label="── γ  GAMMA">
                            {NUCLIDES.filter(n => n.type === "gamma").map(n => <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name} · {fmtSci(n.dac)} μCi/mL</option>)}
                          </optgroup>
                        </select>
                        <ChevronDown className="absolute right-2 top-2.5 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                      </div>
                      <input value={row.concInput} onChange={e => updateRow(row.id, "concInput", e.target.value)}
                        type="number" step="any" min="0" placeholder="e.g. 3.5e-8"
                        aria-label={`Concentration for ${row.symbol}`}
                        className="w-28 shrink-0 bg-background/60 border border-border rounded-lg px-2 py-2 text-sm text-foreground placeholder:text-muted-foreground/30" />
                      <div className="relative shrink-0">
                        <select value={row.concUnit} onChange={e => updateRow(row.id, "concUnit", e.target.value as ConcUnit)}
                          aria-label={`Unit for ${row.symbol}`}
                          className="bg-background/60 border border-border rounded-lg px-2 py-2 text-xs text-foreground appearance-none pr-6 w-24">
                          <option value="uCi/mL">μCi/mL</option>
                          <option value="Bq/m3">Bq/m³</option>
                          <option value="dpm/mL">dpm/mL</option>
                          <option value="dpm/L">dpm/L</option>
                        </select>
                        <ChevronDown className="absolute right-1.5 top-2.5 w-3 h-3 text-muted-foreground pointer-events-none" />
                      </div>
                      <div className={`w-16 text-right font-mono text-xs font-bold shrink-0 ${fraction >= 1 ? "text-red-400" : fraction >= 0.1 ? "text-yellow-400" : fraction > 0 ? "text-primary" : "text-muted-foreground/30"}`}>
                        {row.concInput ? fmtSci(fraction) : "—"}
                      </div>
                      {nuclideRows.length > 1 && (
                        <button onClick={() => removeRow(row.id)} aria-label={`Remove ${row.symbol} row`}
                          className="text-muted-foreground/40 hover:text-destructive transition-colors shrink-0">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Step 3/4: Respirator */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">{inputMode === "field" ? "4" : "3"}</span>
                <ShieldCheck className="w-4 h-4 text-primary" /> Respiratory Protection (APF)
              </h2>

              {totalFraction > 0 && (
                <div className="bg-background/40 rounded-xl p-3 border border-border text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground font-mono uppercase tracking-wide text-[13px]">Minimum required APF</span>
                    <span className={`font-mono font-bold text-lg ${totalFraction > 1000 ? "text-red-400" : totalFraction > 1 ? "text-yellow-400" : "text-primary"}`}>
                      {totalFraction < 1 ? "< 1" : `≥ ${Math.ceil(totalFraction).toLocaleString()}`}
                    </span>
                  </div>
                  {recResp && <div className="p-2 rounded-lg bg-primary/5 border border-primary/20 text-[13px]"><span className="text-primary font-bold">Recommended: </span>{recResp.name} (APF {recResp.apf.toLocaleString()})</div>}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="relative">
                  <select value={respiratorId} onChange={e => setRespiratorId(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground appearance-none pr-8">
                    <optgroup label="── No Protection"><option value="none">No Respirator (APF = 1)</option></optgroup>
                    <optgroup label="── Air-Purifying (APR) — Particulates Only">
                      <option value="hf-apr-hepa">Half-Face APR — HEPA (APF 10)</option>
                      <option value="ff-apr-hepa">Full-Face APR — HEPA (APF 50)</option>
                      <option value="ff-apr-combo">Full-Face APR — HEPA + Charcoal/Iodine (APF 50)</option>
                    </optgroup>
                    <optgroup label="── Powered Air-Purifying (PAPR) — Particulates Only">
                      <option value="papr-hood">PAPR — Loose Hood/Helmet (APF 25)</option>
                      <option value="papr-hf">PAPR — Tight Half-Face (APF 50)</option>
                      <option value="papr-ff">PAPR — Tight Full-Face (APF 1,000)</option>
                    </optgroup>
                    <optgroup label="── Supplied Air / SCBA — All Contaminants incl. HTO">
                      <option value="sar-pd">SAR — Pressure Demand, Full-Face (APF 1,000)</option>
                      <option value="sar-cf">SAR — Continuous Flow (APF 1,000)</option>
                      <option value="scba">SCBA — Pressure Demand (APF 10,000)</option>
                      <option value="sar-scba">SAR + SCBA Combo (APF 10,000)</option>
                    </optgroup>
                  </select>
                  <ChevronDown className="absolute right-2.5 top-3 w-4 h-4 text-muted-foreground pointer-events-none" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className={`text-[13px] font-mono px-2 py-0.5 rounded-full border font-bold ${respiratorAdequate ? "bg-primary/10 border-primary/30 text-primary" : "bg-red-500/10 border-red-500/30 text-red-400"}`}>APF = {respirator.apf.toLocaleString()}</span>
                  <span className="text-[13px] font-mono px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">{respirator.filterType}</span>
                  {respirator.alphaOk && <span className="text-[13px] font-mono px-2 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-400">α OK</span>}
                  {respirator.htoOk   && <span className="text-[13px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">HTO OK</span>}
                  {!respirator.htoOk && respiratorId !== "none" && <span className="text-[13px] font-mono px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-red-400">No HTO</span>}
                </div>
                <p className="text-[13px] text-muted-foreground">{respirator.notes}</p>
              </div>

              {respWarnings.map((w, i) => (
                <div key={i} className={`flex items-start gap-2 p-2.5 rounded-lg text-xs border ${w.level === "error" ? "bg-red-500/10 border-red-500/30" : "bg-yellow-500/10 border-yellow-500/20"}`}>
                  <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${w.level === "error" ? "text-red-400" : "text-yellow-400"}`} />
                  <p className={w.level === "error" ? "text-red-300" : "text-yellow-300"}>{w.msg}</p>
                </div>
              ))}

              {totalFraction > 0 && respiratorId !== "none" && (
                <div className="bg-background/40 rounded-xl p-3 border border-border text-xs space-y-1">
                  <div className="flex justify-between"><span className="text-muted-foreground">Unprotected Σ(C/DAC)</span><span className="font-mono">{fmtSci(totalFraction)}</span></div>
                  <div className="flex justify-center text-[13px] text-muted-foreground/40">─── ÷ APF ({apf.toLocaleString()}) ───</div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Effective fraction (facepiece)</span><span className={`font-mono font-bold ${effectiveFraction >= 1 ? "text-red-400" : "text-primary"}`}>{fmtSci(effectiveFraction)}</span></div>
                </div>
              )}
            </div>

            {/* Workers */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">{inputMode === "field" ? "5" : "4"}</span>
                  Workers / Occupancy
                </h2>
                <button onClick={addWorker} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 border border-primary/30 px-2 py-1 rounded-lg">
                  <Plus className="w-3 h-3" /> Add Worker
                </button>
              </div>
              <div className="space-y-2">
                {workers.map(w => (
                  <div key={w.id} className="flex gap-2 items-center">
                    <input value={w.name} onChange={e => updateWorker(w.id, "name", e.target.value)} placeholder="Name / Badge ID"
                      className="flex-1 bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                    <div className="relative w-28 shrink-0">
                      <input value={w.hoursInArea} onChange={e => updateWorker(w.id, "hoursInArea", e.target.value)} type="number" min="0" step="0.25"
                        className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground pr-9" />
                      <span className="absolute right-2.5 top-2.5 text-[13px] text-muted-foreground">hrs</span>
                    </div>
                    {workers.length > 1 && (
                      <button onClick={() => removeWorker(w.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ────────── RIGHT ────────── */}
          <div className="space-y-5">

            {/* Total fraction */}
            <div className={`rounded-2xl border p-5 space-y-4 ${alertBg}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Total DAC Fraction — Σ(C / DAC)</p>
                  <p className="text-5xl font-display font-bold">{totalFraction > 0 ? fmtSci(totalFraction) : "—"}</p>
                  <p className="text-xs text-muted-foreground mt-1">10 CFR 835.209(c)</p>
                </div>
                <div className="shrink-0">
                  {isARA
                    ? <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30"><AlertTriangle className="w-3 h-3" /> AIRBORNE RA AREA</span>
                    : <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-primary/10 text-primary border border-primary/20"><CheckCircle2 className="w-3 h-3" /> Below 0.1 DAC</span>
                  }
                </div>
              </div>
              {totalFraction > 0 && (
                <div className="space-y-1">
                  <div className="h-3 bg-muted rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${totalFraction >= 1 ? "bg-red-500" : totalFraction >= 0.1 ? "bg-yellow-400" : "bg-primary"}`}
                      style={{ width: `${Math.min(totalFraction * 100, 100)}%` }} />
                  </div>
                  <div className="flex justify-between text-[13px] font-mono text-muted-foreground"><span>0</span><span>0.1</span><span>0.5</span><span>1.0 DAC</span></div>
                </div>
              )}

              {/* Channel breakdown (field mode) */}
              {inputMode === "field" && (alphaCalc.fraction > 0 || bgCalc.fraction > 0) && (
                <div className="space-y-2">
                  {alphaCalc.fraction > 0 && (
                    <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-red-500/10 border border-red-500/20">
                      <span className="text-red-400 font-mono font-bold">α Alpha</span>
                      <span className="text-muted-foreground text-[13px]">{alphaMethod === "conservative" && alphaCalc.limitingNuclide ? `via ${alphaCalc.limitingNuclide.symbol}` : "equal split"}</span>
                      <span className="font-mono font-bold text-red-400">{fmtSci(alphaCalc.fraction)}</span>
                    </div>
                  )}
                  {bgCalc.fraction > 0 && (
                    <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                      <span className="text-cyan-400 font-mono font-bold">β/γ Beta/Gamma</span>
                      <span className="text-muted-foreground text-[13px]">{bgMethod === "conservative" && bgCalc.limitingNuclide ? `via ${bgCalc.limitingNuclide.symbol}` : "equal split"}</span>
                      <span className="font-mono font-bold text-cyan-400">{fmtSci(bgCalc.fraction)}</span>
                    </div>
                  )}
                </div>
              )}

              {respiratorId !== "none" && totalFraction > 0 && (
                <div className={`rounded-xl p-3 border text-xs ${respiratorAdequate ? "bg-primary/5 border-primary/20" : "bg-red-500/10 border-red-500/30"}`}>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Effective fraction ({respirator.shortName} APF {apf.toLocaleString()})</span>
                    <span className={`font-mono font-bold ${respiratorAdequate ? "text-primary" : "text-red-400"}`}>{fmtSci(effectiveFraction)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Isotopes noted (field mode) */}
            {inputMode === "field" && (selectedAlpha.length > 0 || selectedBG.length > 0) && (
              <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-bold">Isotopes Noted as Present</h3>
                {selectedAlpha.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[13px] font-mono text-red-400 uppercase tracking-wider">Alpha</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedAlphaNuclides.map(n => (
                        <span key={n.symbol} className={`text-xs font-mono px-2 py-0.5 rounded-full border ${alphaCalc.limitingNuclide?.symbol === n.symbol && alphaMethod === "conservative" ? "bg-red-500/20 border-red-500/40 text-red-300 font-bold" : "bg-red-500/5 border-red-500/20 text-red-400"}`}>
                          {n.symbol}
                          {alphaCalc.limitingNuclide?.symbol === n.symbol && alphaMethod === "conservative" && " ★"}
                          <span className="text-[13px] text-muted-foreground ml-1">{fmtSci(n.dac)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {selectedBG.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[13px] font-mono text-cyan-400 uppercase tracking-wider">Beta / Gamma</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedBGNuclides.map(n => (
                        <span key={n.symbol} className={`text-xs font-mono px-2 py-0.5 rounded-full border ${bgCalc.limitingNuclide?.symbol === n.symbol && bgMethod === "conservative" ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-200 font-bold" : `${T_BG[n.type]} ${T_COLOR[n.type]}`}`}>
                          {n.symbol}
                          {bgCalc.limitingNuclide?.symbol === n.symbol && bgMethod === "conservative" && " ★"}
                          <span className="text-[13px] text-muted-foreground ml-1">{fmtSci(n.dac)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-[13px] text-muted-foreground">★ = limiting isotope used for conservative calculation. All isotopes documented in the printed report.</p>
              </div>
            )}

            {/* DAC-hours table */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold">DAC-Hours per Worker</h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[13px]">Worker</th>
                    <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[13px]">Hrs</th>
                    <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[13px]">Unprotected DAC-hrs</th>
                    {respiratorId !== "none" && <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[13px]">Adj. DAC-hrs (APF {apf.toLocaleString()})</th>}
                    <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[13px]">% ALI</th>
                  </tr>
                </thead>
                <tbody>
                  {workerResults.map(w => (
                    <tr key={w.id} className="border-b border-border/30">
                      <td className="py-2 font-medium">{w.name}</td>
                      <td className="py-2 text-right font-mono text-muted-foreground">{w.hrs.toFixed(2)}</td>
                      <td className="py-2 text-right font-mono">{fmtDACh(w.dach)}</td>
                      {respiratorId !== "none" && <td className={`py-2 text-right font-mono font-bold ${respiratorAdequate ? "text-primary" : "text-red-400"}`}>{fmtDACh(w.dachAdj)}</td>}
                      <td className="py-2 text-right font-mono text-muted-foreground">{(respiratorId !== "none" ? w.pctALIAdj : w.pctALI).toFixed(3)}%</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border">
                    <td className="pt-2 font-bold text-xs" colSpan={2}>COLLECTIVE</td>
                    <td className="pt-2 text-right font-mono">{fmtDACh(collectiveDach)}</td>
                    {respiratorId !== "none" && <td className="pt-2 text-right font-mono text-primary font-bold">{fmtDACh(collectiveDachAdj)}</td>}
                    <td className="pt-2 text-right font-mono text-muted-foreground">{(((respiratorId !== "none" ? collectiveDachAdj : collectiveDach) / ALI_DACH) * 100).toFixed(3)}%</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Summary tiles */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Max Unprotected DAC-hrs", value: fmtDACh(maxDach), color: maxDach >= ACTION ? "text-red-400" : "text-foreground", sub: "without respirator" },
                { label: respiratorId !== "none" ? `Max Adj. (APF ${apf.toLocaleString()})` : "Collective DAC-hrs", value: respiratorId !== "none" ? fmtDACh(maxDachAdj) : fmtDACh(collectiveDach), color: "text-primary", sub: respiratorId !== "none" ? respirator.shortName : `${workers.length} workers` },
                { label: "% ALI (unprotected)", value: `${((maxDach / ALI_DACH) * 100).toFixed(3)}%`, color: "text-foreground", sub: "2,000 DAC-hrs = 1 ALI" },
                { label: "Airborne RA Area?", value: totalFraction > 0 ? (isARA ? "YES" : "No") : "—", color: isARA ? "text-red-400" : "text-primary", sub: "≥ 0.1 DAC triggers posting" },
              ].map(s => (
                <div key={s.label} className="bg-card border border-border rounded-xl p-3">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{s.label}</p>
                  <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-[13px] text-muted-foreground">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Regulatory interpretation */}
            <div className="bg-card border border-border rounded-xl p-4 space-y-2 text-xs">
              <p className="font-bold">Regulatory Interpretation</p>
              {[
                { test: isARA,     bad: true,  label: "10 CFR 835.603(d) — Airborne Radioactivity Area", msg: "≥ 0.1 DAC. POSTING REQUIRED. Entry requires dosimetry and air monitoring. Respiratory protection mandatory per 10 CFR 835.702." },
                { test: isWeekly,  bad: true,  label: "10 CFR 835.603(d) — Weekly DAC-hour threshold",    msg: "≥ 12 DAC-hours achievable in one working week. Airborne Radioactivity Area posting required." },
                { test: isInvest,  bad: true,  label: "ALARA Investigation Level",                         msg: "Individual DAC-hours ≥ 40. Supervisor notification and ALARA review recommended." },
                { test: isAction,  bad: true,  label: "ALARA Action Level",                                msg: "Individual DAC-hours ≥ 100. Immediate ALARA review and dose reduction controls required." },
                { test: !isARA && !isWeekly && !isInvest, bad: false, label: "Below all posting thresholds", msg: "Continue routine air monitoring and ALARA practices." },
              ].filter(r => r.test).map(r => (
                <div key={r.label} className={`flex items-start gap-2 p-2 rounded-lg border ${r.bad ? "bg-red-500/5 border-red-500/20" : "bg-primary/5 border-primary/20"}`}>
                  {r.bad ? <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />}
                  <div>
                    <p className={`font-bold ${r.bad ? "text-red-400" : "text-primary"}`}>{r.label}</p>
                    <p className="text-muted-foreground mt-0.5">{r.msg}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Printable Report ── */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-bold">DAC-Hour Report</h2>
              <span className="text-xs text-muted-foreground font-mono">10 CFR 835 Compliant</span>
            </div>
            <button onClick={handlePrint} className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-3 py-2 rounded-lg font-bold hover:bg-primary/90">
              <Printer className="w-3.5 h-3.5" /> Print Calc Sheet
            </button>
          </div>

          <div className="border border-border rounded-xl overflow-hidden text-xs">
            {/* Header */}
            <div className="bg-muted/30 px-4 py-3 border-b border-border grid grid-cols-2 gap-x-8 gap-y-1">
              <div className="col-span-2 text-sm font-bold mb-1">AIRBORNE RADIOACTIVITY MONITORING REPORT — DAC-HOUR RECORD</div>
              {[
                ["Facility / Project", facility || "—"], ["Survey Location", location || "—"],
                ["Survey Date", surveyDate], ["HP / Sampler", samplerName || "—"],
                ["Sample Duration", sampleDuration ? `${sampleDuration} min` : "—"],
                ["Flow Rate", flowRate ? `${flowRate} L/min` : "—"],
                ["Input Mode", inputMode === "field" ? "Field Mode (gross alpha + gross β/γ)" : "Analytical Mode (per-isotope)"],
                ["Total Σ(C/DAC)", totalFraction > 0 ? fmtSci(totalFraction) : "—"],
                ["Airborne RA Area?", isARA ? "YES — POSTING REQUIRED (≥ 0.1 DAC)" : "No (< 0.1 DAC)"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-muted-foreground w-44 shrink-0">{k}:</span>
                  <span className={`font-medium ${k === "Airborne RA Area?" && isARA ? "text-red-400 font-bold" : "text-foreground"}`}>{v}</span>
                </div>
              ))}
            </div>

            {/* Field mode report table */}
            {inputMode === "field" && (
              <div className="px-4 py-3 border-b border-border">
                <div className="font-bold mb-2">Air Sample Measurements</div>
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-border">
                      {["Channel","Gross Reading","Unit","Method","Limiting Isotope","10 CFR 835 DAC","DAC Fraction"].map(h => (
                        <th key={h} className="text-left font-mono text-muted-foreground pb-1.5 pr-3 uppercase tracking-wide text-[13px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-border/30">
                      <td className="py-1.5 pr-3 text-red-400 font-bold">α Alpha</td>
                      <td className="py-1.5 pr-3 font-mono">{alphaConc || "—"}</td>
                      <td className="py-1.5 pr-3 font-mono text-muted-foreground">{alphaConcUnit}</td>
                      <td className="py-1.5 pr-3 text-muted-foreground">{alphaMethod === "conservative" ? "Conservative" : "Equal split"}</td>
                      <td className="py-1.5 pr-3 font-mono font-bold text-red-400">{alphaCalc.limitingNuclide ? alphaCalc.limitingNuclide.symbol : selectedAlpha.length > 0 ? selectedAlpha.join(", ") : "—"}</td>
                      <td className="py-1.5 pr-3 font-mono text-muted-foreground">{alphaCalc.limitingNuclide ? fmtSci(alphaCalc.limitingNuclide.dac) : "—"}</td>
                      <td className="py-1.5 font-mono font-bold text-foreground">{alphaCalc.fraction > 0 ? fmtSci(alphaCalc.fraction) : "—"}</td>
                    </tr>
                    <tr className="border-b border-border/30">
                      <td className="py-1.5 pr-3 text-cyan-400 font-bold">β/γ Beta/Gamma</td>
                      <td className="py-1.5 pr-3 font-mono">{bgConc || "—"}</td>
                      <td className="py-1.5 pr-3 font-mono text-muted-foreground">{bgConcUnit}</td>
                      <td className="py-1.5 pr-3 text-muted-foreground">{bgMethod === "conservative" ? "Conservative" : "Equal split"}</td>
                      <td className="py-1.5 pr-3 font-mono font-bold text-cyan-400">{bgCalc.limitingNuclide ? bgCalc.limitingNuclide.symbol : selectedBG.length > 0 ? selectedBG.join(", ") : "—"}</td>
                      <td className="py-1.5 pr-3 font-mono text-muted-foreground">{bgCalc.limitingNuclide ? fmtSci(bgCalc.limitingNuclide.dac) : "—"}</td>
                      <td className="py-1.5 font-mono font-bold text-foreground">{bgCalc.fraction > 0 ? fmtSci(bgCalc.fraction) : "—"}</td>
                    </tr>
                    <tr className="font-bold border-t border-border">
                      <td className="pt-2" colSpan={6}>TOTAL Σ(C/DAC)</td>
                      <td className="pt-2 font-mono">{fmtSci(totalFraction)}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Isotopes noted */}
                {(selectedAlpha.length > 0 || selectedBG.length > 0) && (
                  <div className="mt-3 space-y-1 text-[13px]">
                    <p className="font-bold text-foreground">Isotopes Noted as Present (source term / process knowledge)</p>
                    {selectedAlpha.length > 0 && <p><span className="text-red-400 font-bold">Alpha: </span>{selectedAlphaNuclides.map(n => `${n.symbol} (DAC ${fmtSci(n.dac)} μCi/mL)${alphaCalc.limitingNuclide?.symbol === n.symbol && alphaMethod === "conservative" ? " ← limiting" : ""}`).join(" | ")}</p>}
                    {selectedBG.length > 0 && <p><span className="text-cyan-400 font-bold">Beta/Gamma: </span>{selectedBGNuclides.map(n => `${n.symbol} (DAC ${fmtSci(n.dac)} μCi/mL)${bgCalc.limitingNuclide?.symbol === n.symbol && bgMethod === "conservative" ? " ← limiting" : ""}`).join(" | ")}</p>}
                  </div>
                )}
              </div>
            )}

            {/* Analytical mode report table */}
            {inputMode === "analytical" && (
              <div className="px-4 py-3 border-b border-border">
                <div className="font-bold mb-2">Nuclide Measurements (Analytical)</div>
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-border">
                      {["Isotope","Type","Measured Conc.","Unit","10 CFR 835 DAC (μCi/mL)","C_i / DAC_i"].map(h => (
                        <th key={h} className="text-left font-mono text-muted-foreground pb-1.5 pr-3 uppercase tracking-wide text-[13px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {analyticalRows.map(({ row, nuclide, fraction }) => (
                      <tr key={row.id} className="border-b border-border/30">
                        <td className="py-1.5 pr-3 font-bold">{nuclide.symbol}</td>
                        <td className={`py-1.5 pr-3 font-mono uppercase text-[13px] ${T_COLOR[nuclide.type]}`}>{nuclide.type}</td>
                        <td className="py-1.5 pr-3 font-mono">{row.concInput || "—"}</td>
                        <td className="py-1.5 pr-3 font-mono text-muted-foreground">{row.concUnit}</td>
                        <td className="py-1.5 pr-3 font-mono text-muted-foreground">{fmtSci(nuclide.dac)}</td>
                        <td className="py-1.5 font-mono font-bold">{row.concInput ? fmtSci(fraction) : "—"}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-border font-bold">
                      <td className="pt-2" colSpan={5}>TOTAL Σ(C_i/DAC_i)</td>
                      <td className="pt-2 font-mono">{fmtSci(totalFraction)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Respirator */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold mb-2">Respiratory Protection</div>
              <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-[13px]">
                {[
                  ["Respirator Type", respirator.name],
                  ["APF", apf.toLocaleString()],
                  ["Filter / Air Supply", respirator.filterType],
                  ["Min. Required APF", totalFraction < 1 ? "< 1 (none required)" : `≥ ${Math.ceil(totalFraction).toLocaleString()}`],
                  ["Respirator Adequate?", totalFraction === 0 ? "—" : respiratorAdequate ? "YES" : "NO — INADEQUATE"],
                  ["Effective Σ(C/DAC) (facepiece)", respiratorId !== "none" && totalFraction > 0 ? fmtSci(effectiveFraction) : "N/A"],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="text-muted-foreground w-48 shrink-0">{k}:</span>
                    <span className={`font-medium ${k === "Respirator Adequate?" && !respiratorAdequate && totalFraction > 0 ? "text-red-400 font-bold" : "text-foreground"}`}>{v}</span>
                  </div>
                ))}
              </div>
              {respWarnings.map((w, i) => (
                <p key={i} className={`text-[13px] font-bold mt-1 ${w.level === "error" ? "text-red-400" : "text-yellow-400"}`}>⚠ {w.msg}</p>
              ))}
            </div>

            {/* Worker table */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold mb-2">DAC-Hour Calculations (per worker)</div>
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-border">
                    {["Worker / Badge ID","Time (hrs)","Unprotected DAC-hrs", respiratorId !== "none" ? `Adj. DAC-hrs (APF ${apf})` : null,"% ALI","Status"].filter(Boolean).map(h => (
                      <th key={h!} className="text-left font-mono text-muted-foreground pb-1.5 pr-4 uppercase tracking-wide text-[13px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {workerResults.map(w => (
                    <tr key={w.id} className="border-b border-border/30">
                      <td className="py-1.5 pr-4">{w.name}</td>
                      <td className="py-1.5 pr-4 font-mono">{w.hrs.toFixed(2)}</td>
                      <td className="py-1.5 pr-4 font-mono">{fmtDACh(w.dach)}</td>
                      {respiratorId !== "none" && <td className="py-1.5 pr-4 font-mono font-bold">{fmtDACh(w.dachAdj)}</td>}
                      <td className="py-1.5 pr-4 font-mono">{(respiratorId !== "none" ? w.pctALIAdj : w.pctALI).toFixed(4)}%</td>
                      <td className="py-1.5 font-mono font-bold text-[13px]">{
                        (respiratorId !== "none" ? w.dachAdj : w.dach) >= ACTION ? "ACTION LEVEL"
                        : (respiratorId !== "none" ? w.dachAdj : w.dach) >= INVEST ? "INVESTIGATION"
                        : (respiratorId !== "none" ? w.dachAdj : w.dach) >= ARA_DACH ? "MONITOR"
                        : "Below threshold"
                      }</td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-bold">
                    <td className="pt-2" colSpan={2}>COLLECTIVE</td>
                    <td className="pt-2 font-mono">{fmtDACh(collectiveDach)}</td>
                    {respiratorId !== "none" && <td className="pt-2 font-mono">{fmtDACh(collectiveDachAdj)}</td>}
                    <td className="pt-2 font-mono">{(((respiratorId !== "none" ? collectiveDachAdj : collectiveDach) / ALI_DACH) * 100).toFixed(4)}%</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Regulatory basis */}
            <div className="px-4 py-3 border-b border-border text-[13px] space-y-0.5 text-muted-foreground">
              <div className="font-bold text-foreground mb-1">Regulatory Basis</div>
              <p>• Mixed airborne DAC = Σ(C_i/DAC_i) per 10 CFR 835.209(c) | DAC values from 10 CFR 835 Appendix A</p>
              {inputMode === "field" && <p>• Conservative method: all gross activity assigned to isotope with lowest DAC (most restrictive). Standard HP practice when isotopic ratios are unknown from HPGe or alpha spec.</p>}
              <p>• Airborne RA Area posting: ≥ 0.1 DAC or ≥ 12 DAC-hrs/wk (10 CFR 835.603(d))</p>
              <p>• Respirator APF per 10 CFR 835.702, DOE-STD-1098-2008, 29 CFR 1910.134 Table 1</p>
              <p>• Annual Limit on Intake = 2,000 DAC-hours (10 CFR 835.2)</p>
              <p>• Verify all DAC values against current 10 CFR 835 Appendix A and facility Radiation Control Manual</p>
            </div>

            {/* Signatures */}
            <div className="px-4 py-3 grid grid-cols-3 gap-6 text-[13px]">
              {["HP Surveyor Signature / Date","HP Supervisor Review / Date","RCO Approval / Date"].map(label => (
                <div key={label} className="space-y-4">
                  <p className="text-muted-foreground">{label}:</p>
                  <div className="border-b border-border pt-6" />
                </div>
              ))}
            </div>
          </div>

          <p className="text-[13px] text-muted-foreground">
            Generated by Kojie AI — Nuclear Decommissioning Tools · kojie.works · {new Date().toLocaleDateString()}<br />
            Calculation aid only. All results must be verified by a qualified Radiation Protection professional.
          </p>
        </div>

        <NuclearAIPanel
          calculator="dac-calculator"
          inputs={{ inputMode, nuclideCount: inputMode === "field" ? 2 : analyticalRows.length, respirator: respiratorId }}
          outputs={{ totalDacFraction: totalFraction, effectiveFraction, isAirborneRadioactivityArea: isARA }}
        />
        <CalcLeadCapture hasResult={true} source="dac-calculator" />
      </div>
    </div>
  );
}
