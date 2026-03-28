/**
 * DAC Calculator — Derived Air Concentration (Multi-nuclide)
 *
 * Mixed airborne DAC per 10 CFR 835.209(c):
 *   Total DAC fraction = Σ (C_i / DAC_i) ≤ 1.0
 *   DAC-hours = total fraction × time (hrs)
 *   2000 DAC-hours = 1 ALI
 *   ≥ 0.1 DAC or ≥ 12 DAC-hrs/week → Airborne Radioactivity Area posting
 *
 * Respirator APFs per 10 CFR 835.702 / DOE-STD-1098-2008 / 29 CFR 1910.134
 * Effective DAC-fraction with respirator = Σ(C_i/DAC_i) / APF
 */
import { useState } from "react";
import {
  Wind, Plus, Trash2, AlertTriangle, CheckCircle2,
  ChevronDown, FileText, Printer, Info, ShieldCheck,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

// ── 10 CFR 835 Appendix A DAC values ─────────────────────────────────────────
interface Nuclide {
  symbol: string;
  name: string;
  dac: number;        // μCi/mL
  halfLife: string;
  form: string;
  type: "alpha" | "beta" | "gamma";
  notes: string;
}

const NUCLIDES: Nuclide[] = [
  // ── Alpha emitters ──
  { symbol: "Ra-226", name: "Radium-226",              dac: 3e-11,  halfLife: "1,600 yr",     form: "Class W",               type: "alpha", notes: "Alpha emitter with Rn-222 progeny. Radon gas daughters add dose in enclosed spaces. HEPA or supplied air required." },
  { symbol: "Th-228", name: "Thorium-228",             dac: 2e-13,  halfLife: "1.91 yr",      form: "Class Y",               type: "alpha", notes: "Alpha emitter from Th-232 decay chain. Very low DAC. Decay chain in equilibrium adds dose from Ra-224, Po-212, Pb-212, etc." },
  { symbol: "Th-230", name: "Thorium-230",             dac: 4e-13,  halfLife: "75,400 yr",    form: "Class Y",               type: "alpha", notes: "Alpha emitter from uranium decay chain. Class Y — extremely low DAC. HEPA or supplied air required." },
  { symbol: "Th-232", name: "Thorium-232",             dac: 4e-13,  halfLife: "14 Gyr",       form: "Class Y",               type: "alpha", notes: "Alpha emitter. Extremely low DAC. Full decay chain in equilibrium multiplies dose significantly." },
  { symbol: "U-234",  name: "Uranium-234",             dac: 3e-11,  halfLife: "246,000 yr",   form: "Class D (soluble)",     type: "alpha", notes: "Soluble uranium. Kidney toxicity and radiation both critical. HEPA required." },
  { symbol: "U-235",  name: "Uranium-235",             dac: 3e-11,  halfLife: "704 Myr",      form: "Class D (soluble)",     type: "alpha", notes: "LEU/HEU facilities. Check enrichment-specific DAC from facility RCM." },
  { symbol: "U-238",  name: "Uranium-238",             dac: 3e-11,  halfLife: "4.47 Gyr",     form: "Class D (soluble)",     type: "alpha", notes: "Natural and depleted uranium. DU machining requires HEPA filtration and full-face respirator minimum." },
  { symbol: "Pu-238", name: "Plutonium-238",           dac: 2e-12,  halfLife: "87.7 yr",      form: "Class W (oxide)",       type: "alpha", notes: "One of the most hazardous by inhalation. Lung dose dominates. Full-face APR minimum; SAR/SCBA at elevated concentrations." },
  { symbol: "Pu-239", name: "Plutonium-239",           dac: 2e-12,  halfLife: "24,110 yr",    form: "Class W (oxide)",       type: "alpha", notes: "Any detectable airborne Pu-239 is significant. Full-face minimum; gloveboxes for handling." },
  { symbol: "Pu-240", name: "Plutonium-240",           dac: 2e-12,  halfLife: "6,563 yr",     form: "Class W (oxide)",       type: "alpha", notes: "Co-present with Pu-239 in reactor-grade material. Cannot be distinguished by standard field instruments." },
  { symbol: "Am-241", name: "Americium-241",           dac: 9e-12,  halfLife: "432 yr",       form: "Class W",               type: "alpha", notes: "Decay product of Pu-241. Extremely low DAC. Am-241 hotspot resuspension during remediation is a critical airborne hazard." },
  { symbol: "Am-243", name: "Americium-243",           dac: 9e-12,  halfLife: "7,370 yr",     form: "Class W",               type: "alpha", notes: "Similar chemistry to Am-241. Same DAC. Long-lived TRU alpha emitter." },
  { symbol: "Cm-244", name: "Curium-244",              dac: 3e-13,  halfLife: "18.1 yr",      form: "Class W",               type: "alpha", notes: "Very high specific activity alpha emitter. Extremely low DAC. Strict containment and supplied air typically required." },
  { symbol: "Np-237", name: "Neptunium-237",           dac: 4e-13,  halfLife: "2.14 Myr",     form: "Class W",               type: "alpha", notes: "Long-lived transuranic alpha emitter. Very low DAC. Often found with Pu in irradiated fuel environments." },

  // ── Beta emitters ──
  { symbol: "H-3",    name: "Tritium (HTO)",           dac: 2e-5,   halfLife: "12.3 yr",      form: "Water vapor (HTO)",     type: "beta",  notes: "CRITICAL: APRs DO NOT protect against HTO — HTO vapor diffuses through HEPA filters and is absorbed through skin. Only SAR or SCBA provide protection. Most restrictive H-3 form." },
  { symbol: "H-3g",   name: "Tritium (elemental gas)", dac: 2e-3,   halfLife: "12.3 yr",      form: "Elemental gas (HT)",    type: "beta",  notes: "Elemental tritium gas. APRs also ineffective for HT gas. Use HTO value if chemical form is uncertain." },
  { symbol: "C-14",   name: "Carbon-14",               dac: 9e-6,   halfLife: "5,730 yr",     form: "CO₂ gas",               type: "beta",  notes: "C-14 as CO₂. Labs using C-14 labeled organic compounds may have higher effective DAC than CO₂ form." },
  { symbol: "Ni-63",  name: "Nickel-63",               dac: 9e-8,   halfLife: "101 yr",       form: "Class F (soluble)",     type: "beta",  notes: "Low-energy beta (66 keV). Activation product in reactor steel. Class F most restrictive." },
  { symbol: "Sr-90",  name: "Strontium-90 (+Y-90)",    dac: 3e-9,   halfLife: "28.8 yr",      form: "Class Y",               type: "beta",  notes: "Bone-seeking beta emitter. Y-90 daughter adds to dose. Very low DAC — strict respiratory protection required." },
  { symbol: "Tc-99",  name: "Technetium-99",           dac: 3e-8,   halfLife: "211,000 yr",   form: "Class F (pertechnetate)",type: "beta", notes: "Beta emitter. As pertechnetate (TcO₄⁻) — Class F. Volatile TcO₄ possible at elevated temperatures." },
  { symbol: "Sn-113", name: "Tin-113",                 dac: 4e-8,   halfLife: "115.1 days",   form: "Class D",               type: "beta",  notes: "Activation product. Decays to In-113m (γ-emitter). Class D most restrictive." },
  { symbol: "I-129",  name: "Iodine-129",              dac: 1e-10,  halfLife: "15.7 Myr",     form: "Elemental vapor",       type: "beta",  notes: "Thyroid dose pathway dominates. Extremely low DAC. HEPA alone inadequate — requires HEPA + TEDA charcoal or supplied air." },
  { symbol: "Pu-241", name: "Plutonium-241",           dac: 8e-11,  halfLife: "14.35 yr",     form: "Class W",               type: "beta",  notes: "Beta emitter (decays to Am-241). Am-241 in-growth must be tracked over time. HEPA effective for particulate forms." },

  // ── Gamma emitters ──
  { symbol: "Fe-55",  name: "Iron-55",                 dac: 3e-6,   halfLife: "2.73 yr",      form: "Class F (soluble)",     type: "gamma", notes: "Low-energy X-ray (5.9 keV). High DAC — X-rays absorbed in tissue before critical organ. Common reactor activation product." },
  { symbol: "Mn-54",  name: "Manganese-54",            dac: 3e-8,   halfLife: "312 days",     form: "Class W",               type: "gamma", notes: "Gamma emitter (834 keV). Activation product from stainless steel. Class W most restrictive." },
  { symbol: "Co-57",  name: "Cobalt-57",               dac: 2e-7,   halfLife: "271 days",     form: "Class W",               type: "gamma", notes: "Low-energy gamma (122 keV). Activation product. Higher DAC than Co-60. Often detected alongside Co-60." },
  { symbol: "Co-60",  name: "Cobalt-60",               dac: 3e-8,   halfLife: "5.27 yr",      form: "Class W",               type: "gamma", notes: "High-energy gamma (1.17 + 1.33 MeV). Most common nuclide in reactor decommissioning. Class W most restrictive." },
  { symbol: "Nb-94",  name: "Niobium-94",              dac: 2e-9,   halfLife: "20,300 yr",    form: "Class W",               type: "gamma", notes: "Long-lived gamma emitter. Common activation product in reactor components. Very low DAC." },
  { symbol: "I-131",  name: "Iodine-131",              dac: 9e-10,  halfLife: "8.02 days",    form: "Elemental vapor",       type: "gamma", notes: "Short-lived thyroid dose. HEPA + charcoal cartridge required for APR protection. Decay-in-storage often practical for short-duration work." },
  { symbol: "Cs-134", name: "Cesium-134",              dac: 4e-8,   halfLife: "2.06 yr",      form: "Class F",               type: "gamma", notes: "Gamma emitter. Fission product co-present with Cs-137 in fuel contamination scenarios. Class F most restrictive." },
  { symbol: "Cs-137", name: "Cesium-137 (+Ba-137m)",   dac: 6e-8,   halfLife: "30.2 yr",      form: "Class F",               type: "gamma", notes: "Gamma emitter (661 keV). Class F (soluble Cs compounds) most restrictive. Very common in nuclear facilities." },
  { symbol: "Ba-133", name: "Barium-133",              dac: 2e-7,   halfLife: "10.5 yr",      form: "Class D",               type: "gamma", notes: "Multi-gamma emitter. Relatively high DAC. Class D most restrictive." },
  { symbol: "Eu-152", name: "Europium-152",            dac: 4e-8,   halfLife: "13.5 yr",      form: "Class W",               type: "gamma", notes: "Gamma emitter. Activation product from concrete and structural steel. HPGe required for air filter analysis." },
  { symbol: "Eu-154", name: "Europium-154",            dac: 4e-8,   halfLife: "8.59 yr",      form: "Class W",               type: "gamma", notes: "Gamma emitter (harder spectrum than Eu-152). Common in reactor decommissioning. Same DAC class." },
  { symbol: "Eu-155", name: "Europium-155",            dac: 1e-7,   halfLife: "4.76 yr",      form: "Class W",               type: "gamma", notes: "Low-energy gamma. Activation product. Less restrictive than Eu-152/154. Requires HPGe for identification." },
];

// Grouped by emission type for the UI
const ALPHA_NUCLIDES = NUCLIDES.filter(n => n.type === "alpha");
const BETA_NUCLIDES  = NUCLIDES.filter(n => n.type === "beta");
const GAMMA_NUCLIDES = NUCLIDES.filter(n => n.type === "gamma");

// ── Respirator APFs ───────────────────────────────────────────────────────────
interface Respirator {
  id: string;
  name: string;
  shortName: string;
  apf: number;
  filterType: string;
  alphaOk: boolean;
  vaporOk: boolean;
  htoOk: boolean;
  notes: string;
}

const RESPIRATORS: Respirator[] = [
  { id: "none",        name: "No Respirator",                                   shortName: "None",              apf: 1,     filterType: "—",                   alphaOk: false, vaporOk: false, htoOk: false, notes: "Worker breathes unfiltered ambient air. Only acceptable when C/DAC < 0.1 (below Airborne Radioactivity Area posting threshold)." },
  { id: "hf-apr-hepa", name: "Half-Face APR — HEPA Cartridge",                  shortName: "Half-Face APR",     apf: 10,    filterType: "HEPA P100",           alphaOk: true,  vaporOk: false, htoOk: false, notes: "Tight-fitting half-face APR with HEPA (P100) cartridge. APF = 10. Fit-test required. NOT effective for gases or vapors — H-3 HTO, radioiodine, and volatile species will penetrate." },
  { id: "ff-apr-hepa", name: "Full-Face APR — HEPA Cartridge",                  shortName: "Full-Face APR",     apf: 50,    filterType: "HEPA P100",           alphaOk: true,  vaporOk: false, htoOk: false, notes: "Full-face APR with HEPA cartridge. APF = 50. Fit-test required. Standard field unit for alpha particulates in D&D operations. NOT effective for vapors." },
  { id: "ff-apr-combo",name: "Full-Face APR — HEPA + Charcoal/Iodine",          shortName: "FF APR (HEPA+I₂)",  apf: 50,    filterType: "HEPA + TEDA charcoal", alphaOk: true,  vaporOk: true,  htoOk: false, notes: "Full-face APR with HEPA + TEDA-impregnated charcoal combination cartridge. APF = 50. Required for radioiodine operations. NOT effective for H-3 HTO." },
  { id: "papr-hood",   name: "PAPR — Loose-Fitting Hood / Helmet",               shortName: "PAPR Hood",         apf: 25,    filterType: "HEPA (powered)",      alphaOk: true,  vaporOk: false, htoOk: false, notes: "PAPR with loose-fitting hood. APF = 25. No fit-test required — for workers with facial hair or glasses. NOT effective for vapors." },
  { id: "papr-hf",     name: "PAPR — Tight-Fitting Half-Face",                   shortName: "PAPR Half-Face",    apf: 50,    filterType: "HEPA (powered)",      alphaOk: true,  vaporOk: false, htoOk: false, notes: "PAPR with tight half-face. APF = 50. Fit-test required. Positive pressure improves comfort for extended wear." },
  { id: "papr-ff",     name: "PAPR — Tight-Fitting Full-Face",                   shortName: "PAPR Full-Face",    apf: 1000,  filterType: "HEPA (powered)",      alphaOk: true,  vaporOk: false, htoOk: false, notes: "PAPR with full-face facepiece. APF = 1,000. High protection for elevated alpha concentrations. Battery/blower monitoring required." },
  { id: "sar-pd",      name: "SAR — Pressure Demand, Full-Face",                 shortName: "SAR Pressure Demand",apf: 1000, filterType: "Supplied breathing air",alphaOk: true, vaporOk: true,  htoOk: true,  notes: "Supplied Air Respirator, pressure-demand, full-face. APF = 1,000. Positive pressure — no inward leakage. Effective for ALL contaminants including H-3 HTO. Standard for DOE nuclear operations. Requires Grade D breathing air." },
  { id: "sar-cf",      name: "SAR — Continuous Flow, Full-Face / Hood",          shortName: "SAR Continuous Flow",apf: 1000, filterType: "Supplied breathing air",alphaOk: true, vaporOk: true,  htoOk: true,  notes: "SAR continuous flow, full-face or hood. APF = 1,000. Continuous positive pressure protects against all contaminant types. Higher air consumption than pressure demand." },
  { id: "scba",        name: "SCBA — Pressure Demand, Open Circuit",             shortName: "SCBA",              apf: 10000, filterType: "Self-contained (SCBA)",alphaOk: true, vaporOk: true,  htoOk: true,  notes: "SCBA open-circuit pressure-demand. APF = 10,000. Maximum protection. No external airline. Limited by cylinder (~30-60 min). NFPA 1981 compliant. Required for emergency response or IDLH atmospheres." },
  { id: "sar-scba",    name: "Combination SAR / SCBA (Escape Provision)",        shortName: "SAR + SCBA",        apf: 10000, filterType: "Supplied air + SCBA", alphaOk: true,  vaporOk: true,  htoOk: true,  notes: "SAR with auxiliary SCBA escape cylinder. APF = 10,000. Primary airline plus SCBA backup for egress. Required for confined space with airborne contamination." },
];

// ── Regulatory thresholds ─────────────────────────────────────────────────────
const AIRBORNE_RA_THRESHOLD_DAC  = 0.1;
const AIRBORNE_RA_THRESHOLD_DACH = 12;
const ANNUAL_LIMIT_DACH          = 2000;
const ACTION_LEVEL_DACH          = 100;
const INVESTIGATION_DACH         = 40;

// ── Helpers ───────────────────────────────────────────────────────────────────
type ConcUnit = "uCi/mL" | "Bq/m3" | "dpm/mL";

interface NuclideRow {
  id: number;
  symbol: string;
  concInput: string;
  concUnit: ConcUnit;
}

interface Worker {
  id: number;
  name: string;
  hoursInArea: string;
}

function toUciMl(raw: number, unit: ConcUnit): number {
  if (raw <= 0) return 0;
  switch (unit) {
    case "uCi/mL": return raw;
    case "Bq/m3":  return raw / 3.7e10;
    case "dpm/mL": return raw / 2.22e6;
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

const TYPE_COLOR = { alpha: "text-red-400", beta: "text-yellow-400", gamma: "text-cyan-400" };
const TYPE_BG    = { alpha: "bg-red-500/10 border-red-500/20", beta: "bg-yellow-500/10 border-yellow-500/20", gamma: "bg-cyan-500/10 border-cyan-500/20" };
const TYPE_DOT   = { alpha: "bg-red-400", beta: "bg-yellow-400", gamma: "bg-cyan-400" };

// ── Component ─────────────────────────────────────────────────────────────────
export default function DacCalculator() {
  const [nuclideRows, setNuclideRows] = useState<NuclideRow[]>([
    { id: 1, symbol: "Co-60", concInput: "", concUnit: "uCi/mL" },
  ]);
  const [rowNextId, setRowNextId] = useState(2);

  const [respiratorId, setRespiratorId] = useState("none");
  const [workers, setWorkers]           = useState<Worker[]>([{ id: 1, name: "Worker 1", hoursInArea: "4" }]);
  const [workerNextId, setWorkerNextId] = useState(2);

  const [facility, setFacility]         = useState("");
  const [location, setLocation]         = useState("");
  const [surveyDate, setSurveyDate]     = useState(new Date().toISOString().slice(0, 10));
  const [samplerName, setSamplerName]   = useState("");
  const [sampleDuration, setSampleDuration] = useState("");
  const [flowRate, setFlowRate]         = useState("");
  const [expandedRow, setExpandedRow]   = useState<number | null>(null);

  // ── Row mutations ──
  const addRow = () => {
    setNuclideRows(p => [...p, { id: rowNextId, symbol: "Co-60", concInput: "", concUnit: "uCi/mL" }]);
    setRowNextId(n => n + 1);
  };
  const removeRow = (id: number) => setNuclideRows(p => p.filter(r => r.id !== id));
  const updateRow = <K extends keyof NuclideRow>(id: number, field: K, value: NuclideRow[K]) =>
    setNuclideRows(p => p.map(r => r.id === id ? { ...r, [field]: value } : r));

  // ── Row calculations ──
  const rowCalcs = nuclideRows.map(row => {
    const nuclide  = NUCLIDES.find(n => n.symbol === row.symbol)!;
    const raw      = parseFloat(row.concInput) || 0;
    const uciMl    = toUciMl(raw, row.concUnit);
    const fraction = nuclide.dac > 0 ? uciMl / nuclide.dac : 0;
    return { row, nuclide, uciMl, fraction };
  });

  const totalFraction      = rowCalcs.reduce((s, r) => s + r.fraction, 0);
  const alphaFraction      = rowCalcs.filter(r => r.nuclide.type === "alpha").reduce((s, r) => s + r.fraction, 0);
  const betaFraction       = rowCalcs.filter(r => r.nuclide.type === "beta").reduce((s, r) => s + r.fraction, 0);
  const gammaFraction      = rowCalcs.filter(r => r.nuclide.type === "gamma").reduce((s, r) => s + r.fraction, 0);

  const respirator          = RESPIRATORS.find(r => r.id === respiratorId)!;
  const apf                 = respirator.apf;
  const effectiveFraction   = totalFraction / apf;
  const respiratorAdequate  = totalFraction === 0 || apf >= totalFraction;

  // Warnings based on all selected nuclides
  const anyHTO    = nuclideRows.some(r => r.symbol === "H-3");
  const anyAlpha  = rowCalcs.some(r => r.nuclide.type === "alpha" && r.fraction > 0);
  const anyIodine = nuclideRows.some(r => r.symbol === "I-129" || r.symbol === "I-131");

  const respWarnings: { level: "error" | "warn"; msg: string }[] = [];
  if (anyHTO && !respirator.htoOk && respiratorId !== "none") {
    respWarnings.push({ level: "error", msg: "CRITICAL: Air-purifying respirators (including HEPA) DO NOT protect against H-3 HTO vapor. HTO diffuses through filter media and is absorbed transdermally. Select SAR (pressure demand or continuous flow) or SCBA. (DOE-STD-1098; 10 CFR 835.702)" });
  }
  if (anyHTO && respiratorId === "none" && totalFraction > 0) {
    respWarnings.push({ level: "error", msg: "H-3 HTO is in your mixture. No APR provides protection — only SAR or SCBA. Select a supplied-air respirator." });
  }
  if (anyIodine && !respirator.vaporOk && respiratorId !== "none") {
    respWarnings.push({ level: "warn", msg: "Radioiodine (I-129 or I-131) present. HEPA-only filters will not capture elemental iodine vapor or methyl iodide. Select Full-Face APR (HEPA + Charcoal/Iodine) or a supplied-air respirator." });
  }
  if (!respiratorAdequate && respiratorId !== "none" && totalFraction > 0) {
    respWarnings.push({ level: "error", msg: `Selected APF (${apf.toLocaleString()}) is less than the minimum required APF (${totalFraction.toFixed(1)}). The effective concentration inside the facepiece will EXCEED 1 DAC. Select a higher-APF respirator.` });
  }
  if (anyAlpha && respiratorId === "none" && totalFraction >= AIRBORNE_RA_THRESHOLD_DAC) {
    respWarnings.push({ level: "error", msg: "Alpha-emitting nuclides at ≥ 0.1 DAC with no respiratory protection. Respiratory protection is mandatory per 10 CFR 835.702." });
  }

  // Worker results
  const workerResults = workers.map(w => {
    const hrs      = parseFloat(w.hoursInArea) || 0;
    const dach     = totalFraction * hrs;
    const dachAdj  = effectiveFraction * hrs;
    return { ...w, hrs, dach, dachAdj, pctALI: (dach / ANNUAL_LIMIT_DACH) * 100, pctALIAdj: (dachAdj / ANNUAL_LIMIT_DACH) * 100 };
  });

  const collectiveDach    = workerResults.reduce((s, w) => s + w.dach, 0);
  const collectiveDachAdj = workerResults.reduce((s, w) => s + w.dachAdj, 0);
  const maxDach           = Math.max(...workerResults.map(w => w.dach), 0);

  const isAirborneRA    = totalFraction >= AIRBORNE_RA_THRESHOLD_DAC;
  const isWeeklyTrigger = workerResults.some(w => w.dach >= AIRBORNE_RA_THRESHOLD_DACH);
  const isInvestigation = workerResults.some(w => w.dach >= INVESTIGATION_DACH);
  const isAction        = workerResults.some(w => w.dach >= ACTION_LEVEL_DACH);

  const addWorker    = () => { setWorkers(p => [...p, { id: workerNextId, name: `Worker ${workerNextId}`, hoursInArea: "1" }]); setWorkerNextId(n => n + 1); };
  const removeWorker = (id: number) => setWorkers(p => p.filter(w => w.id !== id));
  const updateWorker = (id: number, field: keyof Worker, value: string) =>
    setWorkers(p => p.map(w => w.id === id ? { ...w, [field]: value } : w));

  const alertBg = totalFraction === 0 ? "bg-card border-border"
    : isAction        ? "bg-red-500/10 border-red-500/30"
    : isInvestigation ? "bg-secondary/10 border-secondary/30"
    : isAirborneRA    ? "bg-yellow-500/10 border-yellow-500/30"
    : "bg-primary/10 border-primary/30";

  const recResp = RESPIRATORS.filter(r => {
    if (r.id === "none") return false;
    if (anyHTO && !r.htoOk) return false;
    if (anyIodine && !r.vaporOk) return false;
    return r.apf >= totalFraction;
  })[0];

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="DAC Calculator — Mixed Airborne | Kojie AI"
        description="Multi-nuclide mixed airborne DAC calculator per 10 CFR 835.209(c). Select alpha, beta, and gamma isotopes, enter concentrations, get total DAC fraction with respirator APF adjustment and printable RWP report."
        canonical={`${PLATFORM_URL}/dac-calculator`}
      />

      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Wind className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">DAC Calculator</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Multi-nuclide mixed airborne DAC per{" "}
            <strong className="text-foreground">10 CFR 835.209(c)</strong>: total fraction = Σ(C_i / DAC_i).
            Add any combination of{" "}
            <span className="text-red-400 font-bold">α alpha</span>,{" "}
            <span className="text-yellow-400 font-bold">β beta</span>, and{" "}
            <span className="text-cyan-400 font-bold">γ gamma</span> isotopes.
            Includes respirator APF adjustment and printable RWP report.
          </p>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground pt-1">
            {["10 CFR 835.209(c) — Mixed airborne DAC","10 CFR 835.603 — Airborne RA Area","10 CFR 835.702 — Respirator APFs","DOE-STD-1098-2008","29 CFR 1910.134 — APF table"].map(t => (
              <span key={t} className="px-2 py-1 rounded bg-card border border-border">{t}</span>
            ))}
          </div>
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
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Facility / Project</label>
                  <input value={facility} onChange={e => setFacility(e.target.value)} placeholder="e.g. KUMC Smith-East Lab, Level 3"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Survey Location</label>
                  <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Room 3017 / Hot Cell"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Survey Date</label>
                  <input type="date" value={surveyDate} onChange={e => setSurveyDate(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">HP / Sampler</label>
                  <input value={samplerName} onChange={e => setSamplerName(e.target.value)} placeholder="Radiation Surveyor"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Sample Duration (min)</label>
                  <input value={sampleDuration} onChange={e => setSampleDuration(e.target.value)} placeholder="e.g. 480" type="number" min="0"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Flow Rate (L/min)</label>
                  <input value={flowRate} onChange={e => setFlowRate(e.target.value)} placeholder="e.g. 2.0" type="number" min="0" step="0.1"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
              </div>
            </div>

            {/* Step 2: Multi-nuclide rows */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">2</span>
                  Radionuclides &amp; Concentrations
                </h2>
                <button onClick={addRow}
                  className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 border border-primary/30 px-2.5 py-1 rounded-lg font-medium">
                  <Plus className="w-3 h-3" /> Add Isotope
                </button>
              </div>

              {/* Column headers */}
              <div className="grid grid-cols-[1fr_auto] gap-2 px-1">
                <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Isotope / Concentration / Unit</div>
                <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider text-right pr-7">C_i / DAC_i</div>
              </div>

              <div className="space-y-2">
                {rowCalcs.map(({ row, nuclide, uciMl, fraction }) => (
                  <div key={row.id} className="rounded-xl border border-border bg-background/30 overflow-hidden">
                    {/* Main row */}
                    <div className="flex items-center gap-2 p-2.5">
                      {/* Emission type dot */}
                      <div className={`w-2 h-2 rounded-full shrink-0 ${TYPE_DOT[nuclide.type]}`} title={nuclide.type.toUpperCase()} />

                      {/* Nuclide selector */}
                      <div className="relative flex-1 min-w-0" data-testid={`nuclide-select-row-${row.id}`}>
                        <select
                          value={row.symbol}
                          onChange={e => updateRow(row.id, "symbol", e.target.value)}
                          aria-label={`Nuclide for row ${row.id}`}
                          className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground appearance-none pr-7"
                        >
                          <optgroup label="── α  ALPHA Emitters (HEPA or supplied air required)">
                            {ALPHA_NUCLIDES.map(n => (
                              <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name} · DAC {fmtSci(n.dac)}</option>
                            ))}
                          </optgroup>
                          <optgroup label="── β  BETA Emitters">
                            {BETA_NUCLIDES.map(n => (
                              <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name} · DAC {fmtSci(n.dac)}</option>
                            ))}
                          </optgroup>
                          <optgroup label="── γ  GAMMA Emitters (+ beta)">
                            {GAMMA_NUCLIDES.map(n => (
                              <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name} · DAC {fmtSci(n.dac)}</option>
                            ))}
                          </optgroup>
                        </select>
                        <ChevronDown className="absolute right-2 top-2.5 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                      </div>

                      {/* Concentration */}
                      <input
                        value={row.concInput}
                        onChange={e => updateRow(row.id, "concInput", e.target.value)}
                        type="number" step="any" min="0"
                        placeholder="e.g. 3.5e-8"
                        data-testid={`conc-input-row-${row.id}`}
                        aria-label={`Concentration for ${row.symbol}`}
                        className="w-28 shrink-0 bg-background/60 border border-border rounded-lg px-2 py-2 text-sm text-foreground placeholder:text-muted-foreground/30"
                      />

                      {/* Unit */}
                      <div className="relative shrink-0">
                        <select
                          value={row.concUnit}
                          onChange={e => updateRow(row.id, "concUnit", e.target.value as ConcUnit)}
                          data-testid={`unit-select-row-${row.id}`}
                          aria-label={`Unit for ${row.symbol}`}
                          className="bg-background/60 border border-border rounded-lg px-2 py-2 text-xs text-foreground appearance-none pr-6 w-24"
                        >
                          <option value="uCi/mL">μCi/mL</option>
                          <option value="Bq/m3">Bq/m³</option>
                          <option value="dpm/mL">dpm/mL</option>
                        </select>
                        <ChevronDown className="absolute right-1.5 top-2.5 w-3 h-3 text-muted-foreground pointer-events-none" />
                      </div>

                      {/* Individual fraction */}
                      <div className={`w-20 shrink-0 text-right font-mono text-xs font-bold ${fraction >= 1 ? "text-red-400" : fraction >= 0.1 ? "text-yellow-400" : fraction > 0 ? "text-primary" : "text-muted-foreground/30"}`}>
                        {row.concInput ? fmtSci(fraction) : "—"}
                      </div>

                      {/* Info toggle */}
                      <button
                        onClick={() => setExpandedRow(expandedRow === row.id ? null : row.id)}
                        aria-label={`Show notes for ${row.symbol}`}
                        title={`Show notes for ${row.symbol}`}
                        className="text-muted-foreground/40 hover:text-primary transition-colors shrink-0"
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>

                      {/* Remove */}
                      {nuclideRows.length > 1 && (
                        <button
                          onClick={() => removeRow(row.id)}
                          aria-label={`Remove ${row.symbol} row`}
                          title={`Remove ${row.symbol}`}
                          className="text-muted-foreground/40 hover:text-destructive transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Expanded: DAC reference + notes */}
                    {expandedRow === row.id && (
                      <div className="px-3 pb-3 pt-0 space-y-1.5 border-t border-border/40">
                        <div className="flex flex-wrap gap-x-5 gap-y-0.5 text-[10px] font-mono text-muted-foreground pt-1.5">
                          <span><span className={TYPE_COLOR[nuclide.type]}>{nuclide.type.toUpperCase()}</span> · T½ {nuclide.halfLife}</span>
                          <span>DAC: {fmtSci(nuclide.dac)} μCi/mL</span>
                          <span>= {fmtSci(nuclide.dac * 3.7e10)} Bq/m³</span>
                          <span>= {fmtSci(nuclide.dac * 2.22e6)} dpm/mL</span>
                          <span>{nuclide.form}</span>
                        </div>
                        <p className="text-[10px] leading-relaxed text-muted-foreground">{nuclide.notes}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Running totals per type */}
              {totalFraction > 0 && (
                <div className="mt-1 rounded-xl border border-border bg-background/20 p-3 space-y-2">
                  <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Fraction by Emission Type</div>
                  {([["alpha","α","text-red-400","bg-red-400", alphaFraction],["beta","β","text-yellow-400","bg-yellow-400", betaFraction],["gamma","γ","text-cyan-400","bg-cyan-400", gammaFraction]] as const).map(([t, sym, tc, bg, frac]) =>
                    (frac as number) > 0 ? (
                      <div key={t} className="flex items-center gap-2 text-xs">
                        <span className={`font-mono w-4 shrink-0 ${tc}`}>{sym}</span>
                        <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${bg}`} style={{ width: `${Math.min((frac as number) / totalFraction * 100, 100)}%` }} />
                        </div>
                        <span className={`font-mono text-[11px] w-16 text-right ${tc}`}>{fmtSci(frac as number)}</span>
                      </div>
                    ) : null
                  )}
                  <div className="flex items-center justify-between border-t border-border/40 pt-2 text-xs">
                    <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">Total Σ(C_i/DAC_i)</span>
                    <span className={`font-mono font-bold text-base ${totalFraction >= 1 ? "text-red-400" : totalFraction >= 0.1 ? "text-yellow-400" : "text-primary"}`}>{fmtSci(totalFraction)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Respirator */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">3</span>
                <ShieldCheck className="w-4 h-4 text-primary" />
                Respiratory Protection (APF)
              </h2>

              {totalFraction > 0 && (
                <div className="bg-background/40 rounded-xl p-3 border border-border text-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">Minimum required APF</span>
                    <span className={`font-mono font-bold text-lg ${totalFraction > 10000 ? "text-red-400" : totalFraction > 1000 ? "text-red-400" : totalFraction > 1 ? "text-yellow-400" : "text-primary"}`}>
                      {totalFraction < 1 ? "< 1" : `≥ ${Math.ceil(totalFraction).toLocaleString()}`}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-[10px]">Min APF = total Σ(C_i/DAC_i) = {fmtSci(totalFraction)}. Select a respirator whose APF ≥ this value.</p>
                  {recResp && (
                    <div className="p-2 rounded-lg bg-primary/5 border border-primary/20 text-[10px]">
                      <span className="text-primary font-bold">Recommended: </span>
                      <span className="text-foreground">{recResp.name} (APF {recResp.apf.toLocaleString()})</span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Respirator in Use</label>
                <div className="relative">
                  <select value={respiratorId} onChange={e => setRespiratorId(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground appearance-none pr-8">
                    <optgroup label="── No Protection">
                      <option value="none">No Respirator (APF = 1)</option>
                    </optgroup>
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
                    <optgroup label="── Supplied Air / SCBA — All Contaminants incl. vapors &amp; HTO">
                      <option value="sar-pd">SAR — Pressure Demand, Full-Face (APF 1,000)</option>
                      <option value="sar-cf">SAR — Continuous Flow, Full-Face/Hood (APF 1,000)</option>
                      <option value="scba">SCBA — Pressure Demand, Open Circuit (APF 10,000)</option>
                      <option value="sar-scba">SAR + SCBA Combo — Escape Provision (APF 10,000)</option>
                    </optgroup>
                  </select>
                  <ChevronDown className="absolute right-2.5 top-3 w-4 h-4 text-muted-foreground pointer-events-none" />
                </div>

                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-bold ${respiratorAdequate ? "bg-primary/10 border-primary/30 text-primary" : "bg-red-500/10 border-red-500/30 text-red-400"}`}>APF = {respirator.apf.toLocaleString()}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">{respirator.filterType}</span>
                  {respirator.alphaOk && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-400">α OK</span>}
                  {respirator.htoOk   && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">HTO OK</span>}
                  {!respirator.htoOk && respiratorId !== "none" && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-red-400">No HTO</span>}
                </div>
                <p className="text-[10px] leading-relaxed text-muted-foreground">{respirator.notes}</p>
              </div>

              {respWarnings.map((w, i) => (
                <div key={i} className={`flex items-start gap-2 p-2.5 rounded-lg text-xs border ${w.level === "error" ? "bg-red-500/10 border-red-500/30" : "bg-yellow-500/10 border-yellow-500/20"}`}>
                  <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${w.level === "error" ? "text-red-400" : "text-yellow-400"}`} />
                  <p className={w.level === "error" ? "text-red-300" : "text-yellow-300"}>{w.msg}</p>
                </div>
              ))}

              {totalFraction > 0 && respiratorId !== "none" && (
                <div className="bg-background/40 rounded-xl p-3 border border-border text-xs space-y-1">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide">APF Adjustment</p>
                  <div className="flex justify-between"><span className="text-muted-foreground">Unprotected Σ(C/DAC)</span><span className="font-mono">{fmtSci(totalFraction)}</span></div>
                  <div className="flex justify-center text-[10px] text-muted-foreground/40">─── ÷ APF ({apf.toLocaleString()}) ───</div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Effective fraction (facepiece)</span><span className={`font-mono font-bold ${effectiveFraction >= 1 ? "text-red-400" : "text-primary"}`}>{fmtSci(effectiveFraction)}</span></div>
                </div>
              )}
            </div>

            {/* Step 4: Workers */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">4</span>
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
                      <span className="absolute right-2.5 top-2.5 text-[10px] text-muted-foreground">hrs</span>
                    </div>
                    {workers.length > 1 && (
                      <button onClick={() => removeWorker(w.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ────────── RIGHT ────────── */}
          <div className="space-y-5">

            {/* Total DAC fraction */}
            <div className={`rounded-2xl border p-5 space-y-4 ${alertBg}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Total DAC Fraction — Σ(C_i / DAC_i)</p>
                  <p className="text-5xl font-display font-bold">{totalFraction > 0 ? fmtSci(totalFraction) : "—"}</p>
                  <p className="text-xs text-muted-foreground mt-1">{nuclideRows.length} isotope{nuclideRows.length !== 1 ? "s" : ""} · 10 CFR 835.209(c)</p>
                </div>
                <div className="shrink-0">
                  {isAirborneRA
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
                  <div className="flex justify-between text-[10px] font-mono text-muted-foreground"><span>0</span><span>0.1 DAC</span><span>0.5</span><span>1.0 DAC</span></div>
                </div>
              )}
              {respiratorId !== "none" && totalFraction > 0 && (
                <div className={`rounded-xl p-3 border text-xs ${respiratorAdequate ? "bg-primary/5 border-primary/20" : "bg-red-500/10 border-red-500/30"}`}>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Effective fraction ({respirator.shortName} APF {apf.toLocaleString()})</span>
                    <span className={`font-mono font-bold ${respiratorAdequate ? "text-primary" : "text-red-400"}`}>{fmtSci(effectiveFraction)}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">{fmtSci(totalFraction)} ÷ {apf.toLocaleString()} {respiratorAdequate ? "✓ within limit" : "✗ EXCEEDS limit"}</p>
                </div>
              )}
            </div>

            {/* Per-nuclide breakdown */}
            {rowCalcs.some(r => r.fraction > 0) && (
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold">Individual Fractions</h3>
                <div className="space-y-2">
                  {rowCalcs.filter(r => r.fraction > 0).map(({ row, nuclide, fraction }) => (
                    <div key={row.id}>
                      <div className="flex items-center gap-2 text-xs mb-0.5">
                        <span className={`font-mono font-bold w-12 shrink-0 ${TYPE_COLOR[nuclide.type]}`}>{nuclide.symbol}</span>
                        <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${nuclide.type === "alpha" ? "bg-red-400" : nuclide.type === "beta" ? "bg-yellow-400" : "bg-cyan-400"}`}
                            style={{ width: `${totalFraction > 0 ? Math.min(fraction / totalFraction * 100, 100) : 0}%` }} />
                        </div>
                        <span className="font-mono w-16 text-right text-muted-foreground">{fmtSci(fraction)}</span>
                        <span className="font-mono w-14 text-right text-muted-foreground/60 text-[10px]">{totalFraction > 0 ? ((fraction / totalFraction) * 100).toFixed(1) : "0.0"}%</span>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-xs border-t border-border pt-2">
                    <span className="font-mono font-bold w-12 shrink-0 text-foreground">TOTAL</span>
                    <div className="flex-1" />
                    <span className={`font-mono font-bold w-16 text-right ${totalFraction >= 1 ? "text-red-400" : totalFraction >= 0.1 ? "text-yellow-400" : "text-primary"}`}>{fmtSci(totalFraction)}</span>
                    <span className="font-mono w-14 text-right text-foreground/60 text-[10px]">100%</span>
                  </div>
                </div>
              </div>
            )}

            {/* DAC-hours table */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold">DAC-Hours per Worker</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[9px]">Worker</th>
                      <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[9px]">Hrs</th>
                      <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[9px]">Unprotected DAC-hrs</th>
                      {respiratorId !== "none" && <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[9px]">Adj. DAC-hrs (APF {apf.toLocaleString()})</th>}
                      <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide text-[9px]">% ALI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workerResults.map(w => (
                      <tr key={w.id} className="border-b border-border/30">
                        <td className="py-2 text-foreground font-medium">{w.name}</td>
                        <td className="py-2 text-right font-mono text-muted-foreground">{w.hrs.toFixed(2)}</td>
                        <td className="py-2 text-right font-mono">{fmtDACh(w.dach)}</td>
                        {respiratorId !== "none" && <td className={`py-2 text-right font-mono font-bold ${respiratorAdequate ? "text-primary" : "text-red-400"}`}>{fmtDACh(w.dachAdj)}</td>}
                        <td className="py-2 text-right font-mono text-muted-foreground">{(respiratorId !== "none" ? w.pctALIAdj : w.pctALI).toFixed(3)}%</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border">
                      <td className="pt-2 text-foreground font-bold text-xs" colSpan={2}>COLLECTIVE</td>
                      <td className="pt-2 text-right font-mono">{fmtDACh(collectiveDach)}</td>
                      {respiratorId !== "none" && <td className="pt-2 text-right font-mono text-primary font-bold">{fmtDACh(collectiveDachAdj)}</td>}
                      <td className="pt-2 text-right font-mono text-muted-foreground">{(((respiratorId !== "none" ? collectiveDachAdj : collectiveDach) / ANNUAL_LIMIT_DACH) * 100).toFixed(3)}%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Summary tiles */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Max Unprotected DAC-hrs", value: fmtDACh(maxDach), color: maxDach >= ACTION_LEVEL_DACH ? "text-red-400" : "text-foreground", sub: "without respirator" },
                { label: respiratorId !== "none" ? `Adj. DAC-hrs (APF ${apf.toLocaleString()})` : "Collective DAC-hrs", value: respiratorId !== "none" ? fmtDACh(Math.max(...workerResults.map(w => w.dachAdj), 0)) : fmtDACh(collectiveDach), color: "text-primary", sub: respiratorId !== "none" ? respirator.shortName : `${workers.length} workers total` },
                { label: "% ALI (unprotected)", value: `${((maxDach / ANNUAL_LIMIT_DACH) * 100).toFixed(3)}%`, color: "text-foreground", sub: "2,000 DAC-hrs = 1 ALI" },
                { label: "Airborne RA Area?", value: totalFraction > 0 ? (isAirborneRA ? "YES" : "No") : "—", color: isAirborneRA ? "text-red-400" : "text-primary", sub: "≥ 0.1 DAC triggers posting" },
              ].map(s => (
                <div key={s.label} className="bg-card border border-border rounded-xl p-3">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{s.label}</p>
                  <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-[10px] text-muted-foreground">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Regulatory interpretation */}
            <div className="bg-card border border-border rounded-xl p-4 space-y-2 text-xs">
              <p className="font-bold">Regulatory Interpretation</p>
              {[
                { test: isAirborneRA,     bad: true,  label: "10 CFR 835.603(d) — Airborne Radioactivity Area", msg: "≥ 0.1 DAC. POSTING REQUIRED. Entry requires dosimetry and air monitoring. Respiratory protection evaluation mandatory per 10 CFR 835.702." },
                { test: isWeeklyTrigger,  bad: true,  label: "10 CFR 835.603(d) — Weekly DAC-hour threshold",    msg: "≥ 12 DAC-hours achievable in a working week. Airborne Radioactivity Area posting required." },
                { test: isInvestigation,  bad: true,  label: "ALARA Investigation Level",                         msg: "Individual DAC-hours ≥ 40. Supervisor notification and ALARA review recommended (facility-specific threshold)." },
                { test: isAction,         bad: true,  label: "ALARA Action Level",                                 msg: "Individual DAC-hours ≥ 100. Immediate ALARA review and dose reduction controls required." },
                { test: !isAirborneRA && !isWeeklyTrigger && !isInvestigation, bad: false, label: "Below all posting thresholds", msg: "Continue routine air monitoring and ALARA practices." },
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
            <button onClick={() => window.print()} className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-3 py-2 rounded-lg font-bold hover:bg-primary/90">
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
          </div>

          <div className="border border-border rounded-xl overflow-hidden text-xs">
            {/* Header info */}
            <div className="bg-muted/30 px-4 py-3 border-b border-border grid grid-cols-2 gap-x-8 gap-y-1">
              <div className="col-span-2 text-sm font-bold mb-1">AIRBORNE RADIOACTIVITY MONITORING REPORT — DAC-HOUR RECORD (10 CFR 835.209(c) Mixed)</div>
              {[
                ["Facility / Project", facility || "—"], ["Survey Location", location || "—"],
                ["Survey Date", surveyDate], ["HP / Sampler", samplerName || "—"],
                ["Sample Duration", sampleDuration ? `${sampleDuration} min` : "—"],
                ["Flow Rate", flowRate ? `${flowRate} L/min` : "—"],
                ["Number of Isotopes", `${nuclideRows.length}`],
                ["Total Σ(C_i/DAC_i)", totalFraction > 0 ? fmtSci(totalFraction) : "—"],
                ["Airborne RA Area?", isAirborneRA ? "YES — POSTING REQUIRED (≥ 0.1 DAC)" : "No (< 0.1 DAC)"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-muted-foreground w-44 shrink-0">{k}:</span>
                  <span className={`font-medium ${k === "Airborne RA Area?" && isAirborneRA ? "text-red-400 font-bold" : "text-foreground"}`}>{v}</span>
                </div>
              ))}
            </div>

            {/* Nuclide table in report */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold mb-2">Nuclide Measurements</div>
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border">
                    {["Isotope","Type","Concentration","Unit","10 CFR 835 DAC (μCi/mL)","C_i / DAC_i","% of Total"].map(h => (
                      <th key={h} className="text-left font-mono text-muted-foreground pb-1.5 pr-3 uppercase tracking-wide text-[9px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rowCalcs.map(({ row, nuclide, fraction }) => (
                    <tr key={row.id} className="border-b border-border/30">
                      <td className="py-1.5 pr-3 font-bold text-foreground">{nuclide.symbol}</td>
                      <td className={`py-1.5 pr-3 font-mono uppercase ${TYPE_COLOR[nuclide.type]}`}>{nuclide.type}</td>
                      <td className="py-1.5 pr-3 font-mono">{row.concInput || "—"}</td>
                      <td className="py-1.5 pr-3 font-mono text-muted-foreground">{row.concUnit === "uCi/mL" ? "μCi/mL" : row.concUnit === "Bq/m3" ? "Bq/m³" : "dpm/mL"}</td>
                      <td className="py-1.5 pr-3 font-mono text-muted-foreground">{fmtSci(nuclide.dac)}</td>
                      <td className="py-1.5 pr-3 font-mono font-bold text-foreground">{row.concInput ? fmtSci(fraction) : "—"}</td>
                      <td className="py-1.5 font-mono text-muted-foreground">{totalFraction > 0 && row.concInput ? `${((fraction / totalFraction) * 100).toFixed(1)}%` : "—"}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-bold">
                    <td className="pt-2 text-foreground" colSpan={5}>TOTAL Σ(C_i/DAC_i)</td>
                    <td className="pt-2 font-mono text-foreground">{fmtSci(totalFraction)}</td>
                    <td className="pt-2 font-mono text-foreground">100%</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Respirator */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold mb-2">Respiratory Protection</div>
              <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-[11px]">
                {[
                  ["Respirator Type", respirator.name],
                  ["APF", apf.toLocaleString()],
                  ["Filter / Air Supply", respirator.filterType],
                  ["Min. Required APF", totalFraction > 0 ? (totalFraction < 1 ? "< 1 (none required)" : `${Math.ceil(totalFraction).toLocaleString()}`) : "—"],
                  ["Respirator Adequate?", totalFraction === 0 ? "—" : respiratorAdequate ? "YES" : "NO — INADEQUATE"],
                  ["Effective Σ(C/DAC) inside facepiece", respiratorId !== "none" && totalFraction > 0 ? fmtSci(effectiveFraction) : "N/A"],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="text-muted-foreground w-52 shrink-0">{k}:</span>
                    <span className={`font-medium ${k === "Respirator Adequate?" && !respiratorAdequate && totalFraction > 0 ? "text-red-400 font-bold" : "text-foreground"}`}>{v}</span>
                  </div>
                ))}
              </div>
              {respWarnings.map((w, i) => (
                <p key={i} className={`text-[10px] font-bold mt-1 ${w.level === "error" ? "text-red-400" : "text-yellow-400"}`}>⚠ {w.msg}</p>
              ))}
            </div>

            {/* Worker DAC-hours in report */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold mb-2">DAC-Hour Calculations (per worker)</div>
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border">
                    {["Worker / Badge ID","Time (hrs)","Unprotected DAC-hrs", respiratorId !== "none" ? `Adj. DAC-hrs (APF ${apf})` : null,"% ALI","Status"].filter(Boolean).map(h => (
                      <th key={h!} className="text-left font-mono text-muted-foreground pb-1.5 pr-4 uppercase tracking-wide text-[9px]">{h}</th>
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
                      <td className="py-1.5 font-mono font-bold">{
                        (respiratorId !== "none" ? w.dachAdj : w.dach) >= ACTION_LEVEL_DACH ? "ACTION LEVEL"
                        : (respiratorId !== "none" ? w.dachAdj : w.dach) >= INVESTIGATION_DACH ? "INVESTIGATION"
                        : (respiratorId !== "none" ? w.dachAdj : w.dach) >= AIRBORNE_RA_THRESHOLD_DACH ? "MONITOR"
                        : "Below threshold"
                      }</td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-bold">
                    <td className="pt-2" colSpan={2}>COLLECTIVE ({workers.length} workers)</td>
                    <td className="pt-2 font-mono">{fmtDACh(collectiveDach)}</td>
                    {respiratorId !== "none" && <td className="pt-2 font-mono">{fmtDACh(collectiveDachAdj)}</td>}
                    <td className="pt-2 font-mono">{(((respiratorId !== "none" ? collectiveDachAdj : collectiveDach) / ANNUAL_LIMIT_DACH) * 100).toFixed(4)}%</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Regulatory basis */}
            <div className="px-4 py-3 border-b border-border text-[11px] space-y-0.5 text-muted-foreground">
              <div className="font-bold text-foreground mb-1">Regulatory Basis</div>
              <p>• Mixed airborne DAC = Σ(C_i/DAC_i) per 10 CFR 835.209(c) | DAC values from 10 CFR 835 Appendix A</p>
              <p>• Airborne RA Area posting: ≥ 0.1 DAC or ≥ 12 DAC-hrs/wk (10 CFR 835.603(d))</p>
              <p>• Respirator APF per 10 CFR 835.702, DOE-STD-1098-2008, 29 CFR 1910.134 Table 1</p>
              <p>• Effective dose credit = Σ(C/DAC)/APF × t | Annual Limit on Intake = 2,000 DAC-hours (10 CFR 835.2)</p>
              <p>• Note: Verify all DAC values against current 10 CFR 835 Appendix A and facility Radiation Control Manual</p>
            </div>

            {/* Signatures */}
            <div className="px-4 py-3 grid grid-cols-3 gap-6 text-[11px]">
              {["HP Surveyor Signature / Date","HP Supervisor Review / Date","RCO Approval / Date"].map(label => (
                <div key={label} className="space-y-4">
                  <p className="text-muted-foreground">{label}:</p>
                  <div className="border-b border-border pt-6" />
                </div>
              ))}
            </div>
          </div>

          <p className="text-[10px] text-muted-foreground">
            Generated by Kojie AI — Nuclear Decommissioning Tools · kojie.works · {new Date().toLocaleDateString()}<br />
            Calculation aid only. All results must be verified by a qualified Radiation Protection professional.
          </p>
        </div>

        {/* APF reference table */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Info className="w-4 h-4 text-primary" /> Respirator APF Reference — 10 CFR 835.702 / DOE-STD-1098-2008
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border">
                  {["Respirator","APF","Filter / Supply","α OK","HTO OK","Typical Use"].map(h => (
                    <th key={h} className="text-left font-mono text-muted-foreground pb-2 pr-4 uppercase tracking-wide text-[9px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {RESPIRATORS.map(r => (
                  <tr key={r.id} className={`border-b border-border/30 ${r.id === respiratorId ? "bg-primary/5" : ""}`}>
                    <td className="py-1.5 pr-4 font-medium">{r.shortName}</td>
                    <td className="py-1.5 pr-4 font-mono font-bold">{r.apf.toLocaleString()}</td>
                    <td className="py-1.5 pr-4 text-muted-foreground">{r.filterType}</td>
                    <td className={`py-1.5 pr-4 font-bold ${r.alphaOk ? "text-green-400" : "text-red-400"}`}>{r.alphaOk ? "Yes" : "No"}</td>
                    <td className={`py-1.5 pr-4 font-bold ${r.htoOk ? "text-blue-400" : "text-red-400"}`}>{r.htoOk ? "Yes" : "No"}</td>
                    <td className="py-1.5 text-muted-foreground text-[10px] leading-tight">
                      {r.id === "none"        && "C/DAC < 0.1 (below ARA threshold)"}
                      {r.id === "hf-apr-hepa" && "C/DAC 0.1–10, mixed gamma/beta particulates"}
                      {r.id === "ff-apr-hepa" && "C/DAC 0.1–50, alpha particulates (standard D&D)"}
                      {r.id === "ff-apr-combo"&& "Radioiodine operations (I-129, I-131)"}
                      {r.id === "papr-hood"   && "Facial hair / fit-test not feasible, C/DAC ≤ 25"}
                      {r.id === "papr-hf"     && "Extended wear comfort, C/DAC ≤ 50"}
                      {r.id === "papr-ff"     && "Elevated alpha, C/DAC ≤ 1,000"}
                      {r.id === "sar-pd"      && "H-3 HTO, high alpha, all vapors, C/DAC ≤ 1,000"}
                      {r.id === "sar-cf"      && "H-3 HTO, vapors, C/DAC ≤ 1,000"}
                      {r.id === "scba"        && "Emergency, no airline, IDLH, C/DAC ≤ 10,000"}
                      {r.id === "sar-scba"    && "Confined space, airline failure risk"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-muted-foreground">APF credit requires a written respiratory protection program, medical clearance, and annual fit-testing (tight-fitting facepieces). Loose-fitting hood/helmet PAPRs do not require fit-testing per 29 CFR 1910.134.</p>
        </div>
      </div>
    </div>
  );
}
