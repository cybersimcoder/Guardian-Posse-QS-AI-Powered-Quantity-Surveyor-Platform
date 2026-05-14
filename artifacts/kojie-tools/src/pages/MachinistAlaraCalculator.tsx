import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Atom, AlertTriangle, CheckCircle, Info, ChevronDown, Radiation } from "lucide-react";

// ─── Nuclide Database ─────────────────────────────────────────────────────────
// DAC values from 10 CFR 20 Appendix B (insoluble / class W/Y compounds typical for metals)
// Gamma constants (Γ) in R·m²/(Ci·h) for point-source dose estimate

interface NuclideData {
  name: string;
  category: string;
  gammaConstant: number;   // R·m²/(Ci·h) — 0 for pure beta/alpha
  dacUCiML: number;        // µCi/mL inhalation DAC
  halfLife: string;
  emissionType: string;
  origin: string;
  toxClass: "low" | "medium" | "high" | "extreme";
  notes: string;
}

const NUCLIDES: Record<string, NuclideData> = {
  "Co-60": {
    name: "Cobalt-60",
    category: "Activation Product",
    gammaConstant: 1.32,
    dacUCiML: 2e-7,
    halfLife: "5.27 y",
    emissionType: "β/γ (strong γ)",
    origin: "Activated steel near reactor core",
    toxClass: "medium",
    notes: "Most common activation product in structural steel. Strong gamma — external dose often dominates.",
  },
  "Ni-63": {
    name: "Nickel-63",
    category: "Activation Product",
    gammaConstant: 0.0,
    dacUCiML: 4e-5,
    halfLife: "100 y",
    emissionType: "β only",
    origin: "Activated nickel/stainless steel",
    toxClass: "low",
    notes: "Pure beta — no external gamma hazard. Airborne inhalation is primary concern during grinding.",
  },
  "Fe-55": {
    name: "Iron-55",
    category: "Activation Product",
    gammaConstant: 0.0,
    dacUCiML: 3e-6,
    halfLife: "2.73 y",
    emissionType: "EC / soft X-ray",
    origin: "Activated carbon & stainless steel",
    toxClass: "low",
    notes: "Extremely low-energy X-rays — essentially no external dose. Inhalation is the route of concern.",
  },
  "Cs-137": {
    name: "Cesium-137",
    category: "Fission Product",
    gammaConstant: 0.33,
    dacUCiML: 1e-7,
    halfLife: "30.1 y",
    emissionType: "β/γ",
    origin: "Coolant contamination, fuel remnants",
    toxClass: "medium",
    notes: "Common in primary coolant piping and heat exchangers. Both external and internal pathways significant.",
  },
  "Sr-90": {
    name: "Strontium-90",
    category: "Fission Product",
    gammaConstant: 0.0,
    dacUCiML: 3e-9,
    halfLife: "28.8 y",
    emissionType: "β only (high energy)",
    origin: "Fission product — fuel damage indicators",
    toxClass: "high",
    notes: "Bone-seeker — very low DAC. No gamma, but airborne control critical. Bremsstrahlung possible at high activity.",
  },
  "Pu-239": {
    name: "Plutonium-239",
    category: "Transuranic",
    gammaConstant: 0.001,
    dacUCiML: 2e-12,
    halfLife: "24,100 y",
    emissionType: "α / weak γ",
    origin: "MOX fuel, fast reactor systems",
    toxClass: "extreme",
    notes: "Most restrictive common nuclide. Alpha — no external gamma hazard, but inhalation DAC is 2×10⁻¹² µCi/mL. Wet cutting is non-negotiable.",
  },
  "U-235": {
    name: "Uranium-235",
    category: "Special Nuclear Material",
    gammaConstant: 0.05,
    dacUCiML: 3e-10,
    halfLife: "7.04×10⁸ y",
    emissionType: "α / γ",
    origin: "Enriched fuel components",
    toxClass: "high",
    notes: "Chemical kidney toxicity in addition to radiological hazard. DAC based on inhalation Class W.",
  },
  "U-nat": {
    name: "Natural Uranium",
    category: "Source Material",
    gammaConstant: 0.02,
    dacUCiML: 6e-10,
    halfLife: "4.47×10⁹ y",
    emissionType: "α / weak γ",
    origin: "Depleted/natural uranium shielding, counterweights",
    toxClass: "high",
    notes: "Kidney toxin — chemical hazard often exceeds radiological. Flood coolant mandatory.",
  },
  "C-14": {
    name: "Carbon-14",
    category: "Activation Product",
    gammaConstant: 0.0,
    dacUCiML: 4e-6,
    halfLife: "5,730 y",
    emissionType: "β only (low energy)",
    origin: "Graphite-moderated reactors (AGR, Magnox)",
    toxClass: "low",
    notes: "Relevant for graphite machining during gas-cooled reactor D&D. Low-energy beta.",
  },
};

