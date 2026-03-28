/**
 * DAC Calculator — Derived Air Concentration
 *
 * Calculates individual and collective DAC-hours for airborne radioactivity
 * monitoring per DOE Order 10 CFR 835 (Occupational Radiation Protection)
 * and 10 CFR 835 Appendix A DAC values.
 *
 * DAC-hours = (measured conc / DAC) × time (hours)
 * Limit: 2000 DAC-hours = 1 ALI (Annual Limit on Intake)
 * Action level: ≥ 0.1 DAC or ≥ 12 DAC-hours/week → Airborne Radioactivity Area
 *
 * Respirator APFs per 10 CFR 835.702 / DOE-STD-1098-2008 / 29 CFR 1910.134
 * Effective DAC-fraction (with respirator) = C / (DAC × APF)
 */
import { useState, useRef } from "react";
import {
  Wind, Plus, Trash2, AlertTriangle, CheckCircle2,
  ChevronDown, FileText, Printer, Info, ShieldCheck,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

// ── 10 CFR 835 Appendix A DAC values (μCi/mL) ───────────────────────────────
interface Nuclide {
  symbol: string;
  name: string;
  dac: number;
  halfLife: string;
  form: string;
  type: "alpha" | "beta" | "gamma" | "multiple";
  notes: string;
}

const NUCLIDES: Nuclide[] = [
  { symbol: "H-3",    name: "Tritium (HTO)",           dac: 2e-5,   halfLife: "12.3 yr",      form: "Water vapor (HTO)",      type: "beta",  notes: "HTO (tritiated water vapor) — most restrictive H-3 form. CRITICAL: APRs DO NOT protect against HTO — HTO vapor diffuses through HEPA filters and is absorbed through skin. Only SAR or SCBA provide protection. 10 CFR 835 App. A." },
  { symbol: "H-3g",   name: "Tritium (gas)",            dac: 2e-3,   halfLife: "12.3 yr",      form: "Elemental gas (HT)",     type: "beta",  notes: "Elemental tritium gas — less restrictive than HTO. APRs also ineffective for HT gas. Use HTO value if form is uncertain." },
  { symbol: "C-14",   name: "Carbon-14 (CO₂)",          dac: 9e-6,   halfLife: "5,730 yr",     form: "CO₂ gas",                type: "beta",  notes: "C-14 as CO₂. Labs using C-14 labeled compounds may have higher effective DAC due to organic forms." },
  { symbol: "Fe-55",  name: "Iron-55",                  dac: 3e-6,   halfLife: "2.73 yr",      form: "Class F (soluble)",      type: "gamma", notes: "Low-energy X-ray (5.9 keV). High DAC — X-rays absorbed before reaching critical organ. Common reactor activation product." },
  { symbol: "Mn-54",  name: "Manganese-54",             dac: 3e-8,   halfLife: "312 days",     form: "Class W",                type: "gamma", notes: "Gamma emitter (834 keV). Activation product from stainless steel. Class W is most restrictive." },
  { symbol: "Co-60",  name: "Cobalt-60",                dac: 3e-8,   halfLife: "5.27 yr",      form: "Class W",                type: "gamma", notes: "High-energy gamma (1.17 + 1.33 MeV). Very common in reactor decommissioning. Class W most restrictive." },
  { symbol: "Ni-63",  name: "Nickel-63",                dac: 9e-8,   halfLife: "101 yr",       form: "Class F (soluble)",      type: "beta",  notes: "Low-energy beta (66 keV). Activation product in reactor steel. Class F most restrictive." },
  { symbol: "Sr-90",  name: "Strontium-90 (+Y-90)",     dac: 3e-9,   halfLife: "28.8 yr",      form: "Class Y",                type: "beta",  notes: "Bone-seeking beta emitter. Y-90 daughter in equilibrium adds to dose. Very low DAC — strict respiratory protection required." },
  { symbol: "Nb-94",  name: "Niobium-94",               dac: 2e-9,   halfLife: "20,300 yr",    form: "Class W",                type: "gamma", notes: "Long-lived gamma emitter. Common activation product in reactor components. Very low DAC." },
  { symbol: "Tc-99",  name: "Technetium-99",            dac: 3e-8,   halfLife: "211,000 yr",   form: "Class F (pertechnetate)",type: "beta",  notes: "Beta emitter. As pertechnetate (TcO₄⁻) it is Class F. Verify chemical form." },
  { symbol: "I-129",  name: "Iodine-129",               dac: 1e-10,  halfLife: "15.7 Myr",     form: "Elemental vapor",        type: "beta",  notes: "Thyroid dose pathway dominates. Extremely low DAC. HEPA alone inadequate — requires HEPA + TEDA charcoal cartridge or supplied air. Dedicated thyroid bioassay required." },
  { symbol: "I-131",  name: "Iodine-131",               dac: 9e-10,  halfLife: "8.02 days",    form: "Elemental vapor",        type: "gamma", notes: "Short-lived thyroid dose. HEPA + charcoal cartridge required for APR protection. Decay-in-storage often practical." },
  { symbol: "Cs-137", name: "Cesium-137 (+Ba-137m)",    dac: 6e-8,   halfLife: "30.2 yr",      form: "Class F",                type: "gamma", notes: "Gamma emitter (661 keV). Class F (soluble Cs compounds) most restrictive. Common in nuclear facilities." },
  { symbol: "Ra-226", name: "Radium-226",               dac: 3e-11,  halfLife: "1,600 yr",     form: "Class W",                type: "alpha", notes: "Alpha emitter with Rn-222 progeny. Radon gas adds additional dose in enclosed spaces. HEPA required." },
  { symbol: "Th-230", name: "Thorium-230",              dac: 4e-13,  halfLife: "75,400 yr",    form: "Class Y",                type: "alpha", notes: "Alpha emitter from uranium decay chain. Class Y — extremely low DAC. HEPA or supplied air required." },
  { symbol: "Th-232", name: "Thorium-232",              dac: 4e-13,  halfLife: "14 Gyr",       form: "Class Y",                type: "alpha", notes: "Alpha emitter. Extremely low DAC. Full decay chain in equilibrium multiplies dose significantly." },
  { symbol: "U-234",  name: "Uranium-234 (soluble)",    dac: 3e-11,  halfLife: "246,000 yr",   form: "Class D (soluble)",      type: "alpha", notes: "Soluble uranium. Kidney toxicity and radiation both critical. HEPA required." },
  { symbol: "U-235",  name: "Uranium-235 (soluble)",    dac: 3e-11,  halfLife: "704 Myr",      form: "Class D (soluble)",      type: "alpha", notes: "LEU/HEU facilities. Check enrichment-specific DAC from facility RCM." },
  { symbol: "U-238",  name: "Uranium-238 (soluble)",    dac: 3e-11,  halfLife: "4.47 Gyr",     form: "Class D (soluble)",      type: "alpha", notes: "Natural and depleted uranium. DU machining requires HEPA filtration and full-face respirator minimum." },
  { symbol: "Pu-238", name: "Plutonium-238",            dac: 2e-12,  halfLife: "87.7 yr",      form: "Class W (oxide)",        type: "alpha", notes: "Alpha emitter. One of the most hazardous by inhalation. Lung dose dominates. Full-face APR minimum; SAR/SCBA at elevated concentrations." },
  { symbol: "Pu-239", name: "Plutonium-239",            dac: 2e-12,  halfLife: "24,110 yr",    form: "Class W (oxide)",        type: "alpha", notes: "Alpha emitter. Any detectable surface contamination is significant. Full-face minimum; gloveboxes for handling." },
  { symbol: "Pu-240", name: "Plutonium-240",            dac: 2e-12,  halfLife: "6,563 yr",     form: "Class W (oxide)",        type: "alpha", notes: "Alpha emitter co-present with Pu-239. Cannot be distinguished by standard field instruments — use alpha spec." },
  { symbol: "Pu-241", name: "Plutonium-241",            dac: 8e-11,  halfLife: "14.35 yr",     form: "Class W",                type: "beta",  notes: "Beta emitter (decays to Am-241). Am-241 in-growth must be tracked. HEPA effective for particulate forms." },
  { symbol: "Am-241", name: "Americium-241",            dac: 9e-12,  halfLife: "432 yr",       form: "Class W",                type: "alpha", notes: "Alpha emitter (+ 59.5 keV gamma). Decay product of Pu-241. Extremely low DAC. Am-241 hotspot resuspension during remediation is critical airborne hazard." },
  { symbol: "Cm-244", name: "Curium-244",               dac: 3e-13,  halfLife: "18.1 yr",      form: "Class W",                type: "alpha", notes: "Very high specific activity alpha emitter. Extremely low DAC. Strict containment and supplied air typically required." },
  { symbol: "Eu-152", name: "Europium-152",             dac: 4e-8,   halfLife: "13.5 yr",      form: "Class W",                type: "gamma", notes: "Gamma emitter. Activation product from concrete and structural steel. HPGe required for air filter analysis." },
  { symbol: "Eu-154", name: "Europium-154",             dac: 4e-8,   halfLife: "8.59 yr",      form: "Class W",                type: "gamma", notes: "Gamma emitter (harder spectrum than Eu-152). Common in reactor decommissioning." },
];

// ── Respirator Assigned Protection Factors (APF) ─────────────────────────────
// Source: 10 CFR 835.702, DOE-STD-1098-2008 (Radiological Control), 29 CFR 1910.134 Table 1
// APF = the minimum expected workplace level of protection provided by a properly functioning
//       respirator to each employee when used as part of an effective respiratory protection program.
// Effective DAC-fraction with respirator = C / (DAC × APF)
interface Respirator {
  id: string;
  name: string;
  shortName: string;
  apf: number;
  filterType: string;
  alphaOk: boolean;   // effective for alpha-emitting particulates (requires HEPA)
  vaporOk: boolean;   // effective for gas/vapor contaminants
  htoOk: boolean;     // specifically: protects against H-3 HTO vapor
  notes: string;
  warning?: string;
}

const RESPIRATORS: Respirator[] = [
  {
    id: "none",
    name: "No Respirator",
    shortName: "None",
    apf: 1,
    filterType: "—",
    alphaOk: false, vaporOk: false, htoOk: false,
    notes: "Worker breathes unfiltered ambient air. Only acceptable when C/DAC < 0.1 (below Airborne Radioactivity Area posting threshold).",
  },
  {
    id: "hf-apr-hepa",
    name: "Half-Face APR — HEPA Cartridge",
    shortName: "Half-Face APR",
    apf: 10,
    filterType: "HEPA P100",
    alphaOk: true, vaporOk: false, htoOk: false,
    notes: "Tight-fitting half-face air-purifying respirator with HEPA (P100) cartridge. APF = 10. Fit-test required. Effective for particulates including alpha-emitting aerosols. NOT effective for gases or vapors — H-3 HTO, radioiodine, and volatile Tc species will penetrate.",
    warning: "HEPA only — not effective for vapors (H-3 HTO, iodine, radioactive gases).",
  },
  {
    id: "ff-apr-hepa",
    name: "Full-Face APR — HEPA Cartridge",
    shortName: "Full-Face APR",
    apf: 50,
    filterType: "HEPA P100",
    alphaOk: true, vaporOk: false, htoOk: false,
    notes: "Tight-fitting full-face air-purifying respirator with HEPA (P100) cartridge. APF = 50. Full-face provides integrated eye protection and higher protection factor than half-face. Fit-test required. Minimum standard for airborne alpha emitters (Pu, Am, U) in D&D operations. NOT effective for vapors.",
    warning: "HEPA only — not effective for vapors (H-3 HTO, iodine). For alpha particulates this is the standard field unit.",
  },
  {
    id: "ff-apr-combo",
    name: "Full-Face APR — HEPA + Charcoal/Iodine Cartridge",
    shortName: "Full-Face APR (HEPA+I₂)",
    apf: 50,
    filterType: "HEPA + TEDA charcoal",
    alphaOk: true, vaporOk: true, htoOk: false,
    notes: "Full-face APR with HEPA + TEDA (triethylenediamine) impregnated activated charcoal combination cartridge. APF = 50. Required for radioiodine operations (I-129, I-131) where both particulate and vapor/gas iodine forms are present. NOT effective for H-3 HTO.",
    warning: "Not effective for H-3 HTO vapor. For radioiodine work this is the minimum required APR.",
  },
  {
    id: "papr-hood",
    name: "PAPR — Loose-Fitting Hood / Helmet",
    shortName: "PAPR Hood",
    apf: 25,
    filterType: "HEPA (powered)",
    alphaOk: true, vaporOk: false, htoOk: false,
    notes: "Powered Air-Purifying Respirator with loose-fitting hood or helmet facepiece. APF = 25. No fit-test required — suitable for workers with facial hair, beards, glasses, or medical contraindications to tight-fitting facepieces. HEPA filter effective for alpha particulates. NOT effective for vapors.",
    warning: "Lower APF (25) than tight-fitting PAPR. No fit-test required. Not effective for vapors.",
  },
  {
    id: "papr-hf",
    name: "PAPR — Tight-Fitting Half-Face",
    shortName: "PAPR Half-Face",
    apf: 50,
    filterType: "HEPA (powered)",
    alphaOk: true, vaporOk: false, htoOk: false,
    notes: "PAPR with tight-fitting half-face facepiece. APF = 50. Fit-test required. Continuous blower provides positive pressure, improving comfort for extended wear. HEPA effective for alpha particulates.",
  },
  {
    id: "papr-ff",
    name: "PAPR — Tight-Fitting Full-Face",
    shortName: "PAPR Full-Face",
    apf: 1000,
    filterType: "HEPA (powered)",
    alphaOk: true, vaporOk: false, htoOk: false,
    notes: "PAPR with tight-fitting full-face facepiece. APF = 1,000. High protection for elevated alpha emitter concentrations in D&D remediation. Fit-test required. Battery and blower status must be monitored — positive pressure fails to zero protection on blower failure.",
  },
  {
    id: "sar-pd",
    name: "SAR — Pressure Demand, Full-Face",
    shortName: "SAR Pressure Demand",
    apf: 1000,
    filterType: "Supplied breathing air",
    alphaOk: true, vaporOk: true, htoOk: true,
    notes: "Supplied Air Respirator, pressure-demand mode, full-face. APF = 1,000. Positive pressure maintained in facepiece — no inward leakage on inhalation. Effective for ALL contaminant types including H-3 HTO vapor, radioiodine, alpha particulates. Standard for DOE nuclear operations with elevated airborne contamination. Requires OSHA Grade D breathing air supply.",
  },
  {
    id: "sar-cf",
    name: "SAR — Continuous Flow, Full-Face / Hood",
    shortName: "SAR Continuous Flow",
    apf: 1000,
    filterType: "Supplied breathing air",
    alphaOk: true, vaporOk: true, htoOk: true,
    notes: "Supplied Air Respirator, continuous flow mode, full-face or hood. APF = 1,000. Continuous positive pressure provides protection against all contaminant types. Higher air consumption than pressure demand. Requires OSHA Grade D breathing air via airline; limits mobility. Effective for H-3 HTO.",
  },
  {
    id: "scba",
    name: "SCBA — Pressure Demand, Open Circuit",
    shortName: "SCBA",
    apf: 10000,
    filterType: "Self-contained (SCBA)",
    alphaOk: true, vaporOk: true, htoOk: true,
    notes: "Self-Contained Breathing Apparatus, open-circuit pressure-demand. APF = 10,000. Maximum respiratory protection. No external airline required — enables work in immediately dangerous to life or health (IDLH) atmospheres. Limited by cylinder duration (~30-60 min). Required for emergency response or when SAR is not feasible. NFPA 1981 compliant. Effective for all contaminants.",
  },
  {
    id: "sar-scba",
    name: "Combination SAR / SCBA (Escape Provision)",
    shortName: "SAR + SCBA Combo",
    apf: 10000,
    filterType: "Supplied air + SCBA escape",
    alphaOk: true, vaporOk: true, htoOk: true,
    notes: "Combination supplied air respirator with auxiliary SCBA escape cylinder. APF = 10,000. Primary protection from airline; auxiliary SCBA provides egress if air supply fails. Required where a break in the airline could trap the worker in a contaminated area. Standard for confined space entry with airborne contamination.",
  },
];

// ── Regulatory thresholds ─────────────────────────────────────────────────────
const AIRBORNE_RA_THRESHOLD_DAC  = 0.1;
const AIRBORNE_RA_THRESHOLD_DACH = 12;
const ANNUAL_LIMIT_DACH          = 2000;
const ACTION_LEVEL_DACH          = 100;
const INVESTIGATION_DACH         = 40;

interface Worker {
  id: number;
  name: string;
  hoursInArea: string;
}

function fmtSci(v: number): string {
  if (v === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(v)));
  const mantissa = v / Math.pow(10, exp);
  if (exp === 0) return mantissa.toFixed(3);
  return `${mantissa.toFixed(2)}×10${exp < 0 ? "⁻" : ""}${String(Math.abs(exp)).split("").map(d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d]).join("")}`;
}

