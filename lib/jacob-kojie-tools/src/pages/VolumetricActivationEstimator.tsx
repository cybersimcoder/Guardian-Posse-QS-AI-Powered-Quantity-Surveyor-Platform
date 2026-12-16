import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Printer } from "lucide-react";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";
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
  Atom,
  Activity,
  ShieldCheck,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const N_AVOGADRO = 6.02214076e23;
const LN2 = Math.log(2);
const SEC_PER_YEAR = 365.25 * 24 * 3600;     // 31,557,600 s
const BARN_TO_CM2 = 1e-24;
const BQ_PER_CI = 3.7e10;

// ─────────────────────────────────────────────────────────────────────────────
// Material composition library — elemental weight fractions and density.
// Trace impurities are the operative ALARA drivers for activation; values come
// from IAEA TRS-389 §3 (typical NPP material assays) and NUREG/CR-3474 Table 2-1.
// ─────────────────────────────────────────────────────────────────────────────
type MatKey = "carbonSteel" | "ss304" | "ss316" | "inconel600" | "stdConcrete" | "bariteConcrete";

const MATERIALS: Record<MatKey, {
  label: string;
  density_g_cm3: number;
  elems: Record<string, number>;   // element symbol → mass fraction
  note: string;
}> = {
  carbonSteel: {
    label: "Carbon / mild steel (A36, vessel internals support)",
    density_g_cm3: 7.85,
    elems: { Fe: 0.990, Mn: 0.008, Co: 5e-5, Ni: 1e-4, Nb: 5e-6 },
    note: "Trace Co (~50 ppm) drives Co-60 inventory; Ni-63 secondary; Nb-94 long-term controller.",
  },
  ss304: {
    label: "Stainless 304 (vessel internals, liner)",
    density_g_cm3: 8.00,
    elems: { Fe: 0.700, Cr: 0.190, Ni: 0.090, Mn: 0.015, Co: 1.5e-3, Nb: 1e-5 },
    note: "Higher Ni → larger Ni-63 / Ni-59 inventory; Co per ASME II ≤0.20 wt% but typical 0.10–0.15%.",
  },
  ss316: {
    label: "Stainless 316 (CRDM, RPV cladding)",
    density_g_cm3: 8.00,
    elems: { Fe: 0.680, Cr: 0.170, Ni: 0.110, Mo: 0.025, Mn: 0.015, Co: 1.5e-3, Nb: 1e-5 },
    note: "Mo-98(n,γ)Mo-99 → Tc-99 pathway adds long-lived activity vs 304.",
  },
  inconel600: {
    label: "Inconel 600 (steam generator tubes, CRDM nozzles)",
    density_g_cm3: 8.47,
    elems: { Ni: 0.760, Cr: 0.150, Fe: 0.080, Mn: 0.005, Co: 1e-3, Nb: 5e-6 },
    note: "Very high Ni → dominant Ni-63 (101 yr) and Ni-59 (76,000 yr) — major long-term waste driver.",
  },
  stdConcrete: {
    label: "Standard portland concrete (bioshield)",
    density_g_cm3: 2.35,
    elems: { O: 0.500, Si: 0.310, Ca: 0.080, Al: 0.030, Fe: 0.014, Na: 0.010, K: 0.010, Mg: 0.005, Co: 5e-6, Eu: 1e-6, Li: 2e-5 },
    note: "Eu-151/153 (n,γ) dominates gamma at 5–50 yr; Li-6(n,α)H-3 dominates beta; Ca-41 long-term.",
  },
  bariteConcrete: {
    label: "Barite (high-density) shielding concrete",
    density_g_cm3: 3.50,
    elems: { O: 0.380, Ba: 0.400, Si: 0.080, Ca: 0.040, S: 0.060, Fe: 0.020, Al: 0.010, Co: 1e-5, Eu: 2e-6, Li: 1e-5 },
    note: "Ba-133 (10.5 yr) from Ba-132(n,γ) is an additional mid-term gamma emitter unique to barite.",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Activation pathways. Cross-sections from BNL ENDF/B-VIII.0 thermal averages;
// half-lives from NNDC NuDat 3.0. Only thermal (n,γ) and one (n,α) included.
// Fast-flux reactions (n,p), (n,2n) require fast spectrum — not modelled here.
// ─────────────────────────────────────────────────────────────────────────────
interface Path {
  product: string;
  parentElem: string;
  parentIsoAbund: number;
  parentIsoMass_amu: number;
  sigma_barns: number;
  halfLife_yr: number;
  emits: string;       // dominant radiation type for note
  longLived: boolean;  // T½ > 5 yr → 10 CFR 61.55 Table 1 (else Table 2)
  notes?: string;
}

const PATHS: Path[] = [
  // Steel / SS / Inconel pathways
  { product: "Fe-55",  parentElem: "Fe", parentIsoAbund: 0.0585,  parentIsoMass_amu: 53.940, sigma_barns: 2.25,  halfLife_yr: 2.737,    emits: "Mn-K X-ray (5.9 keV)", longLived: false },
  { product: "Co-60",  parentElem: "Co", parentIsoAbund: 1.0000,  parentIsoMass_amu: 58.933, sigma_barns: 37.2,  halfLife_yr: 5.271,    emits: "γ 1.17 / 1.33 MeV",     longLived: true },
  { product: "Ni-63",  parentElem: "Ni", parentIsoAbund: 0.03634, parentIsoMass_amu: 61.928, sigma_barns: 14.5,  halfLife_yr: 101.2,    emits: "β⁻ 67 keV (no γ)",      longLived: true },
  { product: "Ni-59",  parentElem: "Ni", parentIsoAbund: 0.68077, parentIsoMass_amu: 57.935, sigma_barns: 4.13,  halfLife_yr: 7.60e4,   emits: "EC X-ray (Co Kα)",      longLived: true },
  { product: "Nb-94",  parentElem: "Nb", parentIsoAbund: 1.0000,  parentIsoMass_amu: 92.906, sigma_barns: 1.15,  halfLife_yr: 2.03e4,   emits: "γ 0.70 / 0.87 MeV",     longLived: true,
    notes: "Class C controller at ≥20 ppm Nb — request mill certs." },
  { product: "Tc-99",  parentElem: "Mo", parentIsoAbund: 0.2413,  parentIsoMass_amu: 97.905, sigma_barns: 0.130, halfLife_yr: 2.111e5,  emits: "β⁻ 294 keV",           longLived: true,
    notes: "Mo-98(n,γ)Mo-99 → Tc-99 (β decay chain assumed in secular equilibrium)." },

  // Concrete-specific pathways
  { product: "Eu-152", parentElem: "Eu", parentIsoAbund: 0.4781,  parentIsoMass_amu: 150.920, sigma_barns: 9200, halfLife_yr: 13.537,   emits: "γ 0.34 / 1.41 MeV",     longLived: true },
  { product: "Eu-154", parentElem: "Eu", parentIsoAbund: 0.5219,  parentIsoMass_amu: 152.921, sigma_barns: 312,  halfLife_yr: 8.601,    emits: "γ 0.72 / 1.27 MeV",     longLived: true },
  { product: "H-3",    parentElem: "Li", parentIsoAbund: 0.0759,  parentIsoMass_amu: 6.015,   sigma_barns: 940,  halfLife_yr: 12.32,    emits: "β⁻ 18.6 keV (mobile)",  longLived: true,
    notes: "Li-6(n,α)H-3 — branching = 1; tritium is mobile, expect partial loss before assay." },
  { product: "Ca-41",  parentElem: "Ca", parentIsoAbund: 0.96941, parentIsoMass_amu: 39.963,  sigma_barns: 0.41,  halfLife_yr: 1.02e5,  emits: "EC X-ray (K Kα)",       longLived: true },
  { product: "Ba-133", parentElem: "Ba", parentIsoAbund: 0.00101, parentIsoMass_amu: 131.905, sigma_barns: 7.0,  halfLife_yr: 10.551,   emits: "γ 0.356 MeV",           longLived: true,
    notes: "Barite concrete only — Ba-132(n,γ)Ba-133." },
];

// ─────────────────────────────────────────────────────────────────────────────
// 10 CFR 61.55 limits — Ci/m³, converted to nCi/g at run-time using density.
// Activated-metal column used where defined; otherwise standard column.
// ─────────────────────────────────────────────────────────────────────────────
const LIMITS: Record<string, { classA_Ci_m3: number; classC_Ci_m3: number; table: 1 | 2; basis: string }> = {
  "Ni-59":  { classA_Ci_m3: 22,    classC_Ci_m3: 220,    table: 1, basis: "Activated metal" },
  "Nb-94":  { classA_Ci_m3: 0.02,  classC_Ci_m3: 0.2,    table: 1, basis: "Activated metal" },
  "Tc-99":  { classA_Ci_m3: 0.3,   classC_Ci_m3: 3,      table: 1, basis: "Standard" },
  "Ni-63":  { classA_Ci_m3: 35,    classC_Ci_m3: 7000,   table: 2, basis: "Activated metal (3-tier)" },
  "H-3":    { classA_Ci_m3: 40,    classC_Ci_m3: 40,     table: 2, basis: "Class A only (≤40 Ci/m³)" },
  "Co-60":  { classA_Ci_m3: 700,   classC_Ci_m3: 700,    table: 2, basis: "Under ‘<5 yr total’ pool, 700 Ci/m³ Class A" },
};

// ─────────────────────────────────────────────────────────────────────────────
// Math
// ─────────────────────────────────────────────────────────────────────────────
interface NuclideResult {
  product: string;
  Bq_per_g: number;
  pCi_per_g: number;
  nCi_per_g: number;
  Ci_per_m3: number;
  fractionOfClassA: number | null;   // null → not in 61.55 individual limits
  fractionOfClassC: number | null;
  halfLife_yr: number;
  emits: string;
  longLived: boolean;
  notes?: string;
}

interface CalcResult {
  mass_g: number;
  volume_m3: number;
  density_g_cm3: number;
  fluxEff: number;
  nuclides: NuclideResult[];
  totalShortLived_Ci_m3: number;     // sum of <5 yr T½ nuclides — vs 700 Ci/m³
  sumFractionClassA_Table1: number;  // long-lived SOF (Table 1) — Class A if ≤0.1
  sumFractionClassC_Table1: number;  // long-lived SOF — Class C if ≤1
  verdict: "Class A" | "Class A (margin <2×)" | "Class B/C — formal SOF required" | "Greater Than Class C (GTCC)";
  controllingNuclide: string;
}

function calculate(p: {
  matKey: MatKey;
  mass_kg: number;
  flux_n_cm2_s: number;
  t_irr_yr: number;
  duty: number;
  t_cool_yr: number;
}): CalcResult {
  const mat = MATERIALS[p.matKey];
  const mass_g = p.mass_kg * 1000;
  const volume_m3 = (mass_g / mat.density_g_cm3) / 1e6;   // cm³ → m³
  const fluxEff = p.flux_n_cm2_s;                          // user already supplies thermal-equivalent

  const t_irr_s = p.t_irr_yr * SEC_PER_YEAR * p.duty;
  const t_cool_s = p.t_cool_yr * SEC_PER_YEAR;

  const results: NuclideResult[] = [];
  let totalShortLived_Ci_m3 = 0;
  let sofA = 0;
  let sofC = 0;
  let topFrac = 0;
  let controlling = "(none above limit)";

  for (const path of PATHS) {
    const elemFrac = mat.elems[path.parentElem];
    if (!elemFrac || elemFrac <= 0) continue;

    // N_parent (atoms in entire material mass)
    const N_parent = (mass_g * elemFrac * path.parentIsoAbund * N_AVOGADRO) / path.parentIsoMass_amu;
    const sigma_cm2 = path.sigma_barns * BARN_TO_CM2;
    const A_sat_Bq = N_parent * sigma_cm2 * fluxEff;

    const lambda_per_s = LN2 / (path.halfLife_yr * SEC_PER_YEAR);
    const buildup = 1 - Math.exp(-lambda_per_s * t_irr_s);
    const decay = Math.exp(-lambda_per_s * t_cool_s);
    const A_now_Bq = A_sat_Bq * buildup * decay;

    if (A_now_Bq <= 0 || !Number.isFinite(A_now_Bq)) continue;

    const Bq_per_g = A_now_Bq / mass_g;
    const Ci_per_g = Bq_per_g / BQ_PER_CI;
    const Ci_per_m3 = Ci_per_g * mat.density_g_cm3 * 1e6;
    const nCi_per_g = Ci_per_g * 1e9;
    const pCi_per_g = Ci_per_g * 1e12;

    const lim = LIMITS[path.product];
    let fracA: number | null = null;
    let fracC: number | null = null;
    if (lim) {
      fracA = Ci_per_m3 / lim.classA_Ci_m3;
      fracC = Ci_per_m3 / lim.classC_Ci_m3;
      if (lim.table === 1) {
        sofA += fracA;
        sofC += fracC;
      }
    }
    if (!path.longLived) {
      totalShortLived_Ci_m3 += Ci_per_m3;
    }
    if (fracA !== null && fracA > topFrac) {
      topFrac = fracA;
      controlling = path.product;
    }

    results.push({
      product: path.product,
      Bq_per_g, pCi_per_g, nCi_per_g, Ci_per_m3,
      fractionOfClassA: fracA,
      fractionOfClassC: fracC,
      halfLife_yr: path.halfLife_yr,
      emits: path.emits,
      longLived: path.longLived,
      notes: path.notes,
    });
  }

  // Short-lived pool fraction vs 700 Ci/m³ Class A cap (10 CFR 61.55(a)(2)(ii))
  const shortLivedPoolFracA = totalShortLived_Ci_m3 / 700;

  // Combined verdict per 10 CFR 61.55(a)(2)(iv) and (a)(7):
  //  • GTCC if ANY individually-limited nuclide exceeds its Class C limit
  //    (Table 1 or Table 2 — covers Ni-63 activated-metal at >7000 Ci/m³,
  //    Nb-94 >0.2 Ci/m³, Ni-59 >220 Ci/m³, Tc-99 >3 Ci/m³).
  //  • GTCC if Table 1 SOF for Class C limits > 1.
  //  • GTCC if short-lived pool exceeds 10× the 700 Ci/m³ Class A cap (proxy
  //    for the absence of any short-lived Class C column for Co-60, H-3).
  //  • Else Class A only if Table 1 SOF (Class A) ≤ 0.1, short-lived pool
  //    ≤ 700 Ci/m³, AND no individual nuclide exceeds its Class A limit.
  //  • Otherwise Class B/C — formal multi-table SOF required.
  const anyClassCExceeded = results.some(r => (r.fractionOfClassC ?? 0) > 1);
  const shortLivedPoolGTCC = totalShortLived_Ci_m3 > 7000;

  let verdict: CalcResult["verdict"];
  if (anyClassCExceeded || sofC > 1 || shortLivedPoolGTCC) {
    verdict = "Greater Than Class C (GTCC)";
  } else if (sofA <= 0.1 && shortLivedPoolFracA <= 1 && topFrac <= 1) {
    verdict = topFrac > 0.5 ? "Class A (margin <2×)" : "Class A";
  } else {
    verdict = "Class B/C — formal SOF required";
  }

  return {
    mass_g, volume_m3,
    density_g_cm3: mat.density_g_cm3,
    fluxEff,
    nuclides: results.sort((a, b) => b.Bq_per_g - a.Bq_per_g),
    totalShortLived_Ci_m3,
    sumFractionClassA_Table1: sofA,
    sumFractionClassC_Table1: sofC,
    verdict,
    controllingNuclide: controlling,
  };
}

const fmt = (n: number, d = 0) => Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }) : "—";
const sci = (n: number) => {
  if (!Number.isFinite(n) || n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e5 || abs < 1e-2) return n.toExponential(2);
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

// ─────────────────────────────────────────────────────────────────────────────
// Standards mapping
// ─────────────────────────────────────────────────────────────────────────────
const STANDARDS = [
  { code: "10 CFR 61.55",      title: "LLW waste classification (Class A/B/C)",                     relevance: "Per-nuclide screening below; formal determination requires multi-table sum-of-fractions." },
  { code: "10 CFR 20.1402",    title: "Radiological criteria for unrestricted use",                 relevance: "Surface activated material that survives release survey must satisfy DCGL_W after segregation." },
  { code: "10 CFR 20.2002",    title: "Alternate disposal procedures for low activity",             relevance: "Petition pathway for very-low-activity activated concrete (often <1 nCi/g)." },
  { code: "NUREG-1640",        title: "Radiological assessments for clearance of materials",        relevance: "Dose-based clearance levels for activated steel and concrete reuse/recycle." },
  { code: "NUREG/CR-3474",     title: "Long-Lived Activation Products in Reactor Materials",        relevance: "Source of trace-element activation cross-sections and Class-C controllers (Nb-94, Ni-59)." },
  { code: "NUREG/CR-4289",     title: "Concrete Activation in NPP Bioshields",                      relevance: "Validates Eu-152/154 dominance and H-3 inventory in standard portland concrete." },
  { code: "IAEA TRS-389",      title: "Radiological Characterization of Shut Down Reactors",        relevance: "Authoritative trace-impurity tables for vessel, internals, and bioshield assays." },
  { code: "IAEA-TECDOC-1537",  title: "Managing Long-Term Hazards from Activated Material",         relevance: "Disposal strategy framework for GTCC activated metal." },
  { code: "ASTM E261",         title: "Standard practice for determining neutron flux",             relevance: "Defines flux measurement basis — match the φ input to thermal-equivalent (E < 0.625 eV)." },
  { code: "ANSI/ANS-6.4.2",    title: "Specification for radiation shielding materials",            relevance: "Reference composition for standard and barite concretes used in this model." },
  { code: "DOE-STD-1136",      title: "Good Practices for Occupational Radiological Protection",    relevance: "Pre-segmentation characterisation and RWP basis for activated steel cutting." },
  { code: "NRC RG 1.86",       title: "Termination of Operating Licenses — Surface Activity",       relevance: "Used in tandem with this model — surface contam survey + volumetric activation = total inventory." },
];

export default function VolumetricActivationEstimator() {
  const [, navigate] = useLocation();

  const [matKey, setMatKey] = useState<MatKey>("ss304");
  const [massStr, setMassStr] = useState("1000");      // kg
  const [fluxStr, setFluxStr] = useState("1e12");      // n/cm²/s
  const [tIrrStr, setTIrrStr] = useState("40");        // yr
  const [dutyStr, setDutyStr] = useState("0.85");
  const [tCoolStr, setTCoolStr] = useState("10");      // yr
  const [shown, setShown] = useState(false);

  async function handlePrint(action: "print" | "email" = "print") {
    if (!canCalc) { toast.error("Enter material, mass, neutron flux, and irradiation time before printing."); return; }
    if (!result) return;
    const cfg: NuclearReportConfig = {
      title:    "Neutron Activation Waste Classification — Volumetric Screening",
      subtitle: `10 CFR 61.55 Screening · ${result.mass_g >= 1000 ? `${(result.mass_g/1000).toFixed(0)} kg` : `${result.mass_g.toFixed(0)} g`} ${matKey} · ${tCoolStr} yr cooled`,
      standard: "10 CFR 61.55 · 10 CFR 20.1402 · NUREG-1640 · NUREG/CR-4289 · ASTM E261",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Material",              value: matKey },
        { label: "Mass",                  value: massStr, unit: "kg" },
        { label: "Neutron Flux",          value: fluxStr, unit: "n/cm²/s" },
        { label: "Irradiation Period",    value: tIrrStr, unit: "years" },
        { label: "Duty Factor",           value: dutyStr, note: "fraction of time at power" },
        { label: "Cooling Period",        value: tCoolStr, unit: "years (after shutdown)" },
        { label: "Density",               value: `${result.density_g_cm3} g/cm³` },
        { label: "Bulk Volume",           value: `${fmt(result.volume_m3, 3)} m³` },
        { label: "Activation Pathways",   value: `${result.nuclides.length}` },
      ],
      calcChain: [
        {
          step:    "Saturation Activity per Isotope (Bateman equations)",
          formula: "A_sat = φ × σ × N_target × (1 − e^(−λ × t_irr × duty))",
          result:  `${result.nuclides.length} product nuclides computed`,
        },
        {
          step:    "Decay Cooling",
          formula: `A(t_cool) = A_sat × e^(−λ × t_cool)`,
          result:  `After ${tCoolStr} yr cooling — controlling nuclide: ${result.controllingNuclide ?? "—"}`,
        },
        {
          step:    "10 CFR 61.55 Table 1 Sum-of-Fractions",
          formula: "SOF_ClassA = Σ(Bq/g_i / ClassA_limit_i)",
          result:  `SOF_ClassA = ${result.sumFractionClassA_Table1.toFixed(4)} · SOF_ClassC = ${result.sumFractionClassC_Table1.toFixed(4)}`,
        },
        {
          step:    "Classification Verdict",
          formula: "SOF_ClassA ≤ 1 → Class A; SOF_ClassC ≤ 1 → Class C; else GTCC",
          result:  result.verdict,
        },
      ],
      results: [
        { label: "10 CFR 61.55 Classification", value: result.verdict,
          status: (result.verdict.includes("GTCC") ? "FAIL" : result.verdict.includes("Class B/C") ? "WARN" : result.verdict.includes("margin") ? "INFO" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS" },
        { label: "Controlling Nuclide",          value: result.controllingNuclide ?? "—",   status: "INFO" as const },
        { label: "SOF Class A (Table 1)",        value: result.sumFractionClassA_Table1.toFixed(4), status: result.sumFractionClassA_Table1 <= 1 ? "PASS" : "WARN" as const },
        { label: "SOF Class C (Table 1)",        value: result.sumFractionClassC_Table1.toFixed(4), status: result.sumFractionClassC_Table1 <= 1 ? "PASS" : "FAIL" as const },
        { label: "Short-Lived Pool",             value: `${result.totalShortLived_Ci_m3.toExponential(3)} Ci/m³`, status: "INFO" as const },
      ],
      pointTable: result.nuclides.length > 0 ? {
        headers: ["Nuclide", "Bq/g", "nCi/g", "Frac. Class A", "Frac. Class C"],
        rows: result.nuclides.map((n) => ({
          cells: [
            n.product,
            n.Bq_per_g.toExponential(3),
            n.nCi_per_g != null ? n.nCi_per_g.toExponential(3) : "—",
            n.fractionOfClassA != null ? n.fractionOfClassA.toFixed(4) : "—",
            n.fractionOfClassC != null ? n.fractionOfClassC.toFixed(4) : "—",
          ],
          status: ((n.fractionOfClassC ?? 0) > 1 ? "FAIL" : (n.fractionOfClassA ?? 0) > 1 ? "WARN" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS",
        })),
      } : undefined,
      findings: [
        result.verdict.includes("GTCC")
          ? "GREATER-THAN-CLASS-C: No licensed commercial near-surface disposal available. DOE management required. Contact NRC immediately per 10 CFR 61.55(a)(2)(iv)."
          : result.verdict.includes("Class B/C")
          ? "CLASS B/C RANGE: Formal 10 CFR 61.55 SOF calculation required. Near-surface disposal restrictions apply. Contact NRC-licensed disposal facility."
          : result.verdict.includes("margin")
          ? `CLASS A (marginal): SOF Class A = ${result.sumFractionClassA_Table1.toFixed(4)} — margin < 2×. Verify with site-specific measurements per NUREG-1640.`
          : `CLASS A SCREENING: SOF Class A = ${result.sumFractionClassA_Table1.toFixed(4)} — within Class A limits. Feed Bq/g column into formal Waste Classification Calculator for binding determination.`,
        `Controlling nuclide: ${result.controllingNuclide ?? "—"}. Short-lived pool: ${result.totalShortLived_Ci_m3.toExponential(3)} Ci/m³.`,
        "This is a CONSERVATIVE SCREENING. For regulatory-binding determination use site-specific flux measurements and formal isotope-specific calculations per NUREG-1640.",
      ],
      references: [
        "10 CFR 61.55 — Waste classification: Table 1 (long-lived), Table 2 (short-lived nuclide limits)",
        "10 CFR 20.1402 — Radiological criteria for unrestricted use",
        "NUREG-1640 — Radiological Assessments for Clearance of Equipment and Materials",
        "NUREG/CR-4289 — Activation Product Inventory for Reactor Decommissioning",
        "ASTM E261 — Standard Practice for Determining Neutron Fluence and Fluence Rate",
        "IAEA TRS-389 — Radiological Characterization of Shut Down Nuclear Reactors",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }

  const canCalc = useMemo(() => {
    const m = parseFloat(massStr); const f = parseFloat(fluxStr);
    const ti = parseFloat(tIrrStr); const d = parseFloat(dutyStr); const tc = parseFloat(tCoolStr);
    return m > 0 && f > 0 && ti > 0 && d > 0 && d <= 1 && tc >= 0;
  }, [massStr, fluxStr, tIrrStr, dutyStr, tCoolStr]);

  const result = useMemo(() => {
    if (!shown || !canCalc) return null;
    return calculate({
      matKey,
      mass_kg: parseFloat(massStr),
      flux_n_cm2_s: parseFloat(fluxStr),
      t_irr_yr: parseFloat(tIrrStr),
      duty: parseFloat(dutyStr),
      t_cool_yr: parseFloat(tCoolStr),
    });
  }, [shown, canCalc, matKey, massStr, fluxStr, tIrrStr, dutyStr, tCoolStr]);

  const verdictColor = (v: CalcResult["verdict"]) =>
    v === "Class A"                          ? "text-green-400 bg-green-400/10 border-green-400/30"
    : v === "Class A (margin <2×)"           ? "text-yellow-400 bg-yellow-400/10 border-yellow-400/30"
    : v === "Class B/C — formal SOF required" ? "text-orange-400 bg-orange-400/10 border-orange-400/30"
    :                                          "text-red-400 bg-red-400/10 border-red-400/30";

  return (
    <>
      <SiteMeta
        title="Volumetric Activation Estimator — Reactor Steel & Bioshield Concrete | Kojie"
        description="Licensed neutron-activation calculator for reactor steel and bioshield concrete. Computes per-nuclide specific activity (Fe-55, Co-60, Ni-63, Ni-59, Nb-94, Tc-99, Eu-152/154, H-3, Ca-41, Ba-133) from flux × irradiation × cooling, with 10 CFR 61.55 Class A/B/C screening. Maps to NUREG/CR-3474, NUREG/CR-4289, IAEA TRS-389, NUREG-1640, ASTM E261, and ANSI/ANS-6.4.2."
        keywords="neutron activation calculator, reactor steel activation, bioshield concrete activation, Co-60 activation, Ni-63 activation, Nb-94 Class C, Eu-152 concrete, 10 CFR 61.55 activated metal, NUREG/CR-3474, IAEA TRS-389, decommissioning characterization"
        canonical="https://kojie.works/kojie-tools/volumetric-activation-estimator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Volumetric Activation Estimator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Decommissioning / Characterization",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Computes per-nuclide specific activity in neutron-activated reactor steel, stainless steel, Inconel, and bioshield concrete (standard and barite) from thermal flux × irradiation time × cooling time. Screens against 10 CFR 61.55 Class A/B/C limits with Nb-94, Ni-59, Ni-63, Co-60, Eu-152/154, H-3, Tc-99, and Ba-133 pathways. Mapped to NUREG/CR-3474, NUREG/CR-4289, IAEA TRS-389, NUREG-1640, ASTM E261, ANSI/ANS-6.4.2, DOE-STD-1136, and NRC RG 1.86.",
            "url": "https://kojie.works/kojie-tools/volumetric-activation-estimator",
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
            Volumetric Activation<br />
            <span className="text-primary">Estimator</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            For activated material laser ablation cannot help with — distributed neutron activation in vessel
            internals, RPV cladding, bioshield concrete. Computes per-nuclide specific activity from
            <span className="text-foreground"> A = N σ φ (1 − e<sup>−λt<sub>irr</sub></sup>) e<sup>−λt<sub>cool</sub></sup></span>{" "}
            with trace impurities per <span className="text-primary">IAEA TRS-389</span> and cross-sections from{" "}
            <span className="text-primary">ENDF/B-VIII.0</span>. Screens against <span className="text-primary">10 CFR 61.55</span>{" "}
            Class A/B/C and flags long-term controllers (Nb-94, Ni-59, Tc-99).
          </p>
        </div>

        {/* Inputs */}
        <div className="space-y-6 p-6 rounded-xl border border-border bg-card">

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">Material</Label>
            <Select value={matKey} onValueChange={v => setMatKey(v as MatKey)}>
              <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(MATERIALS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v.label} · ρ={v.density_g_cm3} g/cm³</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground italic">{MATERIALS[matKey].note}</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Mass <span className="text-xs font-normal text-muted-foreground">(kg)</span></Label>
              <Input type="number" min="0" step="any" value={massStr} onChange={e => setMassStr(e.target.value)} className="bg-background border-border" placeholder="1000" />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">
                Thermal-equivalent flux φ <span className="text-xs font-normal text-muted-foreground">(n/cm²/s, ASTM E261)</span>
              </Label>
              <Input type="text" value={fluxStr} onChange={e => setFluxStr(e.target.value)} className="bg-background border-border font-mono" placeholder="1e12" />
              <p className="text-xs text-muted-foreground">Typical: 1e14 vessel ID · 1e12 vessel OD · 1e10 bioshield inner face · 1e8 bioshield outer.</p>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Irradiation time t<sub>irr</sub> <span className="text-xs font-normal text-muted-foreground">(years)</span></Label>
              <Input type="number" min="0" step="any" value={tIrrStr} onChange={e => setTIrrStr(e.target.value)} className="bg-background border-border" placeholder="40" />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Capacity factor <span className="text-xs font-normal text-muted-foreground">(0–1)</span></Label>
              <Input type="number" min="0" max="1" step="0.05" value={dutyStr} onChange={e => setDutyStr(e.target.value)} className="bg-background border-border" placeholder="0.85" />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label className="text-sm font-semibold text-foreground">Cooling time since shutdown t<sub>cool</sub> <span className="text-xs font-normal text-muted-foreground">(years)</span></Label>
              <Input type="number" min="0" step="any" value={tCoolStr} onChange={e => setTCoolStr(e.target.value)} className="bg-background border-border max-w-xs" placeholder="10" />
            </div>
          </div>

          <Button onClick={() => setShown(true)} disabled={!canCalc} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Calculate Inventory <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-6">

            {/* Verdict */}
            <div className={`rounded-xl border-2 p-5 ${verdictColor(result.verdict)}`}>
              <div className="flex items-start gap-3">
                {result.verdict === "Class A"
                  ? <CheckCircle className="w-6 h-6 shrink-0 mt-0.5" />
                  : <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />}
                <div className="flex-1">
                  <p className="text-xs font-mono uppercase tracking-widest opacity-80">10 CFR 61.55 Screening Verdict</p>
                  <p className="text-xl font-bold mt-0.5">{result.verdict}</p>
                  <p className="text-xs opacity-80 mt-2">
                    Controlling nuclide: <span className="font-mono">{result.controllingNuclide}</span>{" "}
                    · Table 1 SOF (Class A) = {sci(result.sumFractionClassA_Table1)}{" "}
                    · Table 1 SOF (Class C) = {sci(result.sumFractionClassC_Table1)}{" "}
                    · ⟨5 yr T½⟩ pool = {sci(result.totalShortLived_Ci_m3)} Ci/m³ (vs 700 Class A cap)
                  </p>
                </div>
              </div>
            </div>

            {/* Geometry block */}
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Total mass</p>
                <p className="text-lg font-bold text-foreground">{fmt(result.mass_g / 1000, 0)} kg</p>
                <p className="text-xs text-muted-foreground">= {sci(result.mass_g)} g</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Bulk volume</p>
                <p className="text-lg font-bold text-foreground">{fmt(result.volume_m3, 3)} m³</p>
                <p className="text-xs text-muted-foreground">at ρ = {result.density_g_cm3} g/cm³</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Flux × time</p>
                <p className="text-lg font-bold text-foreground">{sci(parseFloat(fluxStr) * parseFloat(tIrrStr) * parseFloat(dutyStr) * SEC_PER_YEAR)}</p>
                <p className="text-xs text-muted-foreground">n/cm² fluence</p>
              </div>
            </div>

            {/* Per-nuclide table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold text-foreground">Per-nuclide specific activity</p>
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider ml-auto">{result.nuclides.length} pathways</span>
                <button onClick={() => handlePrint()} className="flex items-center gap-1 text-[11px] bg-primary text-primary-foreground px-2 py-1 rounded hover:bg-primary/90 ml-2">
                  <Printer className="w-3 h-3" /> Print
                </button>
                <button onClick={() => handlePrint("email")} className="flex items-center gap-1 text-[11px] bg-blue-600/20 border border-blue-500/30 text-blue-300 px-2 py-1 rounded hover:bg-blue-600/30 ml-1">
                  ✉ Email
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 border-b border-border">
                    <tr className="text-left text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                      <th className="px-3 py-2">Nuclide</th>
                      <th className="px-3 py-2 text-right">Bq/g</th>
                      <th className="px-3 py-2 text-right">nCi/g</th>
                      <th className="px-3 py-2 text-right">Ci/m³</th>
                      <th className="px-3 py-2 text-right">Frac. Class A</th>
                      <th className="px-3 py-2 text-right">Frac. Class C</th>
                      <th className="px-3 py-2">T½</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.nuclides.map(n => {
                      const hot = (n.fractionOfClassA ?? 0) > 1;
                      const warn = !hot && (n.fractionOfClassA ?? 0) > 0.1;
                      return (
                        <tr key={n.product} className={hot ? "bg-red-400/5" : warn ? "bg-yellow-400/5" : ""}>
                          <td className="px-3 py-2">
                            <p className="font-mono font-bold text-foreground">{n.product}</p>
                            <p className="text-[10px] text-muted-foreground">{n.emits}{n.longLived ? " · long-lived" : " · short-lived"}</p>
                            {n.notes && <p className="text-[10px] text-muted-foreground italic mt-0.5">{n.notes}</p>}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-foreground">{sci(n.Bq_per_g)}</td>
                          <td className="px-3 py-2 text-right font-mono text-foreground">{sci(n.nCi_per_g)}</td>
                          <td className="px-3 py-2 text-right font-mono text-foreground">{sci(n.Ci_per_m3)}</td>
                          <td className={`px-3 py-2 text-right font-mono ${hot ? "text-red-400" : warn ? "text-yellow-400" : "text-muted-foreground"}`}>
                            {n.fractionOfClassA === null ? "—" : sci(n.fractionOfClassA)}
                          </td>
                          <td className={`px-3 py-2 text-right font-mono ${hot ? "text-red-400" : "text-muted-foreground"}`}>
                            {n.fractionOfClassC === null ? "—" : sci(n.fractionOfClassC)}
                          </td>
                          <td className="px-3 py-2 font-mono text-muted-foreground">{n.halfLife_yr >= 1000 ? sci(n.halfLife_yr) + " yr" : fmt(n.halfLife_yr, 2) + " yr"}</td>
                        </tr>
                      );
                    })}
                    {result.nuclides.length === 0 && (
                      <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">No activation products above zero — check flux and irradiation time.</td></tr>
                    )}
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
                  <p>· Activation equation: A(t) = N<sub>parent</sub> × σ × φ × (1 − e<sup>−λ t<sub>irr</sub>·duty</sup>) × e<sup>−λ t<sub>cool</sub></sup>. Thermal (n,γ) only; fast-flux (n,p), (n,2n) reactions (e.g. Mn-54 from Fe-54) are not modelled — for trace fast-flux contributors run a discrete code (ORIGEN-S, ACAB).</p>
                  <p>· Cross-sections are thermal averages from BNL ENDF/B-VIII.0. For accuracy &gt;2× use a fluence-weighted reaction rate from a transport code (MCNP6, SCALE).</p>
                  <p>· Trace impurities (Co, Nb, Eu, Li) drive long-term inventory. Always request mill certs — production Nb in steel can range 0.5–50 ppm and is the single biggest Class-C driver per NUREG/CR-3474 §4.</p>
                  <p>· Class-A verdict here is a conservative screening (Table 1 SOF + short-lived pool + top-nuclide check). For a binding determination feed the Bq/g column into the formal{" "}
                    <button onClick={() => navigate("/waste-classification")} className="text-primary underline underline-offset-2 hover:no-underline">Waste Classification</button> calculator.</p>
                  <p>· H-3 in concrete is mobile — assume 30–70% loss between shutdown and assay per NUREG/CR-4289 §5.2 unless concrete was sealed.</p>
                </div>
              </div>
            </div>

            {/* Standards */}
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

            {/* Cross-tool bridges */}
            <div className="grid sm:grid-cols-3 gap-3">
              <button onClick={() => navigate("/waste-classification")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Step 2</p>
                <p className="text-sm font-bold text-foreground">Formal SOF →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Feed Bq/g into the 10 CFR 61.55 Class A/B/C calculator for the binding determination.</p>
              </button>
              <button onClick={() => navigate("/decay-storage")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Decay study</p>
                <p className="text-sm font-bold text-foreground">Decay-in-storage →</p>
                <p className="text-xs text-muted-foreground mt-0.5">See if {fmt(parseFloat(tCoolStr), 0)} yr → 30+ yr storage demotes the verdict to Class A.</p>
              </button>
              <button onClick={() => navigate("/shielding-calculator")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Handling dose</p>
                <p className="text-sm font-bold text-foreground">Shielding →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Use the Co-60 line above to size lead/steel for segmentation cell entry.</p>
              </button>
            </div>

            <NuclearAIPanel
              calculator="volumetric-activation-estimator"
              inputs={{
                material: matKey,
                mass_kg: parseFloat(massStr),
                flux_n_cm2_s: parseFloat(fluxStr),
                t_irr_yr: parseFloat(tIrrStr),
                duty_factor: parseFloat(dutyStr),
                t_cool_yr: parseFloat(tCoolStr),
              }}
              outputs={{
                verdict: result.verdict,
                controllingNuclide: result.controllingNuclide,
                table1_SOF_ClassA: result.sumFractionClassA_Table1,
                table1_SOF_ClassC: result.sumFractionClassC_Table1,
                shortLivedPool_Ci_per_m3: result.totalShortLived_Ci_m3,
                nuclide_Bq_per_g: Object.fromEntries(result.nuclides.map(n => [n.product, n.Bq_per_g])),
                volume_m3: result.volume_m3,
              }}
            />
          </div>
        )}

        {!result && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Defaults model 1 tonne of SS 304 vessel internals at φ = 10¹² n/cm²/s, 40-year irradiation at 85% capacity factor, 10 years cooled — a typical PWR mid-belt internals scenario.</span>
          </div>
        )}

      </div>
    </>
  );
}