// ─── Operation Resuspension Factors ───────────────────────────────────────────
// Fraction of contaminated SURFACE AREA activity that becomes airborne (dimensionless)
// Based on NUREG/CR-6849 and MARSSIM supplemental data for machining operations

interface OperationData {
  label: string;
  resuspensionFactor: number;
  chipType: string;
  particleSize: string;
  notes: string;
}

const OPERATIONS: Record<string, OperationData> = {
  turning: {
    label: "OD Turning / Facing",
    resuspensionFactor: 5e-5,
    chipType: "Continuous ribbon chip",
    particleSize: "> 100 µm (mostly)",
    notes: "Lowest airborne generation — continuous chip captures most activity. Flood coolant highly effective.",
  },
  boring: {
    label: "Boring / ID Turning",
    resuspensionFactor: 8e-5,
    chipType: "Continuous / segmented chip",
    particleSize: "> 50 µm",
    notes: "Slightly higher than OD turning due to confined chip zone. Flood with directed nozzle recommended.",
  },
  milling: {
    label: "Face / End Milling",
    resuspensionFactor: 2e-4,
    chipType: "Segmented / comma chip",
    particleSize: "10–100 µm",
    notes: "Interrupted cut fractures chips — higher fines fraction than turning. Flood coolant strongly recommended.",
  },
  drilling: {
    label: "Drilling",
    resuspensionFactor: 3e-4,
    chipType: "Helix chip / fines",
    particleSize: "10–100 µm",
    notes: "Drill flutes can eject contaminated chips axially. Through-coolant drill or flood required.",
  },
  sawing: {
    label: "Band / Abrasive Sawing",
    resuspensionFactor: 6e-4,
    chipType: "Fine swarf / fines",
    particleSize: "5–50 µm",
    notes: "Higher fines content than milling. Wet saw with containment pan strongly recommended.",
  },
  grinding: {
    label: "Surface / Cylindrical Grinding",
    resuspensionFactor: 2e-3,
    chipType: "Grinding swarf / PM2.5",
    particleSize: "0.5–10 µm (respirable)",
    notes: "HIGHEST airborne generation — produces respirable particles. Flood with LEV or vacuum extraction essential.",
  },
  tapping: {
    label: "Tapping / Thread Milling",
    resuspensionFactor: 1e-5,
    chipType: "Small broken chips",
    particleSize: "> 100 µm",
    notes: "Low material removal rate — usually low hazard. Flood with tapping compound recommended.",
  },
};

// ─── Coolant / Control Reduction Factors ─────────────────────────────────────
// Fraction of generated airborne activity that REACHES the breathing zone

interface ControlData {
  label: string;
  reductionFactor: number;
  description: string;
}

const CONTROLS: Record<string, ControlData> = {
  dry: {
    label: "Dry Cutting (No Coolant)",
    reductionFactor: 1.0,
    description: "All generated particulate reaches breathing zone. Not acceptable for contaminated material.",
  },
  mist: {
    label: "Coolant Mist / Spray",
    reductionFactor: 0.30,
    description: "Mist suppresses coarser particles but fine fraction still escapes. Use only with LEV.",
  },
  flood: {
    label: "Flood Coolant",
    reductionFactor: 0.05,
    description: "Significantly captures chips and wets-down fines. Standard minimum control for activated metals.",
  },
  flood_lev: {
    label: "Flood Coolant + Local Exhaust Ventilation",
    reductionFactor: 0.01,
    description: "Best practice for medium-activity contaminated components. LEV captures chip ejection zone.",
  },
  vacuum: {
    label: "Vacuum Extraction at Source",
    reductionFactor: 0.003,
    description: "Highest control level — captures swarf/fines at generation point. Required for grinding Pu/Am.",
  },
};

