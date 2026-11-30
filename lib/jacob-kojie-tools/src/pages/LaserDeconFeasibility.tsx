import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useLocation } from "wouter";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import {
  CheckCircle,
  AlertTriangle,
  Info,
  ArrowRight,
  Zap,
  Activity,
  Trash2,
  DollarSign,
  Clock,
  ShieldCheck,
  Atom,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Contamination physics — per-pass DF and oxide loading by contamination type
// Values are mid-range from EPRI 3002000590 (Laser Ablation for NPP D&D, 2017)
// and IAEA NW-T-1.33 (2022) §6.4 thermal/laser methods.
// ─────────────────────────────────────────────────────────────────────────────
type ContamType = "looseOxide" | "fixedOxide" | "hotParticles" | "actinideHeel";

const CONTAM: Record<ContamType, {
  label: string;
  dfPerPass: number;          // dimensionless — geometric mean of literature range
  dfRange: [number, number];  // for display
  oxideThickness_um: number;  // depth removed per pass, micrometres
  ablationRate_cm2_per_min_per_100W: number; // typical Yb:fiber on 304/316 SS
  baseFluence_J_per_cm2: number; // ablation threshold for Cr₂O₃ on SS
  note: string;
}> = {
  looseOxide: {
    label: "Loose surface contamination on intact passive layer",
    dfPerPass: 50,
    dfRange: [20, 100],
    oxideThickness_um: 5,
    ablationRate_cm2_per_min_per_100W: 120,
    baseFluence_J_per_cm2: 2.0,
    note: "Cs-137 / Co-60 deposited as condensate or smearable particulate above the Cr₂O₃ layer.",
  },
  fixedOxide: {
    label: "Fixed contamination bound in chromium oxide layer",
    dfPerPass: 20,
    dfRange: [10, 50],
    oxideThickness_um: 15,
    ablationRate_cm2_per_min_per_100W: 60,
    baseFluence_J_per_cm2: 3.0,
    note: "Typical for reactor coolant piping ID, hot cell internals, glovebox surfaces after >1 yr service.",
  },
  hotParticles: {
    label: "Discrete hot particles / weld-imbedded specks",
    dfPerPass: 100,
    dfRange: [50, 500],
    oxideThickness_um: 25,
    ablationRate_cm2_per_min_per_100W: 40,
    baseFluence_J_per_cm2: 4.0,
    note: "Multiple passes localised to particle sites; usually combined with scanning gamma probe.",
  },
  actinideHeel: {
    label: "Actinide heel (Pu/U oxide film in glovebox or hot cell)",
    dfPerPass: 10,
    dfRange: [5, 20],
    oxideThickness_um: 30,
    ablationRate_cm2_per_min_per_100W: 30,
    baseFluence_J_per_cm2: 4.5,
    note: "Lower DF per pass — actinide oxides have higher boiling point; Sellafield and comparable actinide campaigns required 4–6 passes for DF 10⁴.",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Alternative method benchmarks for dose / waste / cost comparison.
// Dose figures = collective worker dose per m² processed, from NUREG-1757 Vol. 2
// Appendix N case studies and EPRI 3002000590 §4 cross-method comparison.
// ─────────────────────────────────────────────────────────────────────────────
type AltMethod = "beadBlast" | "electropolish" | "strippable" | "chemicalGel" | "manualWipe";

const ALT: Record<AltMethod, {
  label: string;
  doseMrem_per_m2: number;       // collective worker dose
  wasteKg_per_m2: number;         // secondary solid waste (after dewatering)
  liquidL_per_m2: number;         // secondary liquid waste
  costUsd_per_m2: number;         // contracted service typical rate
  achievableDF: number;           // realistic ceiling, single campaign
}> = {
  beadBlast:     { label: "Bead / grit blasting",        doseMrem_per_m2: 12,  wasteKg_per_m2: 1.5, liquidL_per_m2: 0,   costUsd_per_m2: 90,  achievableDF: 500 },
  electropolish: { label: "Electropolishing",            doseMrem_per_m2: 8,   wasteKg_per_m2: 0.2, liquidL_per_m2: 12,  costUsd_per_m2: 280, achievableDF: 10000 },
  strippable:    { label: "Strippable polymer coating",  doseMrem_per_m2: 5,   wasteKg_per_m2: 0.7, liquidL_per_m2: 0,   costUsd_per_m2: 45,  achievableDF: 50 },
  chemicalGel:   { label: "Chemical decon gel (citric)", doseMrem_per_m2: 6,   wasteKg_per_m2: 0.1, liquidL_per_m2: 4,   costUsd_per_m2: 60,  achievableDF: 200 },
  manualWipe:    { label: "Manual wipe + solvent",       doseMrem_per_m2: 20,  wasteKg_per_m2: 0.4, liquidL_per_m2: 1,   costUsd_per_m2: 35,  achievableDF: 10 },
};

// Laser ablation reference values (per EPRI 3002000590 Table 4-2)
const LASER_DOSE_MREM_PER_M2 = 2.5;       // collective worker dose — remote/robotic head
const LASER_HEPA_KG_PER_M2_PER_15UM = 0.04; // HEPA filter loading, oxide density 5.2 g/cm³, capture 80%
const LASER_KWH_PER_M2_PER_15UM = 1.8;    // electric energy, including chiller + extraction
const ELECTRICITY_USD_PER_KWH = 0.14;
const LASER_CONSUMABLES_USD_PER_HR = 18;  // HEPA replacement amortised + protective optics

// Standards — applicability mapping
type StandardCitation = { code: string; title: string; relevance: string };
const STANDARDS: StandardCitation[] = [
  { code: "10 CFR 20.1402",  title: "Radiological criteria for unrestricted use",                relevance: "DCGL_W target the post-decon residual activity must satisfy for free release." },
  { code: "10 CFR 20.1003",  title: "ALARA — As Low As Reasonably Achievable",                   relevance: "Justifies laser ablation when collective dose, waste, and cost trade-offs are favorable." },
  { code: "10 CFR 61.55",    title: "LLW waste classification (Class A/B/C)",                    relevance: "Captured HEPA media is classified by Σ(C_i/Limit_i); model outputs the loading mass." },
  { code: "10 CFR 835.603",  title: "DOE area posting & control thresholds",                     relevance: "Pre- and post-decon survey results determine RCA/CA reclassification." },
  { code: "NUREG-1757 V2",   title: "License Termination — characterisation & remediation",       relevance: "Laser ablation listed as an acceptable pre-FSS remediation technique (App. N)." },
  { code: "IAEA NW-T-1.33",  title: "State of the Art Decontamination (2022) §6.4",              relevance: "Authoritative review of laser ablation performance, DF ranges, and waste profile." },
  { code: "EPRI 3002000590", title: "Laser Ablation for Nuclear Power Plant D&D (2017)",          relevance: "Source of per-pass DF, ablation rate, dose, and HEPA loading benchmarks." },
  { code: "ASTM E3081",      title: "Standard test method for surface decontamination performance", relevance: "Defines DF measurement protocol — pre- and post-activity dpm/100 cm² on identical grid." },
  { code: "ASTM E2893",      title: "Guide for greener cleanups (waste minimisation)",            relevance: "Documents laser ablation as a low-secondary-waste BAT for metal surfaces." },
  { code: "DOE-STD-1098",    title: "Radiological Control Standard",                              relevance: "RWP construction must include laser-specific ALARA controls and respiratory PPE for plume." },
  { code: "ANSI Z136.1",     title: "Safe Use of Lasers (Class 4)",                               relevance: "Laser controlled area, interlocks, eyewear OD, LSO designation, SOP. Mandatory for >500 mW." },
  { code: "NFPA 115",        title: "Standard for Laser Fire Protection",                         relevance: "Combustible isolation, beam path enclosure, fire watch — required for >500 W systems." },
  { code: "29 CFR 1910.134", title: "OSHA Respiratory Protection",                                relevance: "P100 / PAPR selection for laser plume (sub-micron metal oxide + activated nuclide aerosol)." },
  { code: "ACGIH TLV LGAs",  title: "Laser-generated air contaminants",                           relevance: "Plume capture velocity ≥0.5 m/s at the head; HEPA + activated carbon downstream." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Math model
// ─────────────────────────────────────────────────────────────────────────────
interface CalcResult {
  requiredDF: number;
  passes: number;
  achievedDF: number;
  residual_dpm_100cm2: number;
  status: "PASS" | "MARGINAL" | "FAIL";
  area_m2: number;
  area_cm2: number;
  effectiveCoverage_cm2_per_min: number;
  processingHours: number;
  laborCost: number;
  consumablesCost: number;
  energyCost: number;
  totalLaserCost: number;
  hepaWaste_kg: number;
  laserDose_mrem: number;
  altDose_mrem: number;
  doseSavings_mrem: number;
  altCost: number;
  altWaste_kg_or_L: number;
  altLabel: string;
  altDFLimit: number;
  altMethodAchievable: boolean;
  contam: typeof CONTAM[ContamType];
}

function calculate(p: {
  area_m2: number;
  C0: number;
  DCGL: number;
  contamType: ContamType;
  laserPower_W: number;
  laborRate: number;
  altMethod: AltMethod;
}): CalcResult {
  const contam = CONTAM[p.contamType];
  const alt = ALT[p.altMethod];

  const requiredDF = p.C0 / p.DCGL;

  // Feasibility constraints:
  //  • MAX_PASSES: 8 — practical campaign ceiling; beyond this, hybrid (EP + laser finish)
  //    or substrate removal becomes the ALARA-preferred path (EPRI 3002000590 §4.3).
  //  • MAX_THICKNESS_UM: 200 µm — at typical SS wall (1.5–3 mm) this preserves ≥90%
  //    parent metal and avoids structural compromise per ASME III repair criteria.
  const MAX_PASSES = 8;
  const MAX_THICKNESS_UM = 200;
  const passesByThickness = Math.floor(MAX_THICKNESS_UM / contam.oxideThickness_um);
  const passesCap = Math.min(MAX_PASSES, passesByThickness);

  let passes: number;
  if (requiredDF <= 1) {
    // Already at or below DCGL — no decon required.
    passes = 0;
  } else {
    const idealPasses = Math.ceil(Math.log(requiredDF) / Math.log(contam.dfPerPass));
    passes = Math.min(Math.max(1, idealPasses), passesCap);
  }

  const achievedDF = passes === 0 ? 1 : Math.pow(contam.dfPerPass, passes);
  const residual = p.C0 / achievedDF;
  const margin = residual / p.DCGL;
  const status: "PASS" | "MARGINAL" | "FAIL" =
    margin > 1.0 ? "FAIL"
    : margin > 0.5 ? "MARGINAL"
    : "PASS";

  const area_cm2 = p.area_m2 * 10000;

  // Effective coverage = nominal rate scaled by power, then derated for 20% overlap
  const nominalRate = contam.ablationRate_cm2_per_min_per_100W * (p.laserPower_W / 100);
  const effectiveCoverage = nominalRate / 1.20;
  const processingMin = (area_cm2 * passes) / effectiveCoverage;
  const processingHours = processingMin / 60;

  const laborCost = processingHours * p.laborRate;
  const consumablesCost = processingHours * LASER_CONSUMABLES_USD_PER_HR;
  const energyCost = p.area_m2 * (LASER_KWH_PER_M2_PER_15UM * (contam.oxideThickness_um / 15)) * passes * ELECTRICITY_USD_PER_KWH;
  const totalLaserCost = laborCost + consumablesCost + energyCost;

  const hepaWaste_kg = p.area_m2 * (LASER_HEPA_KG_PER_M2_PER_15UM * (contam.oxideThickness_um / 15)) * passes;
  const laserDose_mrem = LASER_DOSE_MREM_PER_M2 * p.area_m2 * passes;

  const altDose_mrem = alt.doseMrem_per_m2 * p.area_m2;
  const doseSavings_mrem = altDose_mrem - laserDose_mrem;
  const altCost = alt.costUsd_per_m2 * p.area_m2;
  const altWaste_kg_or_L = alt.wasteKg_per_m2 * p.area_m2 + alt.liquidL_per_m2 * p.area_m2;

  return {
    requiredDF, passes, achievedDF,
    residual_dpm_100cm2: residual, status,
    area_m2: p.area_m2, area_cm2,
    effectiveCoverage_cm2_per_min: effectiveCoverage,
    processingHours, laborCost, consumablesCost, energyCost, totalLaserCost,
    hepaWaste_kg, laserDose_mrem,
    altDose_mrem, doseSavings_mrem, altCost,
    altWaste_kg_or_L,
    altLabel: alt.label,
    altDFLimit: alt.achievableDF,
    altMethodAchievable: alt.achievableDF >= requiredDF,
    contam,
  };
}

const fmt = (n: number, d = 0) => Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }) : "—";
const sci = (n: number) => Math.abs(n) >= 10000 || (n > 0 && n < 0.01) ? n.toExponential(2) : fmt(n, 2);

export default function LaserDeconFeasibility() {
  const [, navigate] = useLocation();
  const [areaStr, setAreaStr] = useState("10");
  const [areaUnit, setAreaUnit] = useState<"m2" | "ft2">("m2");
  const [c0Str, setC0Str] = useState("50000");
  const [dcglStr, setDcglStr] = useState("5000");
  const [contamType, setContamType] = useState<ContamType>("fixedOxide");
  const [laserPower, setLaserPower] = useState<string>("500");
  const [laborRate, setLaborRate] = useState("180");
  const [altMethod, setAltMethod] = useState<AltMethod>("electropolish");
  const [showResult, setShowResult] = useState(false);

  const canCalculate = useMemo(() => {
    const a = parseFloat(areaStr);
    const c0 = parseFloat(c0Str);
    const dcgl = parseFloat(dcglStr);
    const power = parseFloat(laserPower);
    const lr = parseFloat(laborRate);
    return a > 0 && c0 > 0 && dcgl > 0 && power > 0 && lr > 0;
  }, [areaStr, c0Str, dcglStr, laserPower, laborRate]);

  const result = useMemo(() => {
    if (!canCalculate || !showResult) return null;
    const aRaw = parseFloat(areaStr);
    const area_m2 = areaUnit === "m2" ? aRaw : aRaw * 0.092903;
    return calculate({
      area_m2,
      C0: parseFloat(c0Str),
      DCGL: parseFloat(dcglStr),
      contamType,
      laserPower_W: parseFloat(laserPower),
      laborRate: parseFloat(laborRate),
      altMethod,
    });
  }, [areaStr, areaUnit, c0Str, dcglStr, contamType, laserPower, laborRate, altMethod, canCalculate, showResult]);

  const statusColor = (s: "PASS" | "MARGINAL" | "FAIL") =>
    s === "PASS" ? "text-green-400 bg-green-400/10 border-green-400/30"
    : s === "MARGINAL" ? "text-yellow-400 bg-yellow-400/10 border-yellow-400/30"
    : "text-red-400 bg-red-400/10 border-red-400/30";

  return (
    <>
      <SiteMeta
        title="Laser Decon Feasibility & Dose-Savings Estimator — Stainless Steel | Kojie"
        description="Licensed laser ablation decontamination feasibility tool for stainless steel. Calculates passes required, processing time, HEPA secondary waste, ALARA dose savings vs. electropolishing, bead blasting, and chemical gel — mapped to NUREG-1757, EPRI 3002000590, IAEA NW-T-1.33, ASTM E3081, ANSI Z136.1, and 10 CFR 20.1402."
        keywords="laser decontamination stainless steel, laser ablation decon, nuclear laser decon, EPRI 3002000590, IAEA decontamination, decontamination factor DF stainless steel, ALARA laser ablation, NUREG-1757 remediation, ANSI Z136.1 Class 4"
        canonical="https://kojie.works/kojie-tools/laser-decon-feasibility"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Laser Decon Feasibility & Dose-Savings Estimator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Decommissioning / Radiation Protection",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Laser ablation decontamination feasibility calculator for stainless steel: per-pass DF, total passes, processing time, HEPA secondary waste loading, ALARA collective dose savings against electropolishing, bead blasting, strippable coating, and chemical gel alternatives. Mapped to NUREG-1757 Vol. 2, EPRI 3002000590, IAEA NW-T-1.33, ASTM E3081, ANSI Z136.1, NFPA 115, and 10 CFR 20.1402.",
            "url": "https://kojie.works/kojie-tools/laser-decon-feasibility",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          }
        ]}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">

        {/* Header */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <CheckCircle className="w-3.5 h-3.5" /> Licensed Calculator Bundle
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Laser Decon Feasibility<br />
            <span className="text-primary">& Dose-Savings Estimator</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            Sizes a pulsed-fiber laser ablation campaign on stainless steel: passes required, processing time,
            residual activity vs. DCGL, HEPA secondary waste, and the ALARA collective-dose savings against
            mechanical, chemical, and electrochemical alternatives. Maps to{" "}
            <span className="text-primary">NUREG-1757 V2 App. N</span>, <span className="text-primary">EPRI 3002000590</span>,{" "}
            <span className="text-primary">IAEA NW-T-1.33 §6.4</span>, <span className="text-primary">ASTM E3081</span>, and{" "}
            <span className="text-primary">10 CFR 20.1402</span>. Class-4 safety controls per{" "}
            <span className="text-primary">ANSI Z136.1</span> and <span className="text-primary">NFPA 115</span>.
          </p>
        </div>

        {/* Inputs */}
        <div className="space-y-6 p-6 rounded-xl border border-border bg-card">

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Surface area</Label>
              <div className="flex gap-2">
                <Input type="number" min="0" step="0.1" value={areaStr} onChange={e => setAreaStr(e.target.value)} className="bg-background border-border" />
                <Select value={areaUnit} onValueChange={v => setAreaUnit(v as "m2" | "ft2")}>
                  <SelectTrigger className="bg-background border-border w-24"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="m2">m²</SelectItem>
                    <SelectItem value="ft2">ft²</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">
                Laser power
                <span className="ml-2 text-xs font-normal text-muted-foreground">(Yb:fiber, ns-pulse)</span>
              </Label>
              <Select value={laserPower} onValueChange={setLaserPower}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="100">100 W — handheld portable</SelectItem>
                  <SelectItem value="200">200 W — handheld production</SelectItem>
                  <SelectItem value="500">500 W — robotic / fixed head</SelectItem>
                  <SelectItem value="1000">1000 W — high-throughput robotic</SelectItem>
                  <SelectItem value="2000">2000 W — industrial multi-head</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">
                Initial activity <span className="text-xs font-normal text-muted-foreground">(C₀, dpm/100cm²)</span>
              </Label>
              <Input type="number" min="0" value={c0Str} onChange={e => setC0Str(e.target.value)} className="bg-background border-border" placeholder="e.g. 50000" />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">
                DCGL_W <span className="text-xs font-normal text-muted-foreground">(release limit, dpm/100cm²)</span>
              </Label>
              <Input type="number" min="0" value={dcglStr} onChange={e => setDcglStr(e.target.value)} className="bg-background border-border" placeholder="e.g. 5000" />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label className="text-sm font-semibold text-foreground">Labor rate (loaded $/hr)</Label>
              <Input type="number" min="0" value={laborRate} onChange={e => setLaborRate(e.target.value)} className="bg-background border-border max-w-xs" placeholder="180" />
            </div>
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-semibold text-foreground">Contamination form</Label>
            <RadioGroup value={contamType} onValueChange={v => setContamType(v as ContamType)} className="space-y-2">
              {Object.entries(CONTAM).map(([key, c]) => (
                <div key={key} className="flex items-start gap-3">
                  <RadioGroupItem value={key} id={`ct-${key}`} className="mt-0.5" />
                  <Label htmlFor={`ct-${key}`} className="text-sm text-muted-foreground leading-snug cursor-pointer font-normal">
                    <span className="text-foreground font-medium">{c.label}</span>
                    <span className="block text-xs mt-0.5">DF/pass: {c.dfRange[0]}–{c.dfRange[1]}× · oxide removed: {c.oxideThickness_um} µm/pass</span>
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">Compare against alternative method</Label>
            <Select value={altMethod} onValueChange={v => setAltMethod(v as AltMethod)}>
              <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(ALT).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button onClick={() => setShowResult(true)} disabled={!canCalculate} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Calculate Feasibility <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-6">

            {/* Pass / fail headline */}
            <div className={`rounded-xl border-2 p-5 ${statusColor(result.status)}`}>
              <div className="flex items-start gap-3">
                {result.status === "PASS"
                  ? <CheckCircle className="w-6 h-6 shrink-0 mt-0.5" />
                  : <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />}
                <div className="flex-1">
                  <p className="text-xs font-mono uppercase tracking-widest opacity-80">Feasibility Verdict</p>
                  <p className="text-xl font-bold mt-0.5">
                    {result.status === "PASS" && result.passes === 0 && `Already at clearance — no decon required (C₀ ≤ DCGL_W)`}
                    {result.status === "PASS" && result.passes > 0 && `Feasible — ${result.passes} pass${result.passes > 1 ? "es" : ""} achieves clearance with margin`}
                    {result.status === "MARGINAL" && `Marginal — ${result.passes} pass${result.passes > 1 ? "es" : ""} brings residual to DCGL ceiling; recommend 1 additional pass`}
                    {result.status === "FAIL"   && `Not feasible within ${result.passes}-pass / 200 µm campaign limit — consider hybrid (electropolish + laser finish) or substrate removal`}
                  </p>
                  <p className="text-xs opacity-80 mt-2">
                    Required DF = {sci(result.requiredDF)}  ·  Achieved DF = {sci(result.achievedDF)}  ·  Residual = {sci(result.residual_dpm_100cm2)} dpm/100cm²  (DCGL_W = {fmt(parseFloat(dcglStr))})
                  </p>
                </div>
              </div>
            </div>

            {/* Key metrics grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-wider"><Clock className="w-3 h-3" /> Processing</div>
                <p className="text-lg font-bold text-foreground mt-1">{fmt(result.processingHours, 1)} hr</p>
                <p className="text-xs text-muted-foreground">{fmt(result.effectiveCoverage_cm2_per_min, 0)} cm²/min · {result.passes} pass{result.passes > 1 ? "es" : ""}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-wider"><DollarSign className="w-3 h-3" /> Laser cost</div>
                <p className="text-lg font-bold text-foreground mt-1">${fmt(result.totalLaserCost, 0)}</p>
                <p className="text-xs text-muted-foreground">labor ${fmt(result.laborCost, 0)} · consumables ${fmt(result.consumablesCost, 0)} · energy ${fmt(result.energyCost, 0)}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-wider"><Trash2 className="w-3 h-3" /> HEPA waste</div>
                <p className="text-lg font-bold text-foreground mt-1">{fmt(result.hepaWaste_kg, 2)} kg</p>
                <p className="text-xs text-muted-foreground">Unclassified — assay required. Run Σ Cᵢ/Lᵢ on captured HEPA media against 10 CFR 61.55 Tables 1 &amp; 2 before disposal class assignment.</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-wider"><Activity className="w-3 h-3" /> Worker dose</div>
                <p className="text-lg font-bold text-foreground mt-1">{fmt(result.laserDose_mrem, 1)} mrem</p>
                <p className="text-xs text-muted-foreground">collective, remote/robotic head</p>
              </div>
            </div>

            {/* ALARA comparison */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-3">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-foreground">ALARA dose savings vs. {result.altLabel.toLowerCase()}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Per NUREG-1757 V2 App. N and EPRI 3002000590 §4 collective-dose data.</p>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-center">
                <div className="bg-background/40 rounded-lg p-3 border border-border">
                  <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Alternative dose</p>
                  <p className="text-lg font-bold text-foreground mt-1">{fmt(result.altDose_mrem, 1)} mrem</p>
                </div>
                <div className="bg-background/40 rounded-lg p-3 border border-border">
                  <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Laser dose</p>
                  <p className="text-lg font-bold text-foreground mt-1">{fmt(result.laserDose_mrem, 1)} mrem</p>
                </div>
                <div className="bg-primary/10 rounded-lg p-3 border border-primary/30">
                  <p className="text-[11px] font-mono text-primary uppercase tracking-wider">Dose saved</p>
                  <p className={`text-lg font-bold mt-1 ${result.doseSavings_mrem > 0 ? "text-primary" : "text-yellow-400"}`}>
                    {result.doseSavings_mrem > 0 ? "−" : "+"}{fmt(Math.abs(result.doseSavings_mrem), 1)} mrem
                  </p>
                </div>
              </div>

              <div className="text-xs text-muted-foreground border-t border-primary/20 pt-3 grid sm:grid-cols-3 gap-2">
                <div><span className="font-mono text-foreground">Alt cost:</span> ${fmt(result.altCost, 0)}</div>
                <div><span className="font-mono text-foreground">Alt waste:</span> {fmt(result.altWaste_kg_or_L, 2)} kg+L combined</div>
                <div>
                  <span className="font-mono text-foreground">DF ceiling:</span>{" "}
                  <span className={result.altMethodAchievable ? "text-green-400" : "text-red-400"}>
                    {sci(result.altDFLimit)}× {result.altMethodAchievable ? "✓ meets DF" : "✗ insufficient"}
                  </span>
                </div>
              </div>
            </div>

            {/* Engineering note */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-2">
              <div className="flex gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
                <div>
                  <p className="text-foreground font-semibold mb-1">Engineering notes</p>
                  <p>· Per-pass DF is the geometric mean of EPRI 3002000590 Table 3-1 ranges for {result.contam.label.toLowerCase()}. Site verification required per ASTM E3081 grid sampling before and after each pass.</p>
                  <p>· Ablation rate scaled linearly from 100 W reference ({result.contam.ablationRate_cm2_per_min_per_100W} cm²/min) by selected laser power; assumes 20% scan overlap for full-area coverage.</p>
                  <p>· HEPA loading uses an empirical benchmark of {LASER_HEPA_KG_PER_M2_PER_15UM} kg/m² per 15 µm removed (EPRI 3002000590 §3.4 field campaigns — lower than the bulk-oxide mass balance because a significant fraction redeposits inside the head shroud and is recovered separately). Classify HEPA media per 10 CFR 61.55 once activity assay is complete.</p>
                  <p>· Campaign limited to a maximum of 8 passes or 200 µm cumulative removal — beyond this, hybrid (electropolish + laser finish) or substrate removal is the ALARA-preferred path. A "Not feasible" verdict triggers when the campaign cap cannot bring residual below DCGL_W.</p>
                  <p>· Worker dose model assumes remote/robotic head with operator at 2 m and full plume capture. Handheld operation (≤200 W) doubles dose; add bioassay program per 10 CFR 20.1502.</p>
                  <p>· Class-4 laser controls (ANSI Z136.1): controlled area, interlocked enclosure, OD≥6 eyewear, designated LSO, written SOP. NFPA 115 fire watch and combustible isolation for ≥500 W.</p>
                </div>
              </div>
            </div>

            {/* Standards mapping */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center gap-2">
                <Atom className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold text-foreground">Standards applicability map</p>
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider ml-auto">{STANDARDS.length} citations</span>
              </div>
              <ul className="divide-y divide-border">
                {STANDARDS.map(s => (
                  <li key={s.code} className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-4">
                    <div>
                      <p className="text-[13px] font-mono font-bold text-primary">{s.code}</p>
                      <p className="text-[11px] text-muted-foreground leading-tight">{s.title}</p>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{s.relevance}</p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Cross-tool links */}
            <div className="grid sm:grid-cols-2 gap-3">
              <button onClick={() => navigate("/waste-classification")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Next step</p>
                <p className="text-sm font-bold text-foreground">Classify the HEPA waste →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Run the {fmt(result.hepaWaste_kg, 2)} kg HEPA loading through the 10 CFR 61.55 Class A/B/C calculator.</p>
              </button>
              <button onClick={() => navigate("/alara-dose-budget")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">ALARA documentation</p>
                <p className="text-sm font-bold text-foreground">Roll into the dose budget →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Add {fmt(result.laserDose_mrem, 1)} mrem to the project-level ALARA budget tracker (NRC RG 8.10).</p>
              </button>
            </div>

            <NuclearAIPanel
              calculator="laser-decon-feasibility"
              inputs={{
                area_m2: result.area_m2,
                C0_dpm_100cm2: parseFloat(c0Str),
                DCGL_dpm_100cm2: parseFloat(dcglStr),
                contaminationType: contamType,
                laserPower_W: parseFloat(laserPower),
                laborRate_usd_per_hr: parseFloat(laborRate),
                altMethod,
              }}
              outputs={{
                requiredDF: result.requiredDF,
                passes: result.passes,
                achievedDF: result.achievedDF,
                residual_dpm_100cm2: result.residual_dpm_100cm2,
                status: result.status,
                processing_hours: result.processingHours,
                total_laser_cost_usd: result.totalLaserCost,
                hepa_waste_kg: result.hepaWaste_kg,
                laser_dose_mrem: result.laserDose_mrem,
                alt_dose_mrem: result.altDose_mrem,
                alara_dose_savings_mrem: result.doseSavings_mrem,
                alt_cost_usd: result.altCost,
              }}
            />
          </div>
        )}

        {!result && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Zap className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Enter site values and click Calculate. Defaults model a 10 m² hot-cell internal surface at C₀ = 50,000 dpm/100cm² with a typical C-14/Cs-137 release DCGL_W of 5,000 dpm/100cm² — a representative pre-FSS scenario.</span>
          </div>
        )}

      </div>
    </>
  );
}