function fmtDACh(v: number): string {
  if (v < 0.001) return v.toExponential(2);
  if (v < 10)    return v.toFixed(3);
  if (v < 1000)  return v.toFixed(1);
  return v.toFixed(0);
}

export default function DacCalculator() {
  const [nuclideSymbol, setNuclideSymbol] = useState("Co-60");
  const [concInput, setConcInput]         = useState("");
  const [concUnit, setConcUnit]           = useState<"uCi/mL" | "Bq/m3" | "dpm/mL">("uCi/mL");
  const [respiratorId, setRespiratorId]   = useState("none");
  const [workers, setWorkers]             = useState<Worker[]>([
    { id: 1, name: "Worker 1", hoursInArea: "4" },
  ]);
  const [nextId, setNextId]       = useState(2);
  const [facility, setFacility]   = useState("");
  const [location, setLocation]   = useState("");
  const [surveyDate, setSurveyDate] = useState(new Date().toISOString().slice(0, 10));
  const [samplerName, setSamplerName] = useState("");
  const [sampleDuration, setSampleDuration] = useState("");
  const [flowRate, setFlowRate]   = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const reportRef                 = useRef<HTMLDivElement>(null);

  const nuclide    = NUCLIDES.find(n => n.symbol === nuclideSymbol)!;
  const respirator = RESPIRATORS.find(r => r.id === respiratorId)!;

  // Convert to μCi/mL
  const concUciMlCalc = (() => {
    const raw = parseFloat(concInput) || 0;
    if (raw <= 0) return 0;
    switch (concUnit) {
      case "uCi/mL": return raw;
      case "Bq/m3":  return raw / 3.7e10;
      case "dpm/mL": return raw / 2.22e6;
      default:        return raw;
    }
  })();

  const dacFraction         = nuclide.dac > 0 ? concUciMlCalc / nuclide.dac : 0;
  const apf                 = respirator.apf;
  const effectiveDacFraction = dacFraction / apf;
  const requiredMinAPF      = dacFraction > 0 ? dacFraction : 0;
  const respiratorAdequate  = dacFraction === 0 || apf >= dacFraction;

  // Respirator warnings
  const isHTO    = nuclideSymbol === "H-3";
  const isAlpha  = nuclide.type === "alpha";
  const isIodine = nuclideSymbol === "I-129" || nuclideSymbol === "I-131";

  const respWarnings: { level: "error" | "warn"; msg: string }[] = [];
  if (isHTO && !respirator.htoOk && respiratorId !== "none") {
    respWarnings.push({ level: "error", msg: "CRITICAL: Air-purifying respirators (APRs including HEPA and charcoal) DO NOT protect against H-3 HTO vapor. HTO diffuses through filter media and is absorbed transdermally. Only SAR (pressure demand or continuous flow) or SCBA provides adequate protection. Select a supplied-air or SCBA respirator. (DOE-STD-1098; 10 CFR 835.702)" });
  }
  if (isHTO && respiratorId === "none" && dacFraction > 0) {
    respWarnings.push({ level: "error", msg: "H-3 HTO requires supplied air or SCBA. No APR provides protection. Select SAR Pressure Demand, SAR Continuous Flow, SCBA, or Combination SAR/SCBA." });
  }
  if (isIodine && !respirator.vaporOk && respiratorId !== "none") {
    respWarnings.push({ level: "warn", msg: "Radioiodine operations require HEPA + TEDA-impregnated activated charcoal combination cartridge. HEPA-only filters will not capture elemental iodine vapor or methyl iodide. Select Full-Face APR (HEPA + Charcoal/Iodine) or a supplied-air respirator." });
  }
  if (!respiratorAdequate && respiratorId !== "none" && dacFraction > 0) {
    respWarnings.push({ level: "error", msg: `Selected respirator APF (${apf.toLocaleString()}) is less than the minimum required APF (${requiredMinAPF.toFixed(1)}). The effective concentration inside the facepiece will EXCEED 1 DAC. Worker will receive dose above the ALI rate. Select a higher-APF respirator.` });
  }
  if (isAlpha && respiratorId === "none" && dacFraction >= AIRBORNE_RA_THRESHOLD_DAC) {
    respWarnings.push({ level: "error", msg: "Alpha-emitting radionuclide at ≥ 0.1 DAC with no respiratory protection selected. Inhalation of alpha emitters is extremely hazardous. Respiratory protection is mandatory per 10 CFR 835.702." });
  }

  // Worker calculations — both unprotected and APF-adjusted
  const workerResults = workers.map(w => {
    const hrs       = parseFloat(w.hoursInArea) || 0;
    const dach      = dacFraction * hrs;
    const dachAdj   = effectiveDacFraction * hrs;   // with respirator
    const pctALI    = (dach / ANNUAL_LIMIT_DACH) * 100;
    const pctALIAdj = (dachAdj / ANNUAL_LIMIT_DACH) * 100;
    return { ...w, hrs, dach, dachAdj, pctALI, pctALIAdj };
  });

  const collectiveDach    = workerResults.reduce((s, w) => s + w.dach, 0);
  const collectiveDachAdj = workerResults.reduce((s, w) => s + w.dachAdj, 0);
  const maxDach           = Math.max(...workerResults.map(w => w.dach), 0);
  const maxDachAdj        = Math.max(...workerResults.map(w => w.dachAdj), 0);
  const totalHours        = workerResults.reduce((s, w) => s + w.hrs, 0);

  const isAirborneRA        = dacFraction >= AIRBORNE_RA_THRESHOLD_DAC;
  const isWeeklyTrigger     = workerResults.some(w => w.dach >= AIRBORNE_RA_THRESHOLD_DACH);
  const isInvestigation     = workerResults.some(w => w.dach >= INVESTIGATION_DACH);
  const isAction            = workerResults.some(w => w.dach >= ACTION_LEVEL_DACH);

  const addWorker    = () => { setWorkers(p => [...p, { id: nextId, name: `Worker ${nextId}`, hoursInArea: "1" }]); setNextId(n => n + 1); };
  const removeWorker = (id: number) => setWorkers(p => p.filter(w => w.id !== id));
  const updateWorker = (id: number, field: keyof Worker, value: string) =>
    setWorkers(p => p.map(w => w.id === id ? { ...w, [field]: value } : w));

  const typeColor = { alpha: "text-red-400", beta: "text-yellow-400", gamma: "text-cyan-400", multiple: "text-purple-400" };

  const alertLevel = maxDach >= ACTION_LEVEL_DACH ? "action"
    : maxDach >= INVESTIGATION_DACH ? "investigation"
    : isAirborneRA ? "airborne" : "ok";

  const alertBg = {
    action:       "bg-red-500/10 border-red-500/30",
    investigation:"bg-secondary/10 border-secondary/30",
    airborne:     "bg-yellow-500/10 border-yellow-500/30",
    ok:           "bg-primary/10 border-primary/30",
  }[alertLevel];

  // Recommended minimum respirator
  const recommendedResp = RESPIRATORS.filter(r => {
    if (r.id === "none") return false;
    if (isHTO && !r.htoOk) return false;
    if (isIodine && !r.vaporOk) return false;
    return r.apf >= requiredMinAPF;
  })[0] ?? RESPIRATORS[RESPIRATORS.length - 1];

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="DAC Calculator — Derived Air Concentration | Kojie AI"
        description="Calculate DAC-hours and collective dose for airborne radioactivity monitoring per 10 CFR 835. Includes respirator APF selection with adjusted DAC-hours and printable HP report."
        canonical={`${PLATFORM_URL}/dac-calculator`}
      />

      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Wind className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">DAC Calculator</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Individual and collective <strong className="text-foreground">DAC-hours</strong> with
            full <strong className="text-foreground">respirator APF adjustment</strong> per{" "}
            <strong className="text-foreground">10 CFR 835</strong> — effective DAC-hours = (C / DAC / APF) × time.
            Generates a printable RWP report.
          </p>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground pt-1">
            {["10 CFR 835.2 — DAC definition","10 CFR 835.209 — DAC-hours","10 CFR 835.603 — Airborne RA Area","10 CFR 835.702 — Respirator APFs","DOE-STD-1098-2008 — Rad Control","29 CFR 1910.134 — Respirator APF table"].map(t => (
              <span key={t} className="px-2 py-1 rounded bg-card border border-border">{t}</span>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">

          {/* ── LEFT ── */}
          <div className="space-y-5">

            {/* Step 1: Survey ID */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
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
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">HP / Sampler Name</label>
                  <input value={samplerName} onChange={e => setSamplerName(e.target.value)} placeholder="Radiation Surveyor"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Sample Duration (min)</label>
                  <input value={sampleDuration} onChange={e => setSampleDuration(e.target.value)} placeholder="e.g. 480" type="number" min="0"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Sampler Flow Rate (L/min)</label>
                  <input value={flowRate} onChange={e => setFlowRate(e.target.value)} placeholder="e.g. 2.0" type="number" min="0" step="0.1"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40" />
                </div>
              </div>
            </div>

            {/* Step 2: Nuclide & concentration */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">2</span>
                Radionuclide & Air Concentration
              </h2>
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Radionuclide</label>
                <div className="relative">
                  <select value={nuclideSymbol} onChange={e => setNuclideSymbol(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground appearance-none pr-8">
                    <optgroup label="── Common (Activation products)">
                      {["Fe-55","Mn-54","Co-60","Ni-63","Eu-152","Eu-154"].map(s => { const n = NUCLIDES.find(x => x.symbol === s)!; return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>; })}
                    </optgroup>
                    <optgroup label="── Fission / Medical products">
                      {["Sr-90","Nb-94","Tc-99","I-129","I-131","Cs-137"].map(s => { const n = NUCLIDES.find(x => x.symbol === s)!; return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>; })}
                    </optgroup>
                    <optgroup label="── Hydrogen / Carbon">
                      {["H-3","H-3g","C-14"].map(s => { const n = NUCLIDES.find(x => x.symbol === s)!; return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>; })}
                    </optgroup>
                    <optgroup label="── NORM / Radium / Thorium">
                      {["Ra-226","Th-230","Th-232"].map(s => { const n = NUCLIDES.find(x => x.symbol === s)!; return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>; })}
                    </optgroup>
                    <optgroup label="── Uranium">
                      {["U-234","U-235","U-238"].map(s => { const n = NUCLIDES.find(x => x.symbol === s)!; return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>; })}
                    </optgroup>
                    <optgroup label="── Transuranic (TRU)">
                      {["Pu-238","Pu-239","Pu-240","Pu-241","Am-241","Cm-244"].map(s => { const n = NUCLIDES.find(x => x.symbol === s)!; return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>; })}
                    </optgroup>
                  </select>
                  <ChevronDown className="absolute right-2.5 top-3 w-4 h-4 text-muted-foreground pointer-events-none" />
                </div>
                <div className="flex gap-2 mt-1 flex-wrap">
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border ${typeColor[nuclide.type]}`}>{nuclide.type.toUpperCase()} emitter</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">T½ {nuclide.halfLife}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">{nuclide.form}</span>
                </div>
                <button onClick={() => setShowNotes(v => !v)} className="flex items-center gap-1 text-[10px] text-primary/70 hover:text-primary mt-0.5">
                  <Info className="w-3 h-3" /> {showNotes ? "Hide" : "Show"} nuclide notes
                </button>
                {showNotes && <p className="text-[10px] leading-relaxed text-muted-foreground bg-background/40 rounded-lg p-2 border border-border">{nuclide.notes}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Measured Air Concentration</label>
                <div className="flex gap-2">
                  <input value={concInput} onChange={e => setConcInput(e.target.value)} type="number" step="any" min="0" placeholder="e.g. 3.5e-8"
                    className="flex-1 bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40" />
                  <div className="relative">
                    <select value={concUnit} onChange={e => setConcUnit(e.target.value as any)}
                      className="bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground appearance-none pr-7">
                      <option value="uCi/mL">μCi/mL</option>
                      <option value="Bq/m3">Bq/m³</option>
                      <option value="dpm/mL">dpm/mL</option>
                    </select>
                    <ChevronDown className="absolute right-1.5 top-3 w-3 h-3 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
                {concUciMlCalc > 0 && concUnit !== "uCi/mL" && (
                  <p className="text-[10px] text-muted-foreground">= {fmtSci(concUciMlCalc)} μCi/mL</p>
                )}
              </div>

              <div className="bg-background/40 rounded-xl p-3 border border-border space-y-1 text-xs">
                {[
                  ["10 CFR 835 App. A DAC", `${fmtSci(nuclide.dac)} μCi/mL`],
                  ["Bq/m³ equivalent",      `${fmtSci(nuclide.dac * 3.7e10)} Bq/m³`],
                  ["dpm/mL equivalent",     `${fmtSci(nuclide.dac * 2.22e6)} dpm/mL`],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-muted-foreground">{k}</span>
                    <span className="font-mono text-foreground">{v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 3: Respirator */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">3</span>
                <ShieldCheck className="w-4 h-4 text-primary" />
                Respiratory Protection (APF)
              </h2>

              {/* Required min APF indicator */}
              {dacFraction > 0 && (
                <div className="bg-background/40 rounded-xl p-3 border border-border space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground font-mono uppercase tracking-wide text-[10px]">Minimum required APF</span>
                    <span className={`font-mono font-bold text-lg ${dacFraction > 10000 ? "text-red-400" : dacFraction > 1000 ? "text-red-400" : dacFraction > 50 ? "text-orange-400" : dacFraction > 1 ? "text-yellow-400" : "text-primary"}`}>
                      {dacFraction > 0 ? (dacFraction < 1 ? "< 1 (none req'd)" : `≥ ${Math.ceil(dacFraction).toLocaleString()}`) : "—"}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-[10px]">
                    Min APF = C/DAC = {fmtSci(dacFraction)} — the respirator APF must equal or exceed this value so that effective C/DAC inside facepiece ≤ 1.0.
                  </p>
                  {dacFraction > 0 && dacFraction < 100000 && (
                    <div className="mt-1 p-2 rounded-lg bg-primary/5 border border-primary/20 text-[10px]">
                      <span className="text-primary font-bold">Recommended: </span>
                      <span className="text-foreground">{recommendedResp.name} (APF {recommendedResp.apf.toLocaleString()})</span>
                    </div>
                  )}
                </div>
              )}

              {/* Respirator selector */}
              <div className="space-y-1">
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
                      <option value="papr-hood">PAPR — Loose-Fitting Hood/Helmet (APF 25)</option>
                      <option value="papr-hf">PAPR — Tight-Fitting Half-Face (APF 50)</option>
                      <option value="papr-ff">PAPR — Tight-Fitting Full-Face (APF 1,000)</option>
                    </optgroup>
                    <optgroup label="── Supplied Air / SCBA — All Contaminants">
                      <option value="sar-pd">SAR — Pressure Demand, Full-Face (APF 1,000)</option>
                      <option value="sar-cf">SAR — Continuous Flow, Full-Face/Hood (APF 1,000)</option>
                      <option value="scba">SCBA — Pressure Demand, Open Circuit (APF 10,000)</option>
                      <option value="sar-scba">SAR + SCBA Combo — Escape Provision (APF 10,000)</option>
                    </optgroup>
                  </select>
                  <ChevronDown className="absolute right-2.5 top-3 w-4 h-4 text-muted-foreground pointer-events-none" />
                </div>

                {/* Selected respirator summary */}
                <div className="flex flex-wrap gap-2 mt-1.5">
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-bold ${respiratorAdequate ? "bg-primary/10 border-primary/30 text-primary" : "bg-red-500/10 border-red-500/30 text-red-400"}`}>
                    APF = {respirator.apf.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">{respirator.filterType}</span>
                  {respirator.alphaOk && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-400">Alpha-OK</span>}
                  {respirator.htoOk   && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">HTO-OK</span>}
                  {!respirator.htoOk && respiratorId !== "none" && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-red-400">No HTO protection</span>}
                </div>
                <p className="text-[10px] leading-relaxed text-muted-foreground mt-1">{respirator.notes}</p>
              </div>

              {/* Warnings */}
              {respWarnings.map((w, i) => (
                <div key={i} className={`flex items-start gap-2 p-2.5 rounded-lg text-xs border ${w.level === "error" ? "bg-red-500/10 border-red-500/30" : "bg-yellow-500/10 border-yellow-500/20"}`}>
                  <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${w.level === "error" ? "text-red-400" : "text-yellow-400"}`} />
                  <p className={w.level === "error" ? "text-red-300" : "text-yellow-300"}>{w.msg}</p>
                </div>
              ))}

              {/* APF adjustment preview */}
              {dacFraction > 0 && respiratorId !== "none" && (
                <div className="bg-background/40 rounded-xl p-3 border border-border space-y-1 text-xs">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide">APF Adjustment</p>
                  {[
                    ["Unprotected C/DAC",           fmtSci(dacFraction)],
                    [`÷ APF (${apf.toLocaleString()})`,  ""],
                    ["Effective C/DAC (facepiece)",  fmtSci(effectiveDacFraction)],
                  ].map(([k, v]) => k.startsWith("÷") ? (
                    <div key={k} className="flex justify-center text-muted-foreground/40 text-[10px] border-t border-border/40 pt-1">─── {k} ───</div>
                  ) : (
                    <div key={k} className="flex justify-between">
                      <span className="text-muted-foreground">{k}</span>
                      <span className={`font-mono font-bold ${k.includes("Effective") ? (effectiveDacFraction >= 1 ? "text-red-400" : "text-primary") : "text-foreground"}`}>{v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Step 4: Workers */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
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
                    <div className="relative w-32 shrink-0">
                      <input value={w.hoursInArea} onChange={e => updateWorker(w.id, "hoursInArea", e.target.value)} type="number" min="0" step="0.25" placeholder="Hours"
                        className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground pr-10" />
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

          {/* ── RIGHT: Results ── */}
          <div className="space-y-5">

            {/* DAC fraction card */}
            <div className={`rounded-2xl border p-5 space-y-4 ${alertBg}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">DAC Fraction (unprotected)</p>
                  <p className="text-4xl font-display font-bold text-foreground">{concUciMlCalc > 0 ? fmtSci(dacFraction) : "—"}</p>
                  <p className="text-xs text-muted-foreground mt-1">C / DAC = {concUciMlCalc > 0 ? `${fmtSci(concUciMlCalc)} / ${fmtSci(nuclide.dac)}` : "no input"}</p>
                </div>
                <div className="text-right space-y-1 shrink-0">
                  {isAirborneRA
                    ? <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30"><AlertTriangle className="w-3 h-3" /> AIRBORNE RA AREA</span>
                    : <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-primary/10 text-primary border border-primary/20"><CheckCircle2 className="w-3 h-3" /> Below 0.1 DAC</span>
                  }
                </div>
              </div>
              {concUciMlCalc > 0 && (
                <div className="space-y-1">
                  <div className="h-3 bg-muted rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${dacFraction >= 1 ? "bg-red-500" : dacFraction >= 0.1 ? "bg-yellow-500" : "bg-primary"}`} style={{ width: `${Math.min(dacFraction * 100, 100)}%` }} />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-muted-foreground"><span>0</span><span>0.1 DAC</span><span>0.5</span><span>1.0 DAC</span></div>
                </div>
              )}
              {/* Effective fraction with respirator */}
              {respiratorId !== "none" && concUciMlCalc > 0 && (
                <div className={`rounded-xl p-3 border text-xs ${respiratorAdequate ? "bg-primary/5 border-primary/20" : "bg-red-500/10 border-red-500/30"}`}>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Effective C/DAC ({respirator.shortName}, APF {apf.toLocaleString()})</span>
                    <span className={`font-mono font-bold ${respiratorAdequate ? (effectiveDacFraction < 0.1 ? "text-primary" : "text-yellow-400") : "text-red-400"}`}>{fmtSci(effectiveDacFraction)}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">= {fmtSci(dacFraction)} ÷ {apf.toLocaleString()} {respiratorAdequate ? "✓ within limit" : "✗ EXCEEDS limit — select higher APF"}</p>
                </div>
              )}
            </div>

            {/* DAC-hours table */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-foreground">DAC-hours per Worker</h3>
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
                    {workerResults.map(w => {
                      const statusDach = respiratorId !== "none" ? w.dachAdj : w.dach;
                      const status = statusDach >= ACTION_LEVEL_DACH ? { label: "ACTION", color: "text-red-400" }
                        : statusDach >= INVESTIGATION_DACH ? { label: "INVEST.", color: "text-secondary" }
                        : statusDach >= AIRBORNE_RA_THRESHOLD_DACH ? { label: "MONITOR", color: "text-yellow-400" }
                        : { label: "OK", color: "text-primary" };
                      return (
                        <tr key={w.id} className="border-b border-border/30">
                          <td className="py-2 text-foreground font-medium">{w.name}</td>
                          <td className="py-2 text-right font-mono text-muted-foreground">{w.hrs.toFixed(2)}</td>
                          <td className="py-2 text-right font-mono text-foreground">{fmtDACh(w.dach)}</td>
                          {respiratorId !== "none" && <td className={`py-2 text-right font-mono font-bold ${respiratorAdequate ? "text-primary" : "text-red-400"}`}>{fmtDACh(w.dachAdj)}</td>}
                          <td className="py-2 text-right font-mono text-muted-foreground">{(respiratorId !== "none" ? w.pctALIAdj : w.pctALI).toFixed(3)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border">
                      <td className="pt-2 text-foreground font-bold text-xs" colSpan={2}>COLLECTIVE TOTAL</td>
                      <td className="pt-2 text-right font-mono text-foreground">{fmtDACh(collectiveDach)}</td>
                      {respiratorId !== "none" && <td className="pt-2 text-right font-mono text-primary font-bold">{fmtDACh(collectiveDachAdj)}</td>}
                      <td className="pt-2 text-right font-mono text-muted-foreground">{(((respiratorId !== "none" ? collectiveDachAdj : collectiveDach) / ANNUAL_LIMIT_DACH) * 100).toFixed(3)}%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Summary stats */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Max Unprotected DAC-hrs",  value: fmtDACh(maxDach),                                    color: maxDach >= ACTION_LEVEL_DACH ? "text-red-400" : "text-foreground", sub: "without respirator" },
                { label: respiratorId !== "none" ? `Max Adj. DAC-hrs (APF ${apf.toLocaleString()})` : "Collective DAC-hrs", value: respiratorId !== "none" ? fmtDACh(maxDachAdj) : fmtDACh(collectiveDach), color: "text-primary", sub: respiratorId !== "none" ? `${respirator.shortName}` : `${workers.length} workers total` },
                { label: "% of ALI (unprotected)",   value: `${((maxDach / ANNUAL_LIMIT_DACH) * 100).toFixed(3)}%`, color: "text-foreground", sub: "2,000 DAC-hrs = 1 ALI" },
                { label: "Airborne RA Area?",         value: dacFraction > 0 ? (isAirborneRA ? "YES" : "No") : "—", color: isAirborneRA ? "text-red-400" : "text-primary", sub: "≥ 0.1 DAC triggers posting" },
              ].map(s => (
                <div key={s.label} className="bg-card border border-border rounded-xl p-3 space-y-0.5">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{s.label}</p>
                  <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-[10px] text-muted-foreground">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Regulatory interpretation */}
            <div className="bg-card border border-border rounded-xl p-4 space-y-2 text-xs">
              <p className="font-bold text-foreground">Regulatory Interpretation</p>
              {[
                { test: isAirborneRA,     label: "10 CFR 835.603(d) — Airborne Radioactivity Area",   msg: "≥ 0.1 DAC. POSTING REQUIRED. Entry requires dosimetry and air monitoring. Respiratory protection evaluation mandatory per 10 CFR 835.702.", bad: true },
                { test: isWeeklyTrigger,  label: "10 CFR 835.603(d) — Weekly DAC-hour threshold",      msg: "≥ 12 DAC-hours achievable in a working week without respiratory protection. Airborne Radioactivity Area posting required.", bad: true },
                { test: isInvestigation,  label: "ALARA Investigation Level (Facility-Specific)",      msg: "Individual DAC-hours exceed typical investigation level (40 DAC-hrs). Supervisor notification and ALARA review recommended.", bad: true },
                { test: isAction,         label: "ALARA Action Level",                                  msg: "Individual DAC-hours exceed typical action level (100 DAC-hrs). Immediate ALARA review and dose reduction controls required.", bad: true },
                { test: !isAirborneRA && !isWeeklyTrigger && !isInvestigation, label: "No posting threshold exceeded", msg: "Concentration and DAC-hours are below regulatory posting thresholds. Continue routine air monitoring and ALARA practices.", bad: false },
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

        {/* Printable Report */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-4" ref={reportRef}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">DAC-Hour Report</h2>
              <span className="text-xs text-muted-foreground font-mono">10 CFR 835 Compliant</span>
            </div>
            <button onClick={() => window.print()} className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-3 py-2 rounded-lg font-bold hover:bg-primary/90 transition-colors">
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
          </div>

          <div className="border border-border rounded-xl overflow-hidden text-xs">
            {/* Report header */}
            <div className="bg-muted/30 px-4 py-3 grid grid-cols-2 gap-x-8 gap-y-1 border-b border-border">
              <div className="col-span-2 text-sm font-bold text-foreground mb-1">AIRBORNE RADIOACTIVITY MONITORING REPORT — DAC-HOUR RECORD</div>
              {[
                ["Facility / Project",      facility || "—"],
                ["Survey Location",          location || "—"],
                ["Survey Date",              surveyDate],
                ["HP / Sampler",             samplerName || "—"],
                ["Sample Duration",          sampleDuration ? `${sampleDuration} min` : "—"],
                ["Flow Rate",                flowRate ? `${flowRate} L/min` : "—"],
                ["Radionuclide",             `${nuclide.symbol} — ${nuclide.name}`],
                ["Chemical Form / Class",    nuclide.form],
                ["Measured Concentration",   concUciMlCalc > 0 ? `${fmtSci(concUciMlCalc)} μCi/mL` : "Not entered"],
                ["10 CFR 835 DAC",           `${fmtSci(nuclide.dac)} μCi/mL`],
                ["DAC Fraction (C/DAC)",     concUciMlCalc > 0 ? fmtSci(dacFraction) : "—"],
                ["Airborne RA Area?",        isAirborneRA ? "YES — POSTING REQUIRED (≥ 0.1 DAC)" : "No (< 0.1 DAC)"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-muted-foreground w-44 shrink-0">{k}:</span>
                  <span className={`font-medium ${k === "Airborne RA Area?" && isAirborneRA ? "text-red-400 font-bold" : "text-foreground"}`}>{v}</span>
                </div>
              ))}
            </div>

            {/* Respirator section in report */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold text-foreground mb-2">Respiratory Protection</div>
              <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-[11px]">
                {[
                  ["Respirator Type",       respirator.name],
                  ["Assigned Protection Factor (APF)", apf.toLocaleString()],
                  ["Filter / Air Supply",   respirator.filterType],
                  ["Min. Required APF",     dacFraction > 0 ? (dacFraction < 1 ? "< 1 (none required)" : `${Math.ceil(dacFraction).toLocaleString()}`) : "—"],
                  ["Respirator Adequate?",  dacFraction === 0 ? "—" : respiratorAdequate ? "YES — APF sufficient" : "NO — INADEQUATE for this concentration"],
                  ["Effective C/DAC (facepiece)", respiratorId !== "none" && concUciMlCalc > 0 ? fmtSci(effectiveDacFraction) : "N/A (no respirator)"],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="text-muted-foreground w-52 shrink-0">{k}:</span>
                    <span className={`font-medium ${k === "Respirator Adequate?" && !respiratorAdequate && dacFraction > 0 ? "text-red-400 font-bold" : "text-foreground"}`}>{v}</span>
                  </div>
                ))}
              </div>
              {respWarnings.length > 0 && (
                <div className="mt-2 space-y-1">
                  {respWarnings.map((w, i) => (
                    <p key={i} className={`text-[10px] font-bold ${w.level === "error" ? "text-red-400" : "text-yellow-400"}`}>⚠ {w.msg}</p>
                  ))}
                </div>
              )}
            </div>

            {/* Worker table in report */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold text-foreground mb-2">DAC-Hour Calculations (per worker)</div>
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border">
                    {["Worker / Badge ID", "Time (hrs)", "Unprotected DAC-hrs", respiratorId !== "none" ? `Adj. DAC-hrs (APF ${apf})` : null, "% ALI", "Status"].filter(Boolean).map(h => (
                      <th key={h!} className="text-left font-mono text-muted-foreground pb-1.5 pr-4 uppercase tracking-wide text-[9px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {workerResults.map(w => (
                    <tr key={w.id} className="border-b border-border/30">
                      <td className="py-1.5 pr-4 text-foreground">{w.name}</td>
                      <td className="py-1.5 pr-4 font-mono">{w.hrs.toFixed(2)}</td>
                      <td className="py-1.5 pr-4 font-mono">{fmtDACh(w.dach)}</td>
                      {respiratorId !== "none" && <td className="py-1.5 pr-4 font-mono font-bold text-foreground">{fmtDACh(w.dachAdj)}</td>}
                      <td className="py-1.5 pr-4 font-mono">{(respiratorId !== "none" ? w.pctALIAdj : w.pctALI).toFixed(4)}%</td>
                      <td className="py-1.5 font-mono font-bold">{
                        (respiratorId !== "none" ? w.dachAdj : w.dach) >= ACTION_LEVEL_DACH ? "ACTION LEVEL"
                        : (respiratorId !== "none" ? w.dachAdj : w.dach) >= INVESTIGATION_DACH ? "INVESTIGATION"
                        : (respiratorId !== "none" ? w.dachAdj : w.dach) >= AIRBORNE_RA_THRESHOLD_DACH ? "MONITOR"
                        : "Below threshold"
                      }</td>
                    </tr>
                  ))}
                  <tr className="font-bold border-t border-border">
                    <td className="pt-2 text-foreground" colSpan={2}>COLLECTIVE TOTAL ({workers.length} workers)</td>
                    <td className="pt-2 font-mono">{fmtDACh(collectiveDach)}</td>
                    {respiratorId !== "none" && <td className="pt-2 font-mono text-foreground">{fmtDACh(collectiveDachAdj)}</td>}
                    <td className="pt-2 font-mono">{(((respiratorId !== "none" ? collectiveDachAdj : collectiveDach) / ANNUAL_LIMIT_DACH) * 100).toFixed(4)}%</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Regulatory notes in report */}
            <div className="px-4 py-3 border-b border-border text-[11px] space-y-0.5 text-muted-foreground">
              <div className="font-bold text-foreground mb-1">Regulatory Basis</div>
              <p>• DAC from 10 CFR 835 Appendix A, Table 1 — {nuclide.form}</p>
              <p>• DAC-hours: (C/DAC) × t per 10 CFR 835.209 | Airborne RA Area posting: ≥ 0.1 DAC or ≥ 12 DAC-hrs/wk (10 CFR 835.603(d))</p>
              <p>• Respirator APF per 10 CFR 835.702, DOE-STD-1098-2008, and 29 CFR 1910.134 Table 1</p>
              <p>• Adjusted DAC-hrs = (C/DAC/APF) × t | Effective dose credit requires proper fit-test and OSHA-compliant program</p>
              <p>• Annual Limit on Intake (ALI) = 2,000 DAC-hours (10 CFR 835.2)</p>
              <p>• Note: DAC values are reference values — verify against current 10 CFR 835 Appendix A and facility RCM</p>
            </div>

            {/* Signatures */}
            <div className="px-4 py-3 grid grid-cols-3 gap-6 text-[11px]">
              {["HP Surveyor Signature / Date", "HP Supervisor Review / Date", "RCO Approval / Date"].map(label => (
                <div key={label} className="space-y-4">
                  <p className="text-muted-foreground">{label}:</p>
                  <div className="border-b border-border pt-6" />
                </div>
              ))}
            </div>
          </div>

          <p className="text-[10px] text-muted-foreground">
            Generated by Kojie AI — Nuclear Decommissioning Tools · kojie.works · {new Date().toLocaleDateString()}<br />
            This report is a calculation aid only. All results must be verified by a qualified Radiation Protection professional. DAC values from 10 CFR 835 Appendix A. Respirator APFs from DOE-STD-1098-2008 and 29 CFR 1910.134 Table 1.
          </p>
        </div>

        {/* Reference info */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Info className="w-4 h-4 text-primary" /> Respirator Selection Guide (10 CFR 835.702 / DOE-STD-1098-2008)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border">
                  {["Respirator Type","APF","Filter / Supply","Alpha OK?","HTO OK?","When Required"].map(h => (
                    <th key={h} className="text-left font-mono text-muted-foreground pb-2 pr-4 uppercase tracking-wide text-[9px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {RESPIRATORS.map(r => (
                  <tr key={r.id} className={`border-b border-border/30 ${r.id === respiratorId ? "bg-primary/5" : ""}`}>
                    <td className="py-1.5 pr-4 text-foreground font-medium">{r.shortName}</td>
                    <td className="py-1.5 pr-4 font-mono font-bold text-foreground">{r.apf.toLocaleString()}</td>
                    <td className="py-1.5 pr-4 text-muted-foreground">{r.filterType}</td>
                    <td className={`py-1.5 pr-4 font-bold ${r.alphaOk ? "text-green-400" : "text-red-400"}`}>{r.alphaOk ? "Yes" : "No"}</td>
                    <td className={`py-1.5 pr-4 font-bold ${r.htoOk ? "text-blue-400" : "text-red-400"}`}>{r.htoOk ? "Yes" : "No"}</td>
                    <td className="py-1.5 text-muted-foreground text-[10px] leading-tight">
                      {r.id === "none"        && "C/DAC < 0.1 (no RA area)"}
                      {r.id === "hf-apr-hepa" && "C/DAC 0.1–10, particulates"}
                      {r.id === "ff-apr-hepa" && "C/DAC 0.1–50, alpha particulates (standard D&D)"}
                      {r.id === "ff-apr-combo"&& "Radioiodine operations (HEPA + iodine cartridge)"}
                      {r.id === "papr-hood"   && "Facial hair / fit-test contraindicated, C/DAC ≤ 25"}
                      {r.id === "papr-hf"     && "Extended wear comfort, C/DAC ≤ 50"}
                      {r.id === "papr-ff"     && "Elevated alpha, C/DAC ≤ 1,000"}
                      {r.id === "sar-pd"      && "H-3 HTO, high alpha, C/DAC ≤ 1,000"}
                      {r.id === "sar-cf"      && "H-3 HTO, vapors, all contaminants, C/DAC ≤ 1,000"}
                      {r.id === "scba"        && "IDLH, emergency, no airline feasible, C/DAC ≤ 10,000"}
                      {r.id === "sar-scba"    && "Confined space, airline failure risk, C/DAC ≤ 10,000"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-muted-foreground">APF = Assigned Protection Factor per 29 CFR 1910.134 Table 1 / DOE-STD-1098-2008. APF credit for dose calculation requires a complete written respiratory protection program, medical evaluation, and annual fit-testing (tight-fitting facepieces). Loose-fitting hoods/helmets (PAPR hood) do not require fit-testing.</p>
        </div>

      </div>
    </div>
  );
}