// ─── Risk Classification ──────────────────────────────────────────────────────
type RiskLevel = "minimal" | "low" | "moderate" | "high" | "extreme";

function classifyRisk(tedeMrem: number, dacHours: number, doseRateMremHr: number): RiskLevel {
  if (tedeMrem < 1 && dacHours < 0.1 && doseRateMremHr < 1) return "minimal";
  if (tedeMrem < 5 && dacHours < 1.0 && doseRateMremHr < 2) return "low";
  if (tedeMrem < 25 && dacHours < 8 && doseRateMremHr < 10) return "moderate";
  if (tedeMrem < 100 && dacHours < 40 && doseRateMremHr < 50) return "high";
  return "extreme";
}

const RISK_META: Record<RiskLevel, { label: string; color: string; bg: string; border: string; icon: React.ReactNode; action: string }> = {
  minimal:  { label: "Minimal Risk",  color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", icon: <CheckCircle className="w-5 h-5" />, action: "Routine controls adequate. Document in RWP. Standard dosimetry." },
  low:      { label: "Low Risk",      color: "text-primary",     bg: "bg-primary/10",     border: "border-primary/30",     icon: <CheckCircle className="w-5 h-5" />, action: "Standard RWP controls. Flood coolant required. HP pre-job survey." },
  moderate: { label: "Moderate Risk", color: "text-yellow-400",  bg: "bg-yellow-500/10",  border: "border-yellow-500/30",  icon: <AlertTriangle className="w-5 h-5" />, action: "HP oversight required. Step-and-wait dose rate survey. Bioassay if alpha/Sr-90. Consider step-cutting to reduce activity per pass." },
  high:     { label: "High Risk",     color: "text-orange-400",  bg: "bg-orange-500/10",  border: "border-orange-500/30",  icon: <AlertTriangle className="w-5 h-5" />, action: "Work stop — HP and RSO review before proceeding. Whole-body dosimetry. Air sampling during the cut. Consider remote machining or decon first." },
  extreme:  { label: "STOP — Do Not Proceed", color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30", icon: <Radiation className="w-5 h-5" />, action: "Unacceptable dose projection. RSO authorization mandatory. Re-engineer the operation: decon first, remote tooling, shielding, or reduce activity before machining." },
};

// ─── Helper ───────────────────────────────────────────────────────────────────
function n(s: string): number { const v = parseFloat(s); return isNaN(v) ? 0 : v; }
function fmtMrem(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(2)} rem`;
  if (v >= 0.1)  return `${v.toFixed(2)} mrem`;
  return `${(v * 1000).toFixed(1)} µrem`;
}
function fmtSci(v: number, dp = 2): string {
  if (v === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(v)));
  const mantissa = v / Math.pow(10, exp);
  return `${mantissa.toFixed(dp)}×10${sup(exp)}`;
}
function sup(n: number): string {
  const map: Record<string, string> = { "0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","-":"⁻" };
  return String(n).split("").map(c => map[c] ?? c).join("");
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function MachinistAlaraCalculator() {
  const [nuclideKey, setNuclideKey]         = useState("Co-60");
  const [activityMode, setActivityMode]     = useState<"surface" | "bulk">("surface");
  const [surfaceActivity, setSurfaceActivity] = useState("50000");   // dpm/100cm²
  const [bulkActivity, setBulkActivity]     = useState("0.5");       // µCi/g
  const [contaminatedArea, setContaminatedArea] = useState("500");   // cm²
  const [componentMass, setComponentMass]   = useState("1000");      // g
  const [distanceFt, setDistanceFt]         = useState("3");         // feet
  const [operationKey, setOperationKey]     = useState("turning");
  const [durationHr, setDurationHr]         = useState("4");         // hours
  const [controlKey, setControlKey]         = useState("flood");
  const [units, setUnits]                   = useState<"imperial" | "si">("imperial");

  const nuclide   = NUCLIDES[nuclideKey];
  const operation = OPERATIONS[operationKey];
  const control   = CONTROLS[controlKey];

  const results = useMemo(() => {
    const dur  = n(durationHr);
    const dist_m = n(distanceFt) * 0.3048;

    // ── 1. Total activity on workpiece ────────────────────────────────────────
    let totalActivityUCi = 0;
    if (activityMode === "surface") {
      // dpm/100cm² → µCi/cm²: divide by 2.22e6 dpm/µCi, then by 100 cm² reference area
      const actPerCm2 = n(surfaceActivity) / 2.22e6 / 100;
      totalActivityUCi = actPerCm2 * n(contaminatedArea);
    } else {
      totalActivityUCi = n(bulkActivity) * n(componentMass);
    }
    const totalActivityCi = totalActivityUCi / 1e6;

    // ── 2. External dose (gamma) ──────────────────────────────────────────────
    // Point-source approximation: dose_rate (R/hr) = Γ × A(Ci) / r²(m²)
    // 1 R ≈ 1 rem for gamma → mrem/hr = Γ × A(Ci) / r² × 1000
    const doseRateMremHr = dist_m > 0
      ? nuclide.gammaConstant * totalActivityCi / (dist_m * dist_m) * 1000
      : 0;
    const externalDoseMrem = doseRateMremHr * dur;

    // ── 3. Airborne / internal dose ───────────────────────────────────────────
    // Fraction of surface activity becoming airborne
    const airborneUCi = totalActivityUCi * operation.resuspensionFactor * control.reductionFactor;

    // Breathing zone concentration (conservative — all airborne inhaled by worker)
    // Breathing rate: 1.2 m³/hr = 1.2×10⁶ mL/hr
    const breathingVolumeMl = dur * 1.2e6;
    const concentrationUCiML = breathingVolumeMl > 0 ? airborneUCi / breathingVolumeMl : 0;

    // DAC fraction and DAC-hours
    const dacFraction = concentrationUCiML / nuclide.dacUCiML;
    const dacHours    = dacFraction * dur;

    // Committed Effective Dose Equivalent (CEDE)
    // 1 DAC × 2000 h = ALI = 5000 mrem CEDE (50 mSv)
    const internalDoseMrem = (dacHours / 2000) * 5000;

    // ── 4. TEDE ───────────────────────────────────────────────────────────────
    const tedeMrem = externalDoseMrem + internalDoseMrem;

    // ── 5. Annual limit fractions ─────────────────────────────────────────────
    const tedeAnnualPct  = (tedeMrem / 5000) * 100;  // 5 rem TEDE limit
    const dacHrsAnnualPct = (dacHours / 2000) * 100;  // 2000 DAC-h/yr limit

    // ── 6. Stay time to 100 mrem (25% quarterly) ─────────────────────────────
    const totalRateMremHr = dur > 0 ? tedeMrem / dur : 0;
    const stayTimeTo100mrem = totalRateMremHr > 0 ? 100 / totalRateMremHr : Infinity;

    // ── 7. Risk classification ────────────────────────────────────────────────
    const risk = classifyRisk(tedeMrem, dacHours, doseRateMremHr);

    return {
      totalActivityUCi, totalActivityCi,
      doseRateMremHr, externalDoseMrem,
      airborneUCi, concentrationUCiML, dacFraction, dacHours,
      internalDoseMrem, tedeMrem,
      tedeAnnualPct, dacHrsAnnualPct,
      stayTimeTo100mrem, totalRateMremHr,
      risk,
    };
  }, [nuclideKey, activityMode, surfaceActivity, bulkActivity, contaminatedArea,
      componentMass, distanceFt, operationKey, durationHr, controlKey]);

  const risk = RISK_META[results.risk];

  function InputLabel({ children }: { children: React.ReactNode }) {
    return <label className="block text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-1">{children}</label>;
  }
  function Select({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
    return (
      <div className="relative">
        <select value={value} onChange={e => onChange(e.target.value)}
          className="w-full appearance-none px-3 py-2.5 rounded-lg bg-card border border-border text-foreground text-sm focus:outline-none focus:border-primary/60 transition-colors pr-8">
          {children}
        </select>
        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
      </div>
    );
  }
  function NumberInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    return (
      <input type="number" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full px-3 py-2.5 rounded-lg bg-card border border-border text-foreground text-sm focus:outline-none focus:border-primary/60 transition-colors" />
    );
  }

  return (
    <>
      <SiteMeta
        title="ALARA Machining Risk Calculator — Machine Shop × Nuclear D&D | Kojie Tools"
        description="Calculate external dose, airborne DAC-hours, and TEDE for machining radioactively contaminated components during nuclear decommissioning. 10 CFR 20 compliant."
      />

      <div className="min-h-screen bg-background text-foreground">
        {/* ── Header ── */}
        <div className="border-b border-border bg-card/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "var(--clr-gold-bg)", border: "1px solid var(--clr-gold-border)" }}>
                <Atom className="w-5 h-5" style={{ color: "var(--clr-gold)" }} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-display font-black text-foreground">ALARA Machining Risk Calculator</h1>
                  <span className="text-[13px] font-mono font-bold uppercase px-2 py-0.5 rounded-full"
                    style={{ background: "var(--clr-gold-bg)", color: "var(--clr-gold)", border: "1px solid var(--clr-gold-border)" }}>
                    Machine Shop × Nuclear D&amp;D
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
                  External dose, airborne DAC-hours, and TEDE estimate for machining radioactively contaminated components during decommissioning and decontamination operations. Radionuclide data from <span className="font-mono text-xs text-primary">10 CFR 20 Appendix B</span>.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* ═══════════════ LEFT — INPUTS ═══════════════ */}
            <div className="lg:col-span-1 space-y-4">

              {/* Radionuclide */}
              <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Radionuclide</p>
                <div>
                  <InputLabel>Contaminant</InputLabel>
                  <Select value={nuclideKey} onChange={setNuclideKey}>
                    <optgroup label="Activation Products">
                      {Object.entries(NUCLIDES).filter(([,v]) => v.category === "Activation Product").map(([k,v]) =>
                        <option key={k} value={k}>{k} — {v.name}</option>
                      )}
                    </optgroup>
                    <optgroup label="Fission Products">
                      {Object.entries(NUCLIDES).filter(([,v]) => v.category === "Fission Product").map(([k,v]) =>
                        <option key={k} value={k}>{k} — {v.name}</option>
                      )}
                    </optgroup>
                    <optgroup label="Transuranic / SNM / Source">
                      {Object.entries(NUCLIDES).filter(([,v]) => ["Transuranic","Special Nuclear Material","Source Material"].includes(v.category)).map(([k,v]) =>
                        <option key={k} value={k}>{k} — {v.name}</option>
                      )}
                    </optgroup>
                  </Select>
                </div>
                <div className="rounded-lg bg-background/60 border border-border/60 p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Half-life</span>
                    <span className="font-mono text-foreground">{nuclide.halfLife}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Emission</span>
                    <span className="font-mono text-foreground">{nuclide.emissionType}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">DAC (inh.)</span>
                    <span className="font-mono text-foreground">{fmtSci(nuclide.dacUCiML)} µCi/mL</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Γ constant</span>
                    <span className="font-mono text-foreground">{nuclide.gammaConstant > 0 ? `${nuclide.gammaConstant} R·m²/Ci·h` : "N/A (no γ)"}</span>
                  </div>
                  <p className="text-muted-foreground pt-1 border-t border-border/40">{nuclide.notes}</p>
                </div>
              </div>

              {/* Activity */}
              <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Component Activity</p>
                <div className="flex rounded-lg overflow-hidden border border-border text-xs font-mono">
                  <button onClick={() => setActivityMode("surface")}
                    className={`flex-1 py-2 transition-colors ${activityMode === "surface" ? "bg-primary text-primary-foreground font-bold" : "bg-card text-muted-foreground hover:text-foreground"}`}>
                    Surface
                  </button>
                  <button onClick={() => setActivityMode("bulk")}
                    className={`flex-1 py-2 transition-colors ${activityMode === "bulk" ? "bg-primary text-primary-foreground font-bold" : "bg-card text-muted-foreground hover:text-foreground"}`}>
                    Bulk (µCi/g)
                  </button>
                </div>

                {activityMode === "surface" ? (
                  <>
                    <div>
                      <InputLabel>Surface Activity (dpm / 100 cm²)</InputLabel>
                      <NumberInput value={surfaceActivity} onChange={setSurfaceActivity} placeholder="e.g. 50000" />
                      <p className="text-[13px] text-muted-foreground mt-1">NRC decon criterion: 5,000 dpm/100cm² (beta/gamma); 100 dpm/100cm² (alpha)</p>
                    </div>
                    <div>
                      <InputLabel>Contaminated Surface Area (cm²)</InputLabel>
                      <NumberInput value={contaminatedArea} onChange={setContaminatedArea} placeholder="e.g. 500" />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <InputLabel>Bulk Activity (µCi / g)</InputLabel>
                      <NumberInput value={bulkActivity} onChange={setBulkActivity} placeholder="e.g. 0.5" />
                      <p className="text-[13px] text-muted-foreground mt-1">From specific activity measurement or gamma spec assay</p>
                    </div>
                    <div>
                      <InputLabel>Component Mass (g)</InputLabel>
                      <NumberInput value={componentMass} onChange={setComponentMass} placeholder="e.g. 1000" />
                    </div>
                  </>
                )}
              </div>

              {/* Machining setup */}
              <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Machining Setup</p>
                <div>
                  <InputLabel>Operation Type</InputLabel>
                  <Select value={operationKey} onChange={setOperationKey}>
                    {Object.entries(OPERATIONS).map(([k,v]) =>
                      <option key={k} value={k}>{v.label}</option>
                    )}
                  </Select>
                  <p className="text-[13px] text-muted-foreground mt-1">
                    Chip: {operation.chipType} · Particle size: {operation.particleSize}
                  </p>
                </div>
                <div>
                  <InputLabel>Coolant / Engineering Controls</InputLabel>
                  <Select value={controlKey} onChange={setControlKey}>
                    {Object.entries(CONTROLS).map(([k,v]) =>
                      <option key={k} value={k}>{v.label}</option>
                    )}
                  </Select>
                  <p className="text-[13px] text-muted-foreground mt-1">{control.description}</p>
                </div>
                <div>
                  <InputLabel>Worker Distance from Workpiece (ft)</InputLabel>
                  <NumberInput value={distanceFt} onChange={setDistanceFt} placeholder="e.g. 3" />
                  <p className="text-[13px] text-muted-foreground mt-1">Applies to external gamma dose only</p>
                </div>
                <div>
                  <InputLabel>Machining Duration (hours)</InputLabel>
                  <NumberInput value={durationHr} onChange={setDurationHr} placeholder="e.g. 4" />
                </div>
              </div>
            </div>

            {/* ═══════════════ RIGHT — RESULTS ═══════════════ */}
            <div className="lg:col-span-2 space-y-4">

              {/* Risk Banner */}
              <div className={`rounded-xl border p-4 ${risk.bg} ${risk.border}`}>
                <div className="flex items-center gap-3 mb-2">
                  <span className={risk.color}>{risk.icon}</span>
                  <span className={`font-display font-black text-lg ${risk.color}`}>{risk.label}</span>
                  <span className="text-xs text-muted-foreground font-mono ml-auto">TEDE: {fmtMrem(results.tedeMrem)}</span>
                </div>
                <p className="text-sm text-foreground/80">{risk.action}</p>
              </div>

              {/* Dose Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* External */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-1">External Dose</p>
                  <p className="text-2xl font-display font-black text-foreground">{fmtMrem(results.externalDoseMrem)}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {results.doseRateMremHr.toFixed(3)} mrem/hr at {n(distanceFt)} ft
                  </p>
                  {nuclide.gammaConstant === 0 && (
                    <p className="text-[13px] text-primary mt-1.5 font-mono">No γ — external dose negligible</p>
                  )}
                </div>
                {/* Internal */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Internal Dose (CEDE)</p>
                  <p className="text-2xl font-display font-black text-foreground">{fmtMrem(results.internalDoseMrem)}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {results.dacHours.toExponential(2)} DAC-hours
                  </p>
                  <p className="text-[13px] text-muted-foreground mt-1 font-mono">
                    {results.dacHrsAnnualPct.toFixed(2)}% of 2000 DAC-h/yr limit
                  </p>
                </div>
                {/* TEDE */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-1">TEDE (Total)</p>
                  <p className="text-2xl font-display font-black" style={{ color: "var(--clr-ok)" }}>{fmtMrem(results.tedeMrem)}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {results.tedeAnnualPct.toFixed(3)}% of 5 rem/yr limit
                  </p>
                  {results.stayTimeTo100mrem < 999 && (
                    <p className="text-[13px] text-muted-foreground mt-1 font-mono">
                      Stay time → 100 mrem: {results.stayTimeTo100mrem.toFixed(1)} hr
                    </p>
                  )}
                </div>
              </div>

              {/* Airborne Detail */}
              <div className="bg-card border border-border rounded-xl p-4">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-3">Airborne Pathway Detail</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <p className="text-muted-foreground mb-0.5">Total Workpiece Activity</p>
                    <p className="font-mono font-bold text-foreground">{fmtSci(results.totalActivityUCi, 3)} µCi</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Resuspension Factor</p>
                    <p className="font-mono font-bold text-foreground">{fmtSci(operation.resuspensionFactor)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Control Factor</p>
                    <p className="font-mono font-bold text-foreground">{control.reductionFactor}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Airborne Released</p>
                    <p className="font-mono font-bold text-foreground">{fmtSci(results.airborneUCi, 3)} µCi</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Breathing Zone Conc.</p>
                    <p className="font-mono font-bold text-foreground">{fmtSci(results.concentrationUCiML)} µCi/mL</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">DAC ({nuclideKey})</p>
                    <p className="font-mono font-bold text-foreground">{fmtSci(nuclide.dacUCiML)} µCi/mL</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">DAC Fraction</p>
                    <p className="font-mono font-bold text-foreground">{(results.dacFraction * 100).toExponential(2)}%</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">DAC-Hours</p>
                    <p className="font-mono font-bold text-foreground">{results.dacHours.toExponential(3)}</p>
                  </div>
                </div>
              </div>

              {/* Operation Notes */}
              <div className="bg-card border border-border rounded-xl p-4">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-3">Operation & Nuclide Notes</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-background/60 border border-border/60 p-3">
                    <p className="font-bold text-foreground mb-1">{operation.label}</p>
                    <p className="text-muted-foreground">{operation.notes}</p>
                  </div>
                  <div className="rounded-lg bg-background/60 border border-border/60 p-3">
                    <p className="font-bold text-foreground mb-1">{nuclide.name} — Typical Origin</p>
                    <p className="text-muted-foreground">{nuclide.origin}</p>
                  </div>
                </div>
              </div>

              {/* Control Hierarchy */}
              <div className="bg-card border border-border rounded-xl p-4">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-3">Engineering Control Comparison</p>
                <div className="space-y-2">
                  {Object.entries(CONTROLS).map(([k, ctrl]) => {
                    const airborne = results.totalActivityUCi * operation.resuspensionFactor * ctrl.reductionFactor;
                    const breathVol = n(durationHr) * 1.2e6;
                    const conc = breathVol > 0 ? airborne / breathVol : 0;
                    const dacFrac = conc / nuclide.dacUCiML;
                    const dacHrs = dacFrac * n(durationHr);
                    const intDose = (dacHrs / 2000) * 5000;
                    const extDose = results.externalDoseMrem;
                    const tede = extDose + intDose;
                    const riskLvl = classifyRisk(tede, dacHrs, results.doseRateMremHr);
                    const rMeta = RISK_META[riskLvl];
                    const isActive = k === controlKey;
                    return (
                      <button key={k} onClick={() => setControlKey(k)}
                        className={`w-full text-left rounded-lg border px-3 py-2 transition-colors ${isActive ? "border-primary/60 bg-primary/5" : "border-border bg-background/40 hover:border-border/80"}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {isActive && <div className="w-1.5 h-1.5 rounded-full bg-primary" />}
                            <span className="text-xs font-medium text-foreground">{ctrl.label}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-muted-foreground">{fmtMrem(tede)}</span>
                            <span className={`text-[13px] font-mono font-bold uppercase px-1.5 py-0.5 rounded ${rMeta.bg} ${rMeta.color}`}>{rMeta.label.split(" ")[0]}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Disclaimer */}
              <div className="flex items-start gap-2 text-xs text-muted-foreground rounded-lg border border-border/40 bg-background/40 p-3">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <p>
                  Conservative screening tool for ALARA planning purposes only. Uses point-source gamma approximation, 100% breathing zone model, and literature resuspension factors. Results must be validated by a Radiation Protection professional using actual air sampling, dose rate surveys, and site-specific bioassay data. Not a substitute for a written Radiological Work Permit (RWP).
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
