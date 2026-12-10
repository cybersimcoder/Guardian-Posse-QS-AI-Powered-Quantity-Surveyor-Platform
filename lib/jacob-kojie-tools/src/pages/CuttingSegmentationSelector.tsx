import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation } from "wouter";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import {
  CheckCircle,
  AlertTriangle,
  Info,
  ArrowRight,
  Scissors,
  Activity,
  Trash2,
  Clock,
  DollarSign,
  ShieldCheck,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Material library — density (kg/m³) and whether oxyfuel can cut it.
// Oxyfuel relies on iron oxidation; SS, aluminium, Inconel are not cuttable
// by oxyfuel without flux (per AWS C4.1 §3.4).
// ─────────────────────────────────────────────────────────────────────────────
type MatKey = "carbonSteel" | "ss" | "inconel" | "aluminium" | "lead";
const MATERIALS: Record<MatKey, { label: string; density_kg_m3: number; oxyfuelCuttable: boolean; awjFactor: number }> = {
  carbonSteel: { label: "Carbon / mild steel",  density_kg_m3: 7850, oxyfuelCuttable: true,  awjFactor: 1.00 },
  ss:          { label: "Stainless 304 / 316",  density_kg_m3: 8000, oxyfuelCuttable: false, awjFactor: 0.85 },
  inconel:     { label: "Inconel 600 / 625",    density_kg_m3: 8470, oxyfuelCuttable: false, awjFactor: 0.55 },
  aluminium:   { label: "Aluminium / Al alloy", density_kg_m3: 2700, oxyfuelCuttable: false, awjFactor: 1.50 },
  lead:        { label: "Lead shielding",       density_kg_m3: 11340, oxyfuelCuttable: false, awjFactor: 1.30 },
};

type ContamClass = "clean" | "fixed" | "loose" | "activated";
const CONTAM_LABEL: Record<ContamClass, string> = {
  clean:     "Clean / surveyed below DCGL",
  fixed:     "Fixed surface contamination (in oxide layer)",
  loose:     "Loose / removable surface contamination",
  activated: "Volumetrically activated (per Activation Estimator)",
};
// Dose / aerosol multiplier vs clean baseline
const CONTAM_AEROSOL_MULT: Record<ContamClass, number> = {
  clean: 0.0, fixed: 1.0, loose: 1.5, activated: 1.0,
};
const CONTAM_DOSE_NOTE: Record<ContamClass, string> = {
  clean:     "No radiological dose contribution from cutting.",
  fixed:     "Cutting releases fixed contamination as fume — full ALARA controls apply.",
  loose:     "Highest airborne risk — fixative or strippable coating recommended before cutting (NUREG-1757 V2 §6).",
  activated: "Bulk material is the radiation source — shield the worker, remote operation preferred.",
};

// ─────────────────────────────────────────────────────────────────────────────
// Cutting method library
// Sources: EPRI 1011230 (Cutting Techniques for NPP D&D, 2007 update);
//          IAEA-TECDOC-1602 §4 (Innovative & Adapted Methods for D&D, 2008);
//          NUREG/CR-6498 (RPV D&D Cost Factors, 1997).
//
// cutSpeed(t_mm) = refSpeed × (refThickness / t_mm)^scaleExp [m/min]
// All speeds are clamped at refSpeed×2 to avoid unphysical thin-stock blow-up.
// ─────────────────────────────────────────────────────────────────────────────
type MethodKey = "plasmaAir" | "plasmaUW" | "oxyfuel" | "awj" | "diamondWire" | "bandSaw" | "wireEDM" | "shear";

interface Method {
  key: MethodKey;
  label: string;
  kerf_mm: number;
  refThickness_mm: number;
  refSpeed_m_per_min: number;     // at ref thickness, on carbon steel
  scaleExp: number;               // speed ∝ (ref / t)^exp
  minThickness_mm: number;
  maxThickness_mm: number;
  airborneFraction: number;       // 0–1 of kerf material that becomes airborne
  secondaryConsumable_kg_per_m: number; // grit, slag, or chips besides kerf
  secondaryLiquid_L_per_m: number;       // water / dielectric per m of cut
  doseFactor: number;             // worker_dose / ambient_dose (time-avg)
  cost_usd_per_m_base: number;    // at ref thickness on steel
  materialApplicability: MatKey[];
  needsConductive: boolean;       // EDM only
  hazArc_mm: number;              // heat-affected zone (informational)
  notes: string;
}

const METHODS: Method[] = [
  {
    key: "plasmaAir", label: "Plasma arc (air, in-cell)",
    kerf_mm: 5, refThickness_mm: 20, refSpeed_m_per_min: 2.0, scaleExp: 1.0,
    minThickness_mm: 1, maxThickness_mm: 80,
    airborneFraction: 0.70, secondaryConsumable_kg_per_m: 0, secondaryLiquid_L_per_m: 0,
    doseFactor: 0.7, cost_usd_per_m_base: 40,
    materialApplicability: ["carbonSteel", "ss", "inconel", "aluminium"],
    needsConductive: true, hazArc_mm: 3,
    notes: "Fast and flexible; high aerosol loads HEPA stack hard. Requires Class-D ventilation.",
  },
  {
    key: "plasmaUW", label: "Plasma arc (underwater)",
    kerf_mm: 6, refThickness_mm: 30, refSpeed_m_per_min: 1.0, scaleExp: 1.0,
    minThickness_mm: 5, maxThickness_mm: 300,
    airborneFraction: 0.02, secondaryConsumable_kg_per_m: 0, secondaryLiquid_L_per_m: 0,
    doseFactor: 0.25, cost_usd_per_m_base: 120,
    materialApplicability: ["carbonSteel", "ss", "inconel"],
    needsConductive: true, hazArc_mm: 4,
    notes: "Standard for RPV internals — water captures fume, attenuates dose. Filter pool water for activated particulate.",
  },
  {
    key: "oxyfuel", label: "Oxy-fuel torch",
    kerf_mm: 4, refThickness_mm: 25, refSpeed_m_per_min: 0.5, scaleExp: 0.8,
    minThickness_mm: 3, maxThickness_mm: 200,
    airborneFraction: 0.30, secondaryConsumable_kg_per_m: 0.6, secondaryLiquid_L_per_m: 0,
    doseFactor: 0.9, cost_usd_per_m_base: 25,
    materialApplicability: ["carbonSteel"],
    needsConductive: false, hazArc_mm: 8,
    notes: "Cheapest, but carbon steel only and produces both fume (HEPA) and slag (solid LLW).",
  },
  {
    key: "awj", label: "Abrasive waterjet (AWJ)",
    kerf_mm: 1.5, refThickness_mm: 20, refSpeed_m_per_min: 0.3, scaleExp: 1.2,
    minThickness_mm: 1, maxThickness_mm: 250,
    airborneFraction: 0.001, secondaryConsumable_kg_per_m: 0.30, secondaryLiquid_L_per_m: 10,
    doseFactor: 0.30, cost_usd_per_m_base: 180,
    materialApplicability: ["carbonSteel", "ss", "inconel", "aluminium", "lead"],
    needsConductive: false, hazArc_mm: 0,
    notes: "No HAZ, near-zero aerosol — best for loose contamination. Garnet + water become wet LLW.",
  },
  {
    key: "diamondWire", label: "Diamond wire saw",
    kerf_mm: 8, refThickness_mm: 200, refSpeed_m_per_min: 0.10, scaleExp: 0.5,
    minThickness_mm: 50, maxThickness_mm: 5000,
    airborneFraction: 0.0, secondaryConsumable_kg_per_m: 0.1, secondaryLiquid_L_per_m: 25,
    doseFactor: 0.10, cost_usd_per_m_base: 250,
    materialApplicability: ["carbonSteel", "ss", "inconel", "lead"],
    needsConductive: false, hazArc_mm: 0,
    notes: "Only practical method for very thick sections (RPV walls, biological shield). Slurry capture critical.",
  },
  {
    key: "bandSaw", label: "Mechanical band saw",
    kerf_mm: 2, refThickness_mm: 20, refSpeed_m_per_min: 0.4, scaleExp: 1.0,
    minThickness_mm: 3, maxThickness_mm: 150,
    airborneFraction: 0.0, secondaryConsumable_kg_per_m: 0, secondaryLiquid_L_per_m: 1,
    doseFactor: 0.95, cost_usd_per_m_base: 50,
    materialApplicability: ["carbonSteel", "ss", "inconel", "aluminium", "lead"],
    needsConductive: false, hazArc_mm: 0,
    notes: "Chips only, no fume — ideal for activated metal where every gram of secondary aerosol is dose. Slow.",
  },
  {
    key: "wireEDM", label: "Wire EDM (electrical discharge)",
    kerf_mm: 0.3, refThickness_mm: 20, refSpeed_m_per_min: 0.05, scaleExp: 1.0,
    minThickness_mm: 1, maxThickness_mm: 50,
    airborneFraction: 0.0, secondaryConsumable_kg_per_m: 0.02, secondaryLiquid_L_per_m: 5,
    doseFactor: 0.15, cost_usd_per_m_base: 400,
    materialApplicability: ["carbonSteel", "ss", "inconel", "aluminium"],
    needsConductive: true, hazArc_mm: 0.05,
    notes: "Minimal kerf and minimal waste — but very slow; reserve for precision cuts in remote hot cells.",
  },
  {
    key: "shear", label: "Mechanical shear / nibbler",
    kerf_mm: 0.0, refThickness_mm: 10, refSpeed_m_per_min: 3.0, scaleExp: 0.5,
    minThickness_mm: 1, maxThickness_mm: 25,
    airborneFraction: 0.0, secondaryConsumable_kg_per_m: 0, secondaryLiquid_L_per_m: 0,
    doseFactor: 0.9, cost_usd_per_m_base: 15,
    materialApplicability: ["carbonSteel", "ss", "aluminium", "lead"],
    needsConductive: false, hazArc_mm: 0,
    notes: "Zero kerf, zero fume, fastest — only viable on thin stock. Ideal for piping, ductwork, sheet metal.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Math
// ─────────────────────────────────────────────────────────────────────────────
function clampSpeed(method: Method, t_mm: number, mat: { awjFactor: number }) {
  const base = method.refSpeed_m_per_min * Math.pow(method.refThickness_mm / Math.max(t_mm, 0.1), method.scaleExp);
  const ceiling = method.refSpeed_m_per_min * 2;
  let v = Math.min(base, ceiling);
  if (method.key === "awj") v *= mat.awjFactor;   // AWJ machinability varies by material
  return v;
}

interface MethodResult {
  method: Method;
  feasible: boolean;
  feasibilityReason?: string;
  cutSpeed_m_per_min: number;
  processingHours: number;
  kerfMass_kg: number;
  airborneMass_kg: number;
  secondarySolid_kg: number;
  secondaryLiquid_L: number;
  totalSecondary_kg: number;
  workerDose_mrem: number;
  cost_usd: number;
  altScore: number;       // composite (lower = better) for ranking
}

function evaluateMethod(m: Method, p: {
  matKey: MatKey; thickness_mm: number; cutLength_m: number; doseRate_mrem_hr: number; contam: ContamClass;
}): MethodResult {
  const mat = MATERIALS[p.matKey];

  // Feasibility
  let feasible = true;
  let reason: string | undefined;
  if (!m.materialApplicability.includes(p.matKey)) {
    feasible = false; reason = `Not applicable to ${mat.label}`;
  } else if (p.thickness_mm < m.minThickness_mm || p.thickness_mm > m.maxThickness_mm) {
    feasible = false; reason = `Outside thickness range (${m.minThickness_mm}–${m.maxThickness_mm} mm)`;
  } else if (m.key === "oxyfuel" && !mat.oxyfuelCuttable) {
    feasible = false; reason = "Oxyfuel cannot cut this alloy (no iron oxidation)";
  }

  const v = clampSpeed(m, p.thickness_mm, mat);
  const processingHours = feasible ? (p.cutLength_m / v) / 60 : 0;

  // Kerf material mass (kg per metre of cut)
  const kerfArea_m2 = (m.kerf_mm / 1000) * (p.thickness_mm / 1000);     // m² of cross-section
  const kerfMass_per_m = kerfArea_m2 * mat.density_kg_m3;                // kg/m
  const kerfMass_kg = kerfMass_per_m * p.cutLength_m;

  // Airborne fraction is scaled by contamination class (clean = no rad aerosol)
  const aerosolMult = CONTAM_AEROSOL_MULT[p.contam];
  const airborneMass_kg = kerfMass_kg * m.airborneFraction * aerosolMult;
  const secondarySolid_kg = (m.secondaryConsumable_kg_per_m * p.cutLength_m) + (kerfMass_kg - airborneMass_kg);
  const secondaryLiquid_L = m.secondaryLiquid_L_per_m * p.cutLength_m;
  // Convert aqueous secondary waste to mass-equivalent via ρ_water ≈ 1 kg/L so
  // solids (kg) and liquids (L) can be summed in consistent units for ranking
  // and reporting. Previous version added kg + L directly, which was a unit
  // error. For non-aqueous dielectrics (e.g. EDM oil) this slightly under-
  // weights mass; flag in note for cases where ρ_liquid ≠ 1 kg/L.
  const secondaryLiquid_kg = secondaryLiquid_L * 1.0;
  const totalSecondary_kg = secondarySolid_kg + secondaryLiquid_kg;

  // Dose: ambient × time × method dose factor.
  // Clean material gets ambient×time but no contamination contribution.
  const workerDose_mrem = p.doseRate_mrem_hr * processingHours * m.doseFactor;

  // Cost scales weakly with thickness via time
  const timeFactor = Math.max(1, processingHours / ((p.cutLength_m / m.refSpeed_m_per_min) / 60));
  const cost_usd = m.cost_usd_per_m_base * p.cutLength_m * timeFactor;

  // Composite ranking score (lower better) — dose-weighted heavily for ALARA
  const altScore = feasible
    ? (workerDose_mrem * 10) + (airborneMass_kg * 1000) + (totalSecondary_kg * 1) + (cost_usd * 0.001)
    : Number.POSITIVE_INFINITY;

  return {
    method: m, feasible, feasibilityReason: reason,
    cutSpeed_m_per_min: v, processingHours,
    kerfMass_kg, airborneMass_kg, secondarySolid_kg, secondaryLiquid_L, totalSecondary_kg,
    workerDose_mrem, cost_usd, altScore,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Standards
// ─────────────────────────────────────────────────────────────────────────────
const STANDARDS = [
  { code: "10 CFR 20.1003", title: "ALARA — As Low As Reasonably Achievable",                     relevance: "Drives the dose-weighted method ranking — lowest collective dose method preferred when feasible." },
  { code: "10 CFR 61.55",   title: "LLW waste classification",                                    relevance: "Secondary solid/liquid waste from cutting must be classified before disposal." },
  { code: "10 CFR 835.603", title: "DOE area posting & airborne control",                         relevance: "Aerosol output drives Airborne Radioactivity Area (ARA) posting decision." },
  { code: "EPRI 1011230",   title: "Cutting Techniques for NPP D&D (2007)",                       relevance: "Primary source for kerf width, cut speeds, dose factors, and cost/m benchmarks used here." },
  { code: "IAEA-TECDOC-1602",title: "Innovative & Adapted Methods for D&D",                       relevance: "Cross-method comparison framework and underwater plasma / AWJ qualification data." },
  { code: "IAEA NW-T-2.2",  title: "Decommissioning of Underground Structures (2011)",            relevance: "Cuts on activated bioshield concrete — diamond wire is the accepted method." },
  { code: "NUREG/CR-6498",  title: "RPV D&D Cost Factors (NRC, 1997)",                            relevance: "Validates diamond-wire and underwater-plasma cost basis for RPV-class thicknesses." },
  { code: "ANSI Z49.1",     title: "Safety in Welding, Cutting, and Allied Processes",            relevance: "Mandatory ventilation, eye, and fire-watch controls for plasma, oxyfuel, and EDM cells." },
  { code: "AWS C4.1",       title: "Oxyfuel cutting — operation and quality",                     relevance: "Defines oxyfuel applicability — carbon steel only without flux additions." },
  { code: "29 CFR 1910 Q",  title: "OSHA Welding, Cutting, and Brazing",                          relevance: "Hot-work permit, ventilation, and fire-watch requirements for any cutting activity." },
  { code: "NFPA 51B",       title: "Fire Prevention During Welding, Cutting & Other Hot Work",    relevance: "35-ft combustible exclusion, fire watch ≥ 30 min post-cut — applies to plasma & oxyfuel." },
  { code: "DOE-STD-1196",   title: "Derived Concentration Standards for Air",                      relevance: "Inhalation DAC for activated metal aerosols — sets minimum capture velocity at cut." },
  { code: "ASTM C1671",     title: "Volumetric radiation survey of activated material",           relevance: "Feeds into this tool: confirms whether cutting is needed (Class-C/GTCC) or release is possible." },
];

// ─────────────────────────────────────────────────────────────────────────────
// UI helpers
// ─────────────────────────────────────────────────────────────────────────────
const fmt = (n: number, d = 0) => Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }) : "—";
const sci = (n: number) => {
  if (!Number.isFinite(n) || n === 0) return "0";
  const a = Math.abs(n);
  if (a >= 1e5 || (a > 0 && a < 0.01)) return n.toExponential(2);
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

export default function CuttingSegmentationSelector() {
  const [, navigate] = useLocation();

  const [matKey, setMatKey] = useState<MatKey>("ss");
  const [thicknessStr, setThicknessStr] = useState("30");
  const [lengthStr, setLengthStr] = useState("20");
  const [doseRateStr, setDoseRateStr] = useState("25");
  const [contam, setContam] = useState<ContamClass>("activated");
  const [shown, setShown] = useState(false);

  const canCalc = useMemo(() => {
    const t = parseFloat(thicknessStr), L = parseFloat(lengthStr), d = parseFloat(doseRateStr);
    return t > 0 && L > 0 && d >= 0;
  }, [thicknessStr, lengthStr, doseRateStr]);

  const results = useMemo<MethodResult[] | null>(() => {
    if (!shown || !canCalc) return null;
    return METHODS.map(m => evaluateMethod(m, {
      matKey,
      thickness_mm: parseFloat(thicknessStr),
      cutLength_m: parseFloat(lengthStr),
      doseRate_mrem_hr: parseFloat(doseRateStr),
      contam,
    })).sort((a, b) => a.altScore - b.altScore);
  }, [shown, canCalc, matKey, thicknessStr, lengthStr, doseRateStr, contam]);

  const recommended = results?.find(r => r.feasible) ?? null;
  const feasibleCount = results?.filter(r => r.feasible).length ?? 0;

  return (
    <>
      <SiteMeta
        title="Cutting & Segmentation Method Selector — Activated Metal D&D | Kojie"
        description="Licensed cutting method selector for nuclear D&D — ranks plasma (air/underwater), oxyfuel, abrasive waterjet, diamond wire, mechanical band saw, wire EDM, and shear by ALARA worker dose, secondary waste mass, processing time, and cost per metre. Maps to EPRI 1011230, IAEA-TECDOC-1602, NUREG/CR-6498, ANSI Z49.1, NFPA 51B, 10 CFR 20.1003, and 10 CFR 61.55."
        keywords="nuclear cutting method selector, RPV segmentation, underwater plasma cutting, diamond wire D&D, abrasive waterjet nuclear, EPRI 1011230, IAEA-TECDOC-1602, activated metal cutting, ALARA cutting method, secondary waste cutting"
        canonical="https://kojie.works/kojie-tools/cutting-segmentation-selector"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Cutting & Segmentation Method Selector",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Decommissioning / Segmentation",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Ranks 8 cutting methods (plasma air/underwater, oxyfuel, abrasive waterjet, diamond wire, mechanical band saw, wire EDM, shear) for nuclear D&D by composite ALARA worker dose, airborne aerosol mass, secondary waste mass + volume, processing time, and cost per metre. Mapped to EPRI 1011230, IAEA-TECDOC-1602, NUREG/CR-6498, ANSI Z49.1, AWS C4.1, NFPA 51B, 29 CFR 1910 Q, DOE-STD-1196, 10 CFR 20.1003, and 10 CFR 61.55.",
            "url": "https://kojie.works/kojie-tools/cutting-segmentation-selector",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          }
        ]}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <CheckCircle className="w-3.5 h-3.5" /> Licensed Calculator Bundle
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Cutting &amp; Segmentation<br />
            <span className="text-primary">Method Selector</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            For the case the laser can't decontaminate and the activation estimator says it's GTCC — pick the
            right way to cut it out. Ranks 8 cutting methods by worker dose, airborne aerosol, secondary waste,
            processing time, and cost. Speeds and dose factors from <span className="text-primary">EPRI 1011230</span>{" "}
            and <span className="text-primary">IAEA-TECDOC-1602</span>; ALARA weighting per <span className="text-primary">10 CFR 20.1003</span>;
            hot-work controls per <span className="text-primary">ANSI Z49.1</span> and <span className="text-primary">NFPA 51B</span>.
          </p>
        </div>

        {/* Inputs */}
        <div className="space-y-6 p-6 rounded-xl border border-border bg-card">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Material</Label>
              <Select value={matKey} onValueChange={v => setMatKey(v as MatKey)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(MATERIALS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label} · ρ={v.density_kg_m3.toLocaleString()} kg/m³</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Section thickness <span className="text-xs font-normal text-muted-foreground">(mm)</span></Label>
              <Input type="number" min="0" step="any" value={thicknessStr} onChange={e => setThicknessStr(e.target.value)} className="bg-background border-border" placeholder="30" />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Total cut length <span className="text-xs font-normal text-muted-foreground">(m)</span></Label>
              <Input type="number" min="0" step="any" value={lengthStr} onChange={e => setLengthStr(e.target.value)} className="bg-background border-border" placeholder="20" />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Ambient dose rate at cut <span className="text-xs font-normal text-muted-foreground">(mR/hr)</span></Label>
              <Input type="number" min="0" step="any" value={doseRateStr} onChange={e => setDoseRateStr(e.target.value)} className="bg-background border-border" placeholder="25" />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label className="text-sm font-semibold text-foreground">Contamination state</Label>
              <Select value={contam} onValueChange={v => setContam(v as ContamClass)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(CONTAM_LABEL) as ContamClass[]).map(k => (
                    <SelectItem key={k} value={k}>{CONTAM_LABEL[k]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground italic">{CONTAM_DOSE_NOTE[contam]}</p>
            </div>
          </div>

          <Button onClick={() => setShown(true)} disabled={!canCalc} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Rank Cutting Methods <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Results */}
        {results && (
          <div className="space-y-6">

            {recommended ? (
              <div className="rounded-xl border-2 border-primary/40 bg-primary/5 p-5">
                <div className="flex items-start gap-3">
                  <CheckCircle className="w-6 h-6 shrink-0 mt-0.5 text-primary" />
                  <div className="flex-1">
                    <p className="text-xs font-mono uppercase tracking-widest text-primary">Recommended Method (ALARA-weighted)</p>
                    <p className="text-xl font-bold text-foreground mt-0.5">{recommended.method.label}</p>
                    <p className="text-xs text-muted-foreground mt-2">{recommended.method.notes}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-center">
                      <div className="bg-background/60 rounded-lg p-2 border border-border">
                        <p className="text-[10px] font-mono text-muted-foreground uppercase">Time</p>
                        <p className="text-sm font-bold text-foreground">{fmt(recommended.processingHours, 1)} hr</p>
                      </div>
                      <div className="bg-background/60 rounded-lg p-2 border border-border">
                        <p className="text-[10px] font-mono text-muted-foreground uppercase">Dose</p>
                        <p className="text-sm font-bold text-foreground">{fmt(recommended.workerDose_mrem, 1)} mrem</p>
                      </div>
                      <div className="bg-background/60 rounded-lg p-2 border border-border">
                        <p className="text-[10px] font-mono text-muted-foreground uppercase">Aerosol</p>
                        <p className="text-sm font-bold text-foreground">{sci(recommended.airborneMass_kg * 1000)} g</p>
                      </div>
                      <div className="bg-background/60 rounded-lg p-2 border border-border">
                        <p className="text-[10px] font-mono text-muted-foreground uppercase">Cost</p>
                        <p className="text-sm font-bold text-foreground">${fmt(recommended.cost_usd, 0)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border-2 border-red-400/40 bg-red-400/10 p-5 text-red-400 flex gap-3">
                <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">No method is feasible for this thickness/material combination</p>
                  <p className="text-xs opacity-80 mt-1">Re-check inputs or consider sub-segmenting first with diamond wire to reduce thickness for a secondary cut.</p>
                </div>
              </div>
            )}

            {/* Ranking table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center gap-2">
                <Scissors className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold text-foreground">All methods ranked (ALARA dose-weighted)</p>
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider ml-auto">{feasibleCount} of {METHODS.length} feasible</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 border-b border-border">
                    <tr className="text-left text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2 text-right">Speed (m/min)</th>
                      <th className="px-3 py-2 text-right">Time (hr)</th>
                      <th className="px-3 py-2 text-right">Dose (mrem)</th>
                      <th className="px-3 py-2 text-right">Aerosol (g)</th>
                      <th className="px-3 py-2 text-right">Sec. waste (kg, aqueous-eq.)</th>
                      <th className="px-3 py-2 text-right">Cost ($)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {results.map((r, idx) => (
                      <tr key={r.method.key} className={!r.feasible ? "opacity-40" : idx === 0 ? "bg-primary/5" : ""}>
                        <td className="px-3 py-2">
                          <p className="font-bold text-foreground flex items-center gap-2">
                            {idx === 0 && r.feasible && <span className="text-[9px] font-mono text-primary bg-primary/10 border border-primary/30 px-1 rounded">REC</span>}
                            {r.method.label}
                          </p>
                          <p className="text-[10px] text-muted-foreground">kerf {r.method.kerf_mm} mm · HAZ {r.method.hazArc_mm} mm · range {r.method.minThickness_mm}–{r.method.maxThickness_mm} mm</p>
                          {!r.feasible && r.feasibilityReason && <p className="text-[10px] text-red-400 italic mt-0.5">{r.feasibilityReason}</p>}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r.feasible ? sci(r.cutSpeed_m_per_min) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r.feasible ? fmt(r.processingHours, 1) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r.feasible ? fmt(r.workerDose_mrem, 1) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r.feasible ? sci(r.airborneMass_kg * 1000) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r.feasible ? fmt(r.totalSecondary_kg, 1) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r.feasible ? fmt(r.cost_usd, 0) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Engineering notes */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-2">
              <div className="flex gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
                <div>
                  <p className="text-foreground font-semibold mb-1">Engineering notes</p>
                  <p>· Cut speed scales as v = v<sub>ref</sub> × (t<sub>ref</sub>/t)<sup>n</sup>, clamped at 2×v<sub>ref</sub> on thin stock. AWJ is further derated by alloy machinability (carbon=1.00, SS=0.85, Inconel=0.55, Al=1.50, Pb=1.30).</p>
                  <p>· Kerf mass = kerf<sub>mm</sub> × thickness<sub>mm</sub> × length<sub>m</sub> × ρ. Airborne fraction is per-method × contamination class multiplier (clean=0, fixed=1.0, loose=1.5, activated=1.0).</p>
                  <p>· Worker dose = ambient × time × dose factor; dose factor encodes hands-on vs remote (band saw 0.95, plasma in air 0.7, AWJ 0.3, underwater plasma 0.25, EDM 0.15, diamond wire 0.10).</p>
                  <p>· Ranking score weights dose ×10, airborne aerosol ×1 (g basis), bulk secondary waste ×1, cost ×0.001 — ALARA-dominant per 10 CFR 20.1003. Adjust the inputs to see the recommendation flip.</p>
                  <p>· Cost figures are 2024-USD equipment + labor + consumables per linear metre of cut at the reference thickness (EPRI 1011230 §6 escalated). For binding bids use the Decom Cost Estimate tool with site-specific labor.</p>
                  <p>· Hot-work permit (NFPA 51B), 35-ft combustible exclusion, fire watch ≥30 min, and ventilation per ANSI Z49.1 apply to plasma, oxyfuel, and any cut producing sparks. EDM requires dielectric fluid leak management.</p>
                </div>
              </div>
            </div>

            {/* Standards mapping */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" />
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

            {/* Cross-tool bridges */}
            <div className="grid sm:grid-cols-3 gap-3">
              <button onClick={() => navigate("/volumetric-activation-estimator")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Upstream</p>
                <p className="text-sm font-bold text-foreground">Activation Estimator →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Confirm GTCC verdict before committing to segmentation.</p>
              </button>
              <button onClick={() => navigate("/waste-classification")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Downstream</p>
                <p className="text-sm font-bold text-foreground">Waste Classification →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Classify the {fmt(recommended?.totalSecondary_kg ?? 0, 1)} kg of secondary waste (solids + aqueous-equivalent) per 10 CFR 61.55.</p>
              </button>
              <button onClick={() => navigate("/alara-dose-budget")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">ALARA roll-up</p>
                <p className="text-sm font-bold text-foreground">Dose Budget →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Add {fmt(recommended?.workerDose_mrem ?? 0, 1)} mrem to the project budget (NRC RG 8.10).</p>
              </button>
            </div>

            <NuclearAIPanel
              calculator="cutting-segmentation-selector"
              inputs={{
                material: matKey,
                thickness_mm: parseFloat(thicknessStr),
                cutLength_m: parseFloat(lengthStr),
                doseRate_mrem_per_hr: parseFloat(doseRateStr),
                contaminationState: contam,
              }}
              outputs={recommended ? {
                recommendedMethod: recommended.method.key,
                cutSpeed_m_per_min: recommended.cutSpeed_m_per_min,
                processing_hours: recommended.processingHours,
                worker_dose_mrem: recommended.workerDose_mrem,
                airborne_aerosol_g: recommended.airborneMass_kg * 1000,
                secondary_waste_kg: recommended.totalSecondary_kg,
                cost_usd: recommended.cost_usd,
                feasibleMethodCount: feasibleCount,
              } : { feasibleMethodCount: 0, note: "no method feasible — re-check inputs" }}
            />
          </div>
        )}

        {!results && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Scissors className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Defaults model 20 m of cut through 30 mm SS 304 internals at 25 mR/hr ambient — typical PWR mid-belt segmentation campaign.</span>
          </div>
        )}

      </div>
    </>
  );
}
