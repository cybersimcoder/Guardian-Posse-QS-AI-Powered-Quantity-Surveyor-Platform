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
 */
import { useState, useRef } from "react";
import {
  Wind, Plus, Trash2, AlertTriangle, CheckCircle2,
  ChevronDown, FileText, Printer, Info, Copy,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

// ── 10 CFR 835 Appendix A DAC values (μCi/mL) ───────────────────────────────
// Values are the most restrictive (lowest) for each nuclide across chemical forms.
// Reference: 10 CFR 835 Appendix A, Table 1 (effective as amended).
// Always verify against the current edition of 10 CFR 835 Appendix A for your site.
interface Nuclide {
  symbol: string;
  name: string;
  dac: number;        // μCi/mL
  halfLife: string;
  form: string;       // chemical form used for this DAC value
  type: "alpha" | "beta" | "gamma" | "multiple";
  notes: string;
}

const NUCLIDES: Nuclide[] = [
  { symbol: "H-3",    name: "Tritium (HTO)",           dac: 2e-5,   halfLife: "12.3 yr",      form: "Water vapor (HTO)",     type: "beta",     notes: "HTO (tritiated water vapor) — most restrictive H-3 form. Absorbed via skin and inhalation. 10 CFR 835 App. A." },
  { symbol: "H-3g",   name: "Tritium (gas)",            dac: 2e-3,   halfLife: "12.3 yr",      form: "Elemental gas (HT)",    type: "beta",     notes: "Elemental tritium gas — less restrictive. Use HTO value if form is uncertain." },
  { symbol: "C-14",   name: "Carbon-14 (CO₂)",          dac: 9e-6,   halfLife: "5,730 yr",     form: "CO₂ gas",               type: "beta",     notes: "C-14 as CO₂. Labs using C-14 labeled compounds may have higher effective DAC due to organic forms." },
  { symbol: "Fe-55",  name: "Iron-55",                  dac: 3e-6,   halfLife: "2.73 yr",      form: "Class F (soluble)",     type: "gamma",    notes: "Low-energy X-ray (5.9 keV). High DAC because X-rays are absorbed before reaching critical organ. Common reactor activation product." },
  { symbol: "Mn-54",  name: "Manganese-54",             dac: 3e-8,   halfLife: "312 days",     form: "Class W",               type: "gamma",    notes: "Gamma emitter (834 keV). Activation product from stainless steel. Class W (intermediate lung clearance) is most restrictive." },
  { symbol: "Co-60",  name: "Cobalt-60",                dac: 3e-8,   halfLife: "5.27 yr",      form: "Class W",               type: "gamma",    notes: "High-energy gamma (1.17 + 1.33 MeV). Very common in reactor decommissioning. Class W most restrictive. Use respiratory protection where Co-60 airborne contamination is possible." },
  { symbol: "Ni-63",  name: "Nickel-63",                dac: 9e-8,   halfLife: "101 yr",       form: "Class F (soluble)",     type: "beta",     notes: "Low-energy beta (66 keV). Activation product in reactor steel. Class F is most restrictive for Ni-63." },
  { symbol: "Sr-90",  name: "Strontium-90 (+Y-90)",     dac: 3e-9,   halfLife: "28.8 yr",      form: "Class Y",               type: "beta",     notes: "Bone-seeking beta emitter. Y-90 daughter in equilibrium adds to dose. Class Y is most restrictive. Very low DAC — strict respiratory protection required." },
  { symbol: "Nb-94",  name: "Niobium-94",               dac: 2e-9,   halfLife: "20,300 yr",    form: "Class W",               type: "gamma",    notes: "Long-lived gamma emitter. Common activation product in reactor components. Very low DAC — treat as long-term lung burden." },
  { symbol: "Tc-99",  name: "Technetium-99",            dac: 3e-8,   halfLife: "211,000 yr",   form: "Class F (pertechnetate)",type: "beta",    notes: "Beta emitter. Highly mobile in environment. As pertechnetate (TcO₄⁻) it is Class F. Verify chemical form — volatile oxide TcO₂ may have different behavior." },
  { symbol: "I-129",  name: "Iodine-129",               dac: 1e-10,  halfLife: "15.7 Myr",     form: "Elemental vapor",       type: "beta",     notes: "Thyroid dose pathway dominates. Extremely low DAC — VERY stringent controls required. Use dedicated thyroid bioassay. Charcoal cartridges required for air sampling." },
  { symbol: "I-131",  name: "Iodine-131",               dac: 9e-10,  halfLife: "8.02 days",    form: "Elemental vapor",       type: "gamma",    notes: "Short-lived thyroid dose. Medical/fuel reprocessing source. Charcoal trap required for air sampling. Decay-in-storage often practical for short-duration work." },
  { symbol: "Cs-137", name: "Cesium-137 (+Ba-137m)",    dac: 6e-8,   halfLife: "30.2 yr",      form: "Class F",               type: "gamma",    notes: "Gamma emitter (661 keV). Medical/industrial/fission product. Class F (soluble Cs compounds) is most restrictive. Common in nuclear facilities." },
  { symbol: "Ra-226", name: "Radium-226",               dac: 3e-11,  halfLife: "1,600 yr",     form: "Class W",               type: "alpha",    notes: "Alpha emitter with radon gas (Rn-222) progeny. Radon progeny in equilibrium add significantly to dose. Lowest DACs for alpha emitters require scrupulous control." },
  { symbol: "Th-230", name: "Thorium-230",              dac: 4e-13,  halfLife: "75,400 yr",    form: "Class Y",               type: "alpha",    notes: "Alpha emitter from uranium decay chain. Class Y (very slow lung clearance) gives extremely low DAC. Uranium mill tailings source." },
  { symbol: "Th-232", name: "Thorium-232",              dac: 4e-13,  halfLife: "14 Gyr",       form: "Class Y",               type: "alpha",    notes: "Alpha emitter. Extremely low DAC — one of the lowest in 10 CFR 835. Decay chain in equilibrium multiplies dose. Thorium metal and alloys present inhalation hazard." },
  { symbol: "U-234",  name: "Uranium-234 (soluble)",    dac: 3e-11,  halfLife: "246,000 yr",   form: "Class D (soluble)",     type: "alpha",    notes: "Soluble uranium compounds (uranyl nitrate, UF₆ hydrolysis product). Kidney toxicity and radiation both considered. Class D most restrictive for soluble U." },
  { symbol: "U-235",  name: "Uranium-235 (soluble)",    dac: 3e-11,  halfLife: "704 Myr",      form: "Class D (soluble)",     type: "alpha",    notes: "LEU/HEU facilities. Soluble form (Class D) most restrictive. Check for enrichment-specific DAC from facility RCM." },
  { symbol: "U-238",  name: "Uranium-238 (soluble)",    dac: 3e-11,  halfLife: "4.47 Gyr",     form: "Class D (soluble)",     type: "alpha",    notes: "Natural and depleted uranium. Class D (soluble) most restrictive. DU machining operations generate airborne particles requiring HEPA filtration and respiratory protection." },
  { symbol: "Pu-238", name: "Plutonium-238",            dac: 2e-12,  halfLife: "87.7 yr",      form: "Class W (oxide)",       type: "alpha",    notes: "Alpha emitter. PuO₂ oxide Class W is the most common form. One of the most hazardous radionuclides by inhalation. Lung dose dominates. Full-face respirator minimum; often SCBA required." },
  { symbol: "Pu-239", name: "Plutonium-239",            dac: 2e-12,  halfLife: "24,110 yr",    form: "Class W (oxide)",       type: "alpha",    notes: "Alpha emitter. Weapons material and MOX fuel. DAC same as Pu-238 for Class W. Requires gloveboxes for handling — airborne Pu is an extreme inhalation hazard." },
  { symbol: "Pu-240", name: "Plutonium-240",            dac: 2e-12,  halfLife: "6,563 yr",     form: "Class W (oxide)",       type: "alpha",    notes: "Alpha emitter co-present with Pu-239 in reactor-grade material. Same DAC as Pu-239. Cannot be distinguished from Pu-239 by standard field methods." },
  { symbol: "Pu-241", name: "Plutonium-241",            dac: 8e-11,  halfLife: "14.35 yr",     form: "Class W",               type: "beta",     notes: "Beta emitter (decays to Am-241). Higher DAC than alpha Pu isotopes but Am-241 in-growth must be tracked. Long-lived effective dose concern." },
  { symbol: "Am-241", name: "Americium-241",            dac: 9e-12,  halfLife: "432 yr",       form: "Class W",               type: "alpha",    notes: "Alpha emitter (+ 59.5 keV gamma). Decay product of Pu-241. One of the most restrictive DACs. Am-241 hotspot resuspension during remediation is a critical airborne hazard." },
  { symbol: "Cm-244", name: "Curium-244",               dac: 3e-13,  halfLife: "18.1 yr",      form: "Class W",               type: "alpha",    notes: "Very high specific activity alpha emitter. Extremely low DAC — comparable to Th-232. Used in radioisotope generators. Strict containment required." },
  { symbol: "Eu-152", name: "Europium-152",             dac: 4e-8,   halfLife: "13.5 yr",      form: "Class W",               type: "gamma",    notes: "Gamma emitter. Activation product from concrete and structural steel. DAC comparable to Co-60. HPGe required for air filter analysis." },
  { symbol: "Eu-154", name: "Europium-154",             dac: 4e-8,   halfLife: "8.59 yr",      form: "Class W",               type: "gamma",    notes: "Gamma emitter (higher energy than Eu-152). Common in reactor decommissioning. Same DAC class as Eu-152." },
];

// ── Regulatory thresholds (10 CFR 835) ────────────────────────────────────────
const AIRBORNE_RA_THRESHOLD_DAC = 0.1;    // ≥ 0.1 DAC → Airborne Radioactivity Area (10 CFR 835.603)
const AIRBORNE_RA_THRESHOLD_DACH = 12;    // ≥ 12 DAC-hrs/week triggers Airborne Radioactivity Area posting
const ANNUAL_LIMIT_DACH = 2000;           // 2000 DAC-hours = 1 ALI (10 CFR 835.2)
const ACTION_LEVEL_DACH = 100;            // Typical facility ALARA action level (5% of ALI); facility-specific
const INVESTIGATION_DACH = 40;            // Typical ALARA investigation level (2% of ALI)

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
  const [workers, setWorkers]             = useState<Worker[]>([
    { id: 1, name: "Worker 1", hoursInArea: "4" },
  ]);
  const [nextId, setNextId]               = useState(2);
  const [facility, setFacility]           = useState("");
  const [location, setLocation]           = useState("");
  const [surveyDate, setSurveyDate]       = useState(new Date().toISOString().slice(0, 10));
  const [samplerName, setSamplerName]     = useState("");
  const [sampleDuration, setSampleDuration] = useState("");
  const [flowRate, setFlowRate]           = useState("");
  const [showNotes, setShowNotes]         = useState(false);
  const reportRef                         = useRef<HTMLDivElement>(null);

  const nuclide = NUCLIDES.find(n => n.symbol === nuclideSymbol)!;

  // Convert measured concentration to μCi/mL
  // 1 μCi/mL = 3.7×10¹⁰ Bq/m³  |  1 μCi = 2.22×10⁶ dpm
  const concUciMlCalc = (() => {
    const raw = parseFloat(concInput) || 0;
    if (raw <= 0) return 0;
    switch (concUnit) {
      case "uCi/mL": return raw;
      case "Bq/m3":  return raw / 3.7e10;   // 1 μCi/mL = 3.7e10 Bq/m³ (since 1 Ci = 3.7e10 Bq, 1 mL = 1e-6 L = 1e-9 m³ → 1 μCi/mL = 1e-6 Ci/mL = 1e-6×3.7e10 Bq/mL = 1e-6×3.7e10×1e6 Bq/m³ = 3.7e10 Bq/m³)
      case "dpm/mL": return raw / 2.22e6;   // 1 μCi = 2.22×10⁶ dpm (2.22e6 dis/min)
      default:        return raw;
    }
  })();

  const dacFraction = nuclide.dac > 0 ? concUciMlCalc / nuclide.dac : 0;

  const workerResults = workers.map(w => {
    const hrs = parseFloat(w.hoursInArea) || 0;
    const dach = dacFraction * hrs;
    const pctALI = (dach / ANNUAL_LIMIT_DACH) * 100;
    return { ...w, hrs, dach, pctALI };
  });

  const collectiveDach = workerResults.reduce((sum, w) => sum + w.dach, 0);
  const maxIndividualDach = Math.max(...workerResults.map(w => w.dach), 0);
  const totalHours = workerResults.reduce((sum, w) => sum + w.hrs, 0);

  const isAirborneRA = dacFraction >= AIRBORNE_RA_THRESHOLD_DAC;
  const isWeeklyActionTrigger = workerResults.some(w => w.dach >= AIRBORNE_RA_THRESHOLD_DACH);
  const isInvestigation = workerResults.some(w => w.dach >= INVESTIGATION_DACH);
  const isAction = workerResults.some(w => w.dach >= ACTION_LEVEL_DACH);

  const addWorker = () => {
    setWorkers(prev => [...prev, { id: nextId, name: `Worker ${nextId}`, hoursInArea: "1" }]);
    setNextId(n => n + 1);
  };

  const removeWorker = (id: number) => setWorkers(prev => prev.filter(w => w.id !== id));
  const updateWorker = (id: number, field: keyof Worker, value: string) =>
    setWorkers(prev => prev.map(w => w.id === id ? { ...w, [field]: value } : w));

  const handlePrint = () => window.print();

  const typeColor = {
    alpha: "text-red-400",
    beta:  "text-yellow-400",
    gamma: "text-cyan-400",
    multiple: "text-purple-400",
  };

  const alertLevel = maxIndividualDach >= ACTION_LEVEL_DACH ? "action"
    : maxIndividualDach >= INVESTIGATION_DACH ? "investigation"
    : isAirborneRA ? "airborne"
    : "ok";

  const alertBg = {
    action: "bg-red-500/10 border-red-500/30",
    investigation: "bg-secondary/10 border-secondary/30",
    airborne: "bg-yellow-500/10 border-yellow-500/30",
    ok: "bg-primary/10 border-primary/30",
  }[alertLevel];

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="DAC Calculator — Derived Air Concentration | Kojie AI"
        description="Calculate DAC-hours and collective dose for airborne radioactivity monitoring per 10 CFR 835. Covers H-3, C-14, Co-60, Pu-239, Am-241 and 25+ radionuclides with DOE DAC reference values."
        canonical={`${PLATFORM_URL}/dac-calculator`}
      />

      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Wind className="w-3.5 h-3.5" />
            Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">DAC Calculator</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Calculate individual and collective <strong className="text-foreground">DAC-hours</strong> (Derived Air Concentration-hours)
            for airborne radioactivity exposure records per{" "}
            <strong className="text-foreground">DOE 10 CFR 835</strong> and its Appendix A DAC values.
            Generates a printable report for your Radiation Work Permit file.
          </p>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-1">
            <span className="px-2 py-1 rounded bg-card border border-border">10 CFR 835.2 — DAC definition</span>
            <span className="px-2 py-1 rounded bg-card border border-border">10 CFR 835.209 — Derived Air Concentrations</span>
            <span className="px-2 py-1 rounded bg-card border border-border">10 CFR 835.603 — Airborne Radioactivity Area posting</span>
            <span className="px-2 py-1 rounded bg-card border border-border">10 CFR 835 App. A — DAC table</span>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">

          {/* LEFT: Inputs */}
          <div className="space-y-5">

            {/* Survey metadata */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">1</span>
                Survey Identification
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Facility / Project</label>
                  <input
                    value={facility}
                    onChange={e => setFacility(e.target.value)}
                    placeholder="e.g. KUMC Smith-East Lab, Level 3"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Survey Location</label>
                  <input
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                    placeholder="Room 3017 / Hot Cell"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Survey Date</label>
                  <input
                    type="date"
                    value={surveyDate}
                    onChange={e => setSurveyDate(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">HP / Sampler Name</label>
                  <input
                    value={samplerName}
                    onChange={e => setSamplerName(e.target.value)}
                    placeholder="Radiation Surveyor"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Sample Duration (min)</label>
                  <input
                    value={sampleDuration}
                    onChange={e => setSampleDuration(e.target.value)}
                    placeholder="e.g. 480"
                    type="number"
                    min="0"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Sampler Flow Rate (L/min)</label>
                  <input
                    value={flowRate}
                    onChange={e => setFlowRate(e.target.value)}
                    placeholder="e.g. 2.0"
                    type="number"
                    min="0"
                    step="0.1"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                  />
                </div>
              </div>
            </div>

            {/* Radionuclide & concentration */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">2</span>
                Radionuclide & Air Concentration
              </h2>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Radionuclide</label>
                <div className="relative">
                  <select
                    value={nuclideSymbol}
                    onChange={e => setNuclideSymbol(e.target.value)}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground appearance-none pr-8"
                  >
                    <optgroup label="── Common (Activation products)">
                      {["Fe-55","Mn-54","Co-60","Ni-63","Eu-152","Eu-154"].map(s => {
                        const n = NUCLIDES.find(x => x.symbol === s)!;
                        return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>;
                      })}
                    </optgroup>
                    <optgroup label="── Fission / Medical products">
                      {["Sr-90","Nb-94","Tc-99","I-129","I-131","Cs-137"].map(s => {
                        const n = NUCLIDES.find(x => x.symbol === s)!;
                        return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>;
                      })}
                    </optgroup>
                    <optgroup label="── Hydrogen / Carbon">
                      {["H-3","H-3g","C-14"].map(s => {
                        const n = NUCLIDES.find(x => x.symbol === s)!;
                        return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>;
                      })}
                    </optgroup>
                    <optgroup label="── NORM / Radium / Thorium">
                      {["Ra-226","Th-230","Th-232"].map(s => {
                        const n = NUCLIDES.find(x => x.symbol === s)!;
                        return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>;
                      })}
                    </optgroup>
                    <optgroup label="── Uranium">
                      {["U-234","U-235","U-238"].map(s => {
                        const n = NUCLIDES.find(x => x.symbol === s)!;
                        return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>;
                      })}
                    </optgroup>
                    <optgroup label="── Transuranic (TRU)">
                      {["Pu-238","Pu-239","Pu-240","Pu-241","Am-241","Cm-244"].map(s => {
                        const n = NUCLIDES.find(x => x.symbol === s)!;
                        return <option key={s} value={s}>{n.symbol} — {n.name} (DAC: {fmtSci(n.dac)} μCi/mL)</option>;
                      })}
                    </optgroup>
                  </select>
                  <ChevronDown className="absolute right-2.5 top-3 w-4 h-4 text-muted-foreground pointer-events-none" />
                </div>
                <div className="flex gap-2 mt-1">
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border ${typeColor[nuclide.type]}`}>
                    {nuclide.type.toUpperCase()} emitter
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">
                    T½ {nuclide.halfLife}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">
                    {nuclide.form}
                  </span>
                </div>
                <button
                  onClick={() => setShowNotes(v => !v)}
                  className="flex items-center gap-1 text-[10px] text-primary/70 hover:text-primary mt-0.5"
                >
                  <Info className="w-3 h-3" /> {showNotes ? "Hide" : "Show"} nuclide notes
                </button>
                {showNotes && (
                  <p className="text-[10px] leading-relaxed text-muted-foreground bg-background/40 rounded-lg p-2 border border-border">{nuclide.notes}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Measured Air Concentration</label>
                <div className="flex gap-2">
                  <input
                    value={concInput}
                    onChange={e => setConcInput(e.target.value)}
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 3.5e-8"
                    className="flex-1 bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40"
                  />
                  <div className="relative">
                    <select
                      value={concUnit}
                      onChange={e => setConcUnit(e.target.value as any)}
                      className="bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground appearance-none pr-7"
                    >
                      <option value="uCi/mL">μCi/mL</option>
                      <option value="Bq/m3">Bq/m³</option>
                      <option value="dpm/mL">dpm/mL</option>
                    </select>
                    <ChevronDown className="absolute right-1.5 top-3 w-3 h-3 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
                {concUciMlCalc > 0 && concUnit !== "uCi/mL" && (
                  <p className="text-[10px] text-muted-foreground">
                    = {fmtSci(concUciMlCalc)} μCi/mL
                  </p>
                )}
              </div>

              {nuclide && (
                <div className="bg-background/40 rounded-xl p-3 border border-border space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">10 CFR 835 App. A DAC</span>
                    <span className="font-mono text-foreground font-bold">{fmtSci(nuclide.dac)} μCi/mL</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Bq/m³ equivalent</span>
                    <span className="font-mono text-muted-foreground">{fmtSci(nuclide.dac * 3.7e10)} Bq/m³</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">dpm/mL equivalent</span>
                    <span className="font-mono text-muted-foreground">{fmtSci(nuclide.dac * 2.22e6)} dpm/mL</span>
                  </div>
                </div>
              )}
            </div>

            {/* Workers */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">3</span>
                  Workers / Occupancy
                </h2>
                <button
                  onClick={addWorker}
                  className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 border border-primary/30 px-2 py-1 rounded-lg"
                >
                  <Plus className="w-3 h-3" /> Add Worker
                </button>
              </div>

              <div className="space-y-2">
                {workers.map(w => (
                  <div key={w.id} className="flex gap-2 items-center">
                    <input
                      value={w.name}
                      onChange={e => updateWorker(w.id, "name", e.target.value)}
                      placeholder="Name / Badge ID"
                      className="flex-1 bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40"
                    />
                    <div className="relative w-32 shrink-0">
                      <input
                        value={w.hoursInArea}
                        onChange={e => updateWorker(w.id, "hoursInArea", e.target.value)}
                        type="number"
                        min="0"
                        step="0.25"
                        placeholder="Hours"
                        className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground pr-10"
                      />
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

          {/* RIGHT: Results */}
          <div className="space-y-5">

            {/* DAC fraction status */}
            <div className={`rounded-2xl border p-5 space-y-4 ${alertBg}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">DAC Fraction</p>
                  <p className="text-4xl font-display font-bold text-foreground">
                    {concUciMlCalc > 0 ? fmtSci(dacFraction) : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    measured / DAC = {concUciMlCalc > 0 ? `${fmtSci(concUciMlCalc)} / ${fmtSci(nuclide.dac)}` : "no input"}
                  </p>
                </div>
                <div className="text-right space-y-1 shrink-0">
                  {isAirborneRA ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30">
                      <AlertTriangle className="w-3 h-3" /> AIRBORNE RA AREA
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                      <CheckCircle2 className="w-3 h-3" /> Below 0.1 DAC
                    </span>
                  )}
                  <p className="text-[10px] text-muted-foreground">
                    Threshold: ≥ 0.1 DAC → post as Airborne RA Area<br />
                    (10 CFR 835.603(d))
                  </p>
                </div>
              </div>

              {/* DAC fraction bar */}
              {concUciMlCalc > 0 && (
                <div className="space-y-1">
                  <div className="h-3 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${dacFraction >= 1 ? "bg-red-500" : dacFraction >= 0.1 ? "bg-yellow-500" : "bg-primary"}`}
                      style={{ width: `${Math.min(dacFraction * 100, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
                    <span>0</span><span>0.1 DAC</span><span>0.5</span><span>1.0 DAC (ALI/2000h)</span>
                  </div>
                </div>
              )}
            </div>

            {/* Worker DAC-hours table */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-foreground">Individual DAC-hours</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left font-mono text-muted-foreground pb-2 uppercase tracking-wide">Worker / ID</th>
                      <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide">Hours</th>
                      <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide">DAC-hrs</th>
                      <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide">% ALI</th>
                      <th className="text-right font-mono text-muted-foreground pb-2 uppercase tracking-wide">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workerResults.map(w => {
                      const status = w.dach >= ACTION_LEVEL_DACH ? { label: "ACTION", color: "text-red-400" }
                        : w.dach >= INVESTIGATION_DACH ? { label: "INVEST.", color: "text-secondary" }
                        : w.dach >= AIRBORNE_RA_THRESHOLD_DACH ? { label: "MONITOR", color: "text-yellow-400" }
                        : { label: "OK", color: "text-primary" };
                      return (
                        <tr key={w.id} className="border-b border-border/30">
                          <td className="py-2 text-foreground font-medium">{w.name}</td>
                          <td className="py-2 text-right font-mono text-muted-foreground">{w.hrs.toFixed(2)}</td>
                          <td className="py-2 text-right font-mono text-foreground font-bold">{fmtDACh(w.dach)}</td>
                          <td className="py-2 text-right font-mono text-muted-foreground">{w.pctALI.toFixed(3)}%</td>
                          <td className={`py-2 text-right font-mono font-bold text-[10px] ${status.color}`}>{status.label}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border">
                      <td className="pt-2 text-foreground font-bold text-xs">COLLECTIVE TOTAL</td>
                      <td className="pt-2 text-right font-mono text-muted-foreground">{totalHours.toFixed(2)}</td>
                      <td className="pt-2 text-right font-mono text-primary font-bold">{fmtDACh(collectiveDach)}</td>
                      <td className="pt-2 text-right font-mono text-muted-foreground">{((collectiveDach / ANNUAL_LIMIT_DACH) * 100).toFixed(3)}%</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Summary stats */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Max Individual DAC-hrs", value: fmtDACh(maxIndividualDach), sub: `of 2,000 ALI limit`, color: maxIndividualDach >= ACTION_LEVEL_DACH ? "text-red-400" : "text-foreground" },
                { label: "Collective DAC-hrs", value: fmtDACh(collectiveDach), sub: `${workers.length} worker${workers.length !== 1 ? "s" : ""} × ${totalHours.toFixed(1)} hrs total`, color: "text-foreground" },
                { label: "% of Annual ALI", value: `${((maxIndividualDach / ANNUAL_LIMIT_DACH) * 100).toFixed(3)}%`, sub: `2,000 DAC-hrs = 1 ALI`, color: "text-foreground" },
                { label: "Airborne RA Threshold", value: dacFraction > 0 ? (dacFraction >= 0.1 ? "EXCEEDED" : "Not reached") : "—", sub: "≥ 0.1 DAC triggers posting", color: dacFraction >= 0.1 ? "text-red-400" : "text-primary" },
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
                {
                  test: isAirborneRA,
                  label: "10 CFR 835.603(d) — Airborne Radioactivity Area",
                  msg: "Concentration ≥ 0.1 DAC. POSTING REQUIRED. Entry requires dosimetry and air monitoring. Respiratory protection evaluation required per 10 CFR 835.702.",
                  bad: true,
                },
                {
                  test: isWeeklyActionTrigger,
                  label: "10 CFR 835.603(d) — Weekly DAC-hour threshold",
                  msg: "One or more workers could accumulate ≥ 12 DAC-hours in a working week. Airborne Radioactivity Area posting required.",
                  bad: true,
                },
                {
                  test: isInvestigation,
                  label: "ALARA Investigation Level (Facility-Specific)",
                  msg: "Individual DAC-hours exceed typical investigation level (40 DAC-hrs). Supervisor notification and ALARA review recommended per facility RCM.",
                  bad: true,
                },
                {
                  test: isAction,
                  label: "ALARA Action Level",
                  msg: "Individual DAC-hours exceed typical action level (100 DAC-hrs). Immediate ALARA review, dose reduction controls, and management notification required.",
                  bad: true,
                },
                {
                  test: !isAirborneRA && !isWeeklyActionTrigger && !isInvestigation,
                  label: "10 CFR 835 — No posting threshold exceeded",
                  msg: "Measured concentration and calculated DAC-hours are below regulatory posting thresholds. Continue routine air monitoring and ALARA practices.",
                  bad: false,
                },
              ].filter(r => r.test).map(r => (
                <div key={r.label} className={`flex items-start gap-2 p-2 rounded-lg ${r.bad ? "bg-red-500/5 border border-red-500/20" : "bg-primary/5 border border-primary/20"}`}>
                  {r.bad
                    ? <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                    : <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                  }
                  <div>
                    <p className={`font-bold ${r.bad ? "text-red-400" : "text-primary"}`}>{r.label}</p>
                    <p className="text-muted-foreground mt-0.5 leading-relaxed">{r.msg}</p>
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
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-3 py-2 rounded-lg font-bold hover:bg-primary/90 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
          </div>

          {/* Report content */}
          <div className="border border-border rounded-xl overflow-hidden text-xs">
            {/* Report header */}
            <div className="bg-muted/30 px-4 py-3 grid grid-cols-2 gap-x-8 gap-y-1 border-b border-border">
              <div className="col-span-2 text-sm font-bold text-foreground mb-1">
                AIRBORNE RADIOACTIVITY MONITORING REPORT — DAC-HOUR RECORD
              </div>
              {[
                ["Facility / Project", facility || "—"],
                ["Survey Location", location || "—"],
                ["Survey Date", surveyDate],
                ["HP / Sampler", samplerName || "—"],
                ["Sample Duration", sampleDuration ? `${sampleDuration} min` : "—"],
                ["Flow Rate", flowRate ? `${flowRate} L/min` : "—"],
                ["Radionuclide", `${nuclide.symbol} — ${nuclide.name}`],
                ["Chemical Form", nuclide.form],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-muted-foreground w-36 shrink-0">{k}:</span>
                  <span className="text-foreground font-medium">{v}</span>
                </div>
              ))}
            </div>

            {/* Concentrations */}
            <div className="px-4 py-3 border-b border-border grid grid-cols-2 gap-x-8 gap-y-1">
              <div className="col-span-2 font-bold text-foreground mb-1">Air Concentration Results</div>
              {[
                ["Measured Concentration", concUciMlCalc > 0 ? `${fmtSci(concUciMlCalc)} μCi/mL` : "Not entered"],
                ["10 CFR 835 App. A DAC", `${fmtSci(nuclide.dac)} μCi/mL`],
                ["DAC Fraction (C/DAC)", concUciMlCalc > 0 ? fmtSci(dacFraction) : "—"],
                ["Airborne RA Area?", isAirborneRA ? "YES — POSTING REQUIRED (≥ 0.1 DAC)" : "No (< 0.1 DAC)"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-muted-foreground w-44 shrink-0">{k}:</span>
                  <span className={`font-medium ${k === "Airborne RA Area?" && isAirborneRA ? "text-red-400 font-bold" : "text-foreground"}`}>{v}</span>
                </div>
              ))}
            </div>

            {/* Worker table in report */}
            <div className="px-4 py-3 border-b border-border">
              <div className="font-bold text-foreground mb-2">DAC-Hour Calculations (per worker)</div>
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border">
                    {["Worker / Badge ID", "Time in Area (hrs)", "DAC Fraction", "DAC-hours", "% ALI (2000 DAC-hrs)", "Status"].map(h => (
                      <th key={h} className="text-left font-mono text-muted-foreground pb-1.5 pr-4 uppercase tracking-wide text-[9px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {workerResults.map(w => (
                    <tr key={w.id} className="border-b border-border/30">
                      <td className="py-1.5 pr-4 text-foreground">{w.name}</td>
                      <td className="py-1.5 pr-4 font-mono">{w.hrs.toFixed(2)}</td>
                      <td className="py-1.5 pr-4 font-mono">{concUciMlCalc > 0 ? fmtSci(dacFraction) : "—"}</td>
                      <td className="py-1.5 pr-4 font-mono font-bold text-foreground">{fmtDACh(w.dach)}</td>
                      <td className="py-1.5 pr-4 font-mono">{w.pctALI.toFixed(4)}%</td>
                      <td className="py-1.5 font-mono font-bold">{
                        w.dach >= ACTION_LEVEL_DACH ? "ACTION LEVEL"
                        : w.dach >= INVESTIGATION_DACH ? "INVESTIGATION"
                        : w.dach >= AIRBORNE_RA_THRESHOLD_DACH ? "MONITOR"
                        : "Below threshold"
                      }</td>
                    </tr>
                  ))}
                  <tr className="font-bold border-t border-border">
                    <td className="pt-2 text-foreground">COLLECTIVE TOTAL ({workers.length} workers)</td>
                    <td className="pt-2 font-mono">{totalHours.toFixed(2)}</td>
                    <td />
                    <td className="pt-2 font-mono text-primary">{fmtDACh(collectiveDach)}</td>
                    <td className="pt-2 font-mono">{((collectiveDach / ANNUAL_LIMIT_DACH) * 100).toFixed(4)}%</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Regulatory summary in report */}
            <div className="px-4 py-3 border-b border-border text-[11px]">
              <div className="font-bold text-foreground mb-1">Regulatory Summary</div>
              <div className="space-y-0.5 text-muted-foreground">
                <p>• DAC source: 10 CFR 835 Appendix A, Table 1 — {nuclide.form}</p>
                <p>• Posting threshold: ≥ 0.1 DAC or ≥ 12 DAC-hours per working week (10 CFR 835.603(d))</p>
                <p>• Annual Limit on Intake (ALI) = 2,000 DAC-hours (10 CFR 835.2 definition)</p>
                <p>• DAC-hours = (C/DAC) × occupancy time (hours) per 10 CFR 835.209</p>
                <p>• Collective DAC-hours used for ALARA optimization and team dose tracking</p>
                <p>• Note: DCGL values in this tool are reference values from 10 CFR 835 App. A; verify against current facility-specific Radiological Control Manual (RCM)</p>
              </div>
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
            Generated by Kojie AI — Nuclear Decommissioning Tools · kojie.works · {new Date().toLocaleDateString()}
            <br />
            This report is a calculation aid only. All results must be verified by a qualified Radiation Protection professional before use in an official record.
            DAC values from 10 CFR 835 Appendix A — confirm against current edition of the regulation.
          </p>
        </div>

        {/* Reference info card */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Info className="w-4 h-4 text-primary" /> About DAC and DAC-Hours (10 CFR 835)
          </h3>
          <div className="grid sm:grid-cols-2 gap-4 text-xs text-muted-foreground leading-relaxed">
            <div className="space-y-2">
              <p><strong className="text-foreground">DAC (Derived Air Concentration)</strong> is the airborne concentration of a radionuclide that, if inhaled for a full working year (2,000 hours), would result in the Annual Limit on Intake (ALI) being received. DAC values are in μCi/mL (or Bq/m³).</p>
              <p><strong className="text-foreground">DAC-hours</strong> = (C ÷ DAC) × t. Example: breathing air at 0.5 DAC for 4 hours = 2 DAC-hours. The annual limit is 2,000 DAC-hours = 1 ALI.</p>
              <p><strong className="text-foreground">Collective DAC-hours</strong> = sum of individual DAC-hours for all workers in the radiological area — used for ALARA team dose optimization.</p>
            </div>
            <div className="space-y-2">
              <p><strong className="text-foreground">Airborne Radioactivity Area (10 CFR 835.603)</strong>: An area must be posted as an Airborne Radioactivity Area when airborne concentrations exceed 0.1 DAC, or where an individual without respiratory protection could receive ≥ 12 DAC-hours in a working week.</p>
              <p><strong className="text-foreground">10 CFR 835.702</strong>: Respiratory protection is required in Airborne Radioactivity Areas. The type of device (half-face APF 10, full-face APF 50, PAPR APF 50, SCBA APF 10,000) is selected based on the DAC fraction and required protection factor.</p>
              <p><strong className="text-foreground">Bioassay</strong>: Workers in Airborne Radioactivity Areas with alpha emitters (Pu, Am, Th, U) require periodic internal dosimetry (bioassay) per 10 CFR 835.402.</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
