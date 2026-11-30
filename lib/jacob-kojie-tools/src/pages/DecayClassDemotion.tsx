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
  CalendarClock,
  Activity,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const LN2 = Math.log(2);
const BQ_PER_CI = 3.7e10;
const MAX_SEARCH_YR = 10000;  // Analysis horizon — nuclides not demoting by this are flagged "no demotion within horizon"

// ─────────────────────────────────────────────────────────────────────────────
// Nuclide library
// Half-lives from NNDC NuDat 3.0; 10 CFR 61.55 Tables 1 & 2 (Class A/B/C limits)
// All limits stored as Ci/m³ unless `unit === "nCi/g"` (TRU).
// ─────────────────────────────────────────────────────────────────────────────
type LimitUnit = "Ci/m3" | "nCi/g";

interface Nuclide {
  key: string;
  label: string;
  halfLife_yr: number;
  classA: number;
  classB: number | null;     // null = no Class B column (Table 1 long-lived)
  classC: number;
  unit: LimitUnit;
  table: 1 | 2;
  notes?: string;
}

const NUCLIDES: Nuclide[] = [
  // Table 2 (short-lived, T½ ≤ 5 yr OR specifically listed)
  { key: "H-3",    label: "H-3 (tritium)",                                 halfLife_yr: 12.32,    classA: 40,    classB: null, classC: 40,    unit: "Ci/m3", table: 2, notes: "Class A only (≤40 Ci/m³); mobile — partial loss during storage." },
  { key: "Co-60",  label: "Co-60",                                         halfLife_yr: 5.271,    classA: 700,   classB: null, classC: 700,   unit: "Ci/m3", table: 2, notes: "Covered under ‘<5 yr T½ total’ 700 Ci/m³ Class A cap." },
  { key: "Fe-55",  label: "Fe-55",                                         halfLife_yr: 2.737,    classA: 700,   classB: null, classC: 700,   unit: "Ci/m3", table: 2, notes: "Same short-lived pool." },
  { key: "Ni-63a", label: "Ni-63 (activated metal)",                       halfLife_yr: 101.2,    classA: 35,    classB: 700,  classC: 7000,  unit: "Ci/m3", table: 2 },
  { key: "Sr-90",  label: "Sr-90 (+ Y-90 secular equilibrium)",            halfLife_yr: 28.79,    classA: 0.04,  classB: 150,  classC: 7000,  unit: "Ci/m3", table: 2 },
  { key: "Cs-137", label: "Cs-137 (+ Ba-137m)",                            halfLife_yr: 30.07,    classA: 1,     classB: 44,   classC: 4600,  unit: "Ci/m3", table: 2 },
  { key: "Eu-152", label: "Eu-152",                                        halfLife_yr: 13.54,    classA: 700,   classB: null, classC: 700,   unit: "Ci/m3", table: 2, notes: "Not individually listed; treated under <5 yr pool 700 Ci/m³ cap." },
  { key: "Eu-154", label: "Eu-154",                                        halfLife_yr: 8.601,    classA: 700,   classB: null, classC: 700,   unit: "Ci/m3", table: 2 },

  // Table 1 (long-lived, no Class B column)
  { key: "C-14",   label: "C-14 (activated metal column)",                 halfLife_yr: 5730,     classA: 8,     classB: null, classC: 80,    unit: "Ci/m3", table: 1 },
  { key: "Ni-59",  label: "Ni-59 (activated metal)",                       halfLife_yr: 7.60e4,   classA: 22,    classB: null, classC: 220,   unit: "Ci/m3", table: 1 },
  { key: "Nb-94",  label: "Nb-94 (activated metal)",                       halfLife_yr: 2.03e4,   classA: 0.02,  classB: null, classC: 0.2,   unit: "Ci/m3", table: 1, notes: "Often the GTCC controller in activated steel." },
  { key: "Tc-99",  label: "Tc-99",                                         halfLife_yr: 2.111e5,  classA: 0.3,   classB: null, classC: 3,     unit: "Ci/m3", table: 1 },
  { key: "I-129",  label: "I-129",                                         halfLife_yr: 1.57e7,   classA: 0.008, classB: null, classC: 0.08,  unit: "Ci/m3", table: 1, notes: "Mobile — fuel-cycle waste only." },

  // TRU (nCi/g basis)
  { key: "Pu-241", label: "Pu-241 (β⁻ → Am-241)",                          halfLife_yr: 14.4,     classA: 350,   classB: null, classC: 3500,  unit: "nCi/g", table: 1, notes: "Auto-generates Am-241 via Bateman ingrowth in this solver." },
  { key: "Am-241", label: "Am-241 (initial)",                              halfLife_yr: 432.2,    classA: 10,    classB: null, classC: 100,   unit: "nCi/g", table: 1, notes: "Long-term TRU controller; total = initial + Pu-241 ingrowth." },
  { key: "Pu-239", label: "Pu-239 + Pu-240 (α-TRU > 5 yr T½)",             halfLife_yr: 2.411e4,  classA: 10,    classB: null, classC: 100,   unit: "nCi/g", table: 1 },
];

// Convert any input unit to internal: Ci/m³ for Table-style, nCi/g unchanged.
type InputUnit = "Bq/g" | "pCi/g" | "nCi/g" | "Ci/m3";

function toInternal(value: number, inputUnit: InputUnit, density_g_cm3: number, targetUnit: LimitUnit): number {
  // First, convert value → Ci/g (the universal scalar)
  let Ci_per_g: number;
  switch (inputUnit) {
    case "Bq/g":  Ci_per_g = value / BQ_PER_CI;          break;
    case "pCi/g": Ci_per_g = value * 1e-12;              break;
    case "nCi/g": Ci_per_g = value * 1e-9;               break;
    case "Ci/m3": Ci_per_g = value / (density_g_cm3 * 1e6); break;
  }
  if (targetUnit === "nCi/g") return Ci_per_g * 1e9;
  // Ci/m³
  return Ci_per_g * density_g_cm3 * 1e6;
}

// ─────────────────────────────────────────────────────────────────────────────
// Time-resolved activity solver
// Includes Pu-241 → Am-241 Bateman ingrowth (β⁻ branching ≈ 1.0).
// ─────────────────────────────────────────────────────────────────────────────
function activityAtYear(nuclideKey: string, A0: Record<string, number>, t_yr: number): number {
  const n = NUCLIDES.find(x => x.key === nuclideKey)!;
  const lambda = LN2 / n.halfLife_yr;

  if (nuclideKey === "Am-241") {
    // Total Am-241 = native decay + ingrowth from Pu-241
    const lambda_Am = lambda;
    const Pu = NUCLIDES.find(x => x.key === "Pu-241")!;
    const lambda_Pu = LN2 / Pu.halfLife_yr;
    const Am_native = (A0["Am-241"] ?? 0) * Math.exp(-lambda_Am * t_yr);
    const Pu0 = A0["Pu-241"] ?? 0;
    // Bateman: A_d(t) = A_p0 × λ_d/(λ_p − λ_d) × (e^(−λ_d t) − e^(−λ_p t))
    // Activity-basis Bateman for a daughter from a parent with branching ≈ 1.
    // (Standard form per Cember & Johnson §6.6, branching factor = 1.)
    const Am_ingrowth = Pu0 * (lambda_Am / (lambda_Pu - lambda_Am)) *
                        (Math.exp(-lambda_Am * t_yr) - Math.exp(-lambda_Pu * t_yr));
    return Math.max(0, Am_native + Am_ingrowth);
  }

  const A_init = A0[nuclideKey] ?? 0;
  return A_init * Math.exp(-lambda * t_yr);
}

// ─────────────────────────────────────────────────────────────────────────────
// Classification at one time slice — sum-of-fractions across both tables
// ─────────────────────────────────────────────────────────────────────────────
type WasteClass = "Class A" | "Class B" | "Class C" | "GTCC";
const CLASS_RANK: Record<WasteClass, number> = { "Class A": 0, "Class B": 1, "Class C": 2, "GTCC": 3 };
const worstClass = (a: WasteClass, b: WasteClass): WasteClass =>
  CLASS_RANK[a] >= CLASS_RANK[b] ? a : b;

function classifyAtYear(A0: Record<string, number>, t_yr: number): {
  cls: WasteClass;
  sofA_T1: number; sofC_T1: number;
  sofA_T2: number; sofB_T2: number; sofC_T2: number;
  pool_short_Ci_m3: number;
  controlling: string;
} {
  let sofA_T1 = 0, sofC_T1 = 0;
  let sofA_T2 = 0, sofB_T2 = 0, sofC_T2 = 0;
  let pool_short = 0;
  let topFrac = 0; let controlling = "(none)";

  for (const n of NUCLIDES) {
    const A_t = activityAtYear(n.key, A0, t_yr);
    if (A_t <= 0) continue;

    // The internal-units assumption: stored A0 already in the nuclide's `unit`.
    if (n.table === 1) {
      sofA_T1 += A_t / n.classA;
      sofC_T1 += A_t / n.classC;
    } else {
      sofA_T2 += A_t / n.classA;
      if (n.classB !== null) sofB_T2 += A_t / n.classB;
      sofC_T2 += A_t / n.classC;
      // 700 Ci/m³ pool — short-lived "all other" nuclides with T½ < 5 yr per
      // 10 CFR 61.55 Table 2. Co-60 (T½ 5.27 yr) and Fe-55 (2.74 yr) qualify.
      // Eu-152 (T½ 13.5 yr) and Eu-154 (8.6 yr) do NOT qualify for the <5 yr
      // pool — they are handled under 61.55(a)(6) as unlisted nuclides
      // (default Class A unless their specific activity drives reclassification).
      const inPool = (n.key === "Co-60" || n.key === "Fe-55");
      if (inPool) pool_short += A_t;
    }

    const f = A_t / n.classA;
    if (f > topFrac) { topFrac = f; controlling = n.key; }
  }

  // Per-table verdict
  // Table 1 (long-lived, no Class B): SOF_A ≤ 0.1 → A; SOF_C ≤ 1 → C; else GTCC
  let cls_T1: WasteClass;
  if (sofC_T1 > 1) cls_T1 = "GTCC";
  else if (sofA_T1 <= 0.1) cls_T1 = "Class A";
  else cls_T1 = "Class C";

  // Table 2 (3-tier sum-of-fractions per 10 CFR 61.55(a)(7)):
  //   GTCC iff Class-C SOF > 1 (any nuclide or sum exceeds Class C limits).
  //   Class A iff Class-A SOF ≤ 1 AND short-lived pool ≤ 700 Ci/m³.
  //   Else Class B if Class-B SOF ≤ 1, else Class C.
  // (No 10×700 GTCC trigger — that has no basis in 61.55.)
  let cls_T2: WasteClass;
  if (sofC_T2 > 1) cls_T2 = "GTCC";
  else if (sofB_T2 <= 1 && sofA_T2 <= 1 && pool_short <= 700) cls_T2 = "Class A";
  else if (sofB_T2 <= 1) cls_T2 = "Class B";
  else cls_T2 = "Class C";

  return {
    cls: worstClass(cls_T1, cls_T2),
    sofA_T1, sofC_T1, sofA_T2, sofB_T2, sofC_T2,
    pool_short_Ci_m3: pool_short,
    controlling,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Stable year-of-demotion search.
// Returns the first year after which the class is reached AND maintained
// for the remainder of the analysis horizon — guards against non-monotonic
// behavior from Pu-241 → Am-241 ingrowth (class can worsen before improving).
// Implementation: scan years backward; the stable demotion year for class K
// is one past the latest year where class is worse than K.
// Sampling: every year up to 200, then every 5 years to MAX_SEARCH_YR — fine
// enough to catch the Am-241 peak (~year 75) without N²-cost loops.
// ─────────────────────────────────────────────────────────────────────────────
function buildClassTimeline(A0: Record<string, number>): Array<{ t: number; rank: number }> {
  const ts: number[] = [];
  for (let t = 0; t <= 200; t++) ts.push(t);
  for (let t = 205; t <= MAX_SEARCH_YR; t += 5) ts.push(t);
  return ts.map(t => ({ t, rank: CLASS_RANK[classifyAtYear(A0, t).cls] }));
}

function stableDemotionYear(timeline: Array<{ t: number; rank: number }>, targetRank: number): number | null {
  // Asymptotic class (worst class at horizon) — if worse than target, never demotes
  const horizonRank = timeline[timeline.length - 1].rank;
  if (horizonRank > targetRank) return null;
  // Walk backward to find latest year where class is WORSE than target
  for (let i = timeline.length - 1; i >= 0; i--) {
    if (timeline[i].rank > targetRank) {
      // Stable demotion = next sample point's year
      return i + 1 < timeline.length ? timeline[i + 1].t : null;
    }
  }
  // Class was already met at t=0
  return timeline[0].t;
}

function findDemotionYears(A0: Record<string, number>): {
  toClassC: number | null; toClassB: number | null; toClassA: number | null;
  horizonGTCC: boolean;
}  {
  const timeline = buildClassTimeline(A0);
  const toClassC = stableDemotionYear(timeline, CLASS_RANK["Class C"]);
  const toClassB = stableDemotionYear(timeline, CLASS_RANK["Class B"]);
  const toClassA = stableDemotionYear(timeline, CLASS_RANK["Class A"]);
  const horizonGTCC = timeline[timeline.length - 1].rank === CLASS_RANK["GTCC"];
  return { toClassC, toClassB, toClassA, horizonGTCC };
}

// ─────────────────────────────────────────────────────────────────────────────
// SVG chart
// ─────────────────────────────────────────────────────────────────────────────
function SOFChart({ A0, maxYear }: { A0: Record<string, number>; maxYear: number }) {
  const W = 640, H = 220, PX = 40, PY = 24;
  const xs: number[] = [];
  const yA: number[] = []; const yC: number[] = [];
  const N = 80;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * maxYear;
    xs.push(t);
    const c = classifyAtYear(A0, t);
    // Combined SOF = max of all SOF metrics (clipped at 10 for chart)
    const sofA = Math.min(10, Math.max(c.sofA_T1 * 10, c.sofA_T2, c.pool_short_Ci_m3 / 700));   // ×10 on T1 because Class A bar is 0.1
    const sofC = Math.min(10, Math.max(c.sofC_T1, c.sofC_T2));
    yA.push(sofA); yC.push(sofC);
  }
  const ymax = 4;
  const sx = (t: number) => PX + (t / maxYear) * (W - PX - 8);
  const sy = (v: number) => H - PY - (Math.min(v, ymax) / ymax) * (H - PY - 12);
  const pathA = xs.map((t, i) => `${i === 0 ? "M" : "L"}${sx(t).toFixed(1)},${sy(yA[i]).toFixed(1)}`).join(" ");
  const pathC = xs.map((t, i) => `${i === 0 ? "M" : "L"}${sx(t).toFixed(1)},${sy(yC[i]).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {/* axes */}
      <line x1={PX} y1={H - PY} x2={W - 8} y2={H - PY} stroke="currentColor" strokeOpacity="0.3" />
      <line x1={PX} y1={12} x2={PX} y2={H - PY} stroke="currentColor" strokeOpacity="0.3" />
      {/* class lines */}
      <line x1={PX} y1={sy(1)} x2={W - 8} y2={sy(1)} stroke="#f87171" strokeDasharray="4,3" strokeOpacity="0.7" />
      <text x={W - 12} y={sy(1) - 3} textAnchor="end" fontSize="10" fill="#f87171">SOF = 1 (Class C / GTCC boundary)</text>
      {/* curves */}
      <path d={pathC} fill="none" stroke="#fb923c" strokeWidth="2" />
      <path d={pathA} fill="none" stroke="#34d399" strokeWidth="2" />
      {/* y-axis ticks */}
      {[0, 1, 2, 3, 4].map(v => (
        <g key={v}>
          <line x1={PX - 4} y1={sy(v)} x2={PX} y2={sy(v)} stroke="currentColor" strokeOpacity="0.4" />
          <text x={PX - 6} y={sy(v) + 3} textAnchor="end" fontSize="10" fill="currentColor" fillOpacity="0.6">{v}</text>
        </g>
      ))}
      {/* x-axis ticks */}
      {[0, 0.25, 0.5, 0.75, 1].map(f => {
        const t = f * maxYear;
        return (
          <g key={f}>
            <line x1={sx(t)} y1={H - PY} x2={sx(t)} y2={H - PY + 4} stroke="currentColor" strokeOpacity="0.4" />
            <text x={sx(t)} y={H - PY + 14} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.6">{Math.round(t)} yr</text>
          </g>
        );
      })}
      {/* legend */}
      <g transform={`translate(${PX + 10}, 14)`}>
        <rect x="0" y="-8" width="10" height="2" fill="#34d399" /><text x="14" y="-4" fontSize="11" fill="currentColor" fillOpacity="0.8">Class-A SOF (target ≤ 1)</text>
        <rect x="180" y="-8" width="10" height="2" fill="#fb923c" /><text x="194" y="-4" fontSize="11" fill="currentColor" fillOpacity="0.8">Class-C SOF (target ≤ 1)</text>
      </g>
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Standards
// ─────────────────────────────────────────────────────────────────────────────
const STANDARDS = [
  { code: "10 CFR 61.55",   title: "Waste classification (Class A/B/C, GTCC) — Tables 1 & 2",   relevance: "Master rule. Tool computes sum-of-fractions for both tables at every year of storage." },
  { code: "10 CFR 61.56",   title: "Waste characteristics — physical & chemical form",          relevance: "Drives the storage container choice for the demotion period (carbon-steel B-25 vs HIC)." },
  { code: "10 CFR 20.2001", title: "Disposal by decay-in-storage (Agreement-State option)",     relevance: "Short-lived medical/lab pathway — for activated D&D mixes, demotion (not exemption) is the play." },
  { code: "10 CFR 20.1003", title: "ALARA — As Low As Reasonably Achievable",                   relevance: "Drives the storage-vs-disposal trade-off: storage avoided Class-B/C burial $ vs storage facility OpEx." },
  { code: "NRC RG 1.143",   title: "Design Guidance for Radioactive Waste Management Systems",  relevance: "Provides design basis for LLW storage during the decay-to-demotion period; relevant for storage-container selection over multi-year/decade holds." },
  { code: "NUREG-1640",     title: "Radiological Assessments for Clearance of Materials",       relevance: "If demotion reaches concentrations below clearance, material can leave the LLW stream entirely." },
  { code: "NUREG/CR-3474",  title: "Long-Lived Activation Products in Reactor Materials",       relevance: "Source for long-lived controllers (Nb-94, Ni-59, Tc-99) that produce no demotion within a 10,000-yr analysis horizon." },
  { code: "IAEA SRS-44",    title: "Derivation of Activity Limits for Disposal of Radioactive Waste in Near Surface Facilities", relevance: "International basis for demotion-storage strategy and pool 700 Ci/m³ short-lived cap." },
  { code: "DOE M 435.1-1",  title: "Radioactive Waste Management Manual (Ch IV — LLW)",         relevance: "DOE-complex equivalent of 61.55; uses same SOF construction." },
  { code: "ASTM C1572",     title: "Standard guide for radiological characterization of waste", relevance: "Survey design that feeds the per-nuclide inventory inputs to this solver." },
  { code: "EPRI 1015168",   title: "Decay-in-Storage Strategies for LLW Cost Reduction",        relevance: "Industry experience: 30–60 yr storage routinely demotes Class B reactor waste to Class A." },
  { code: "Cember & Johnson §6.6", title: "Bateman equation — parent/daughter activity ingrowth", relevance: "Source for the Pu-241 → Am-241 ingrowth implementation in this solver." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
const fmt = (n: number, d = 0) => Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }) : "—";
const sci = (n: number) => {
  if (!Number.isFinite(n) || n === 0) return "0";
  const a = Math.abs(n);
  if (a >= 1e5 || a < 0.01) return n.toExponential(2);
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

export default function DecayClassDemotion() {
  const [, navigate] = useLocation();
  const [unit, setUnit] = useState<InputUnit>("Bq/g");
  const [densityStr, setDensityStr] = useState("7.85");
  const [vals, setVals] = useState<Record<string, string>>({
    "Co-60": "1e6",
    "Ni-63a": "5e5",
    "Nb-94": "1e2",
    "Fe-55": "5e4",
    "H-3": "1e3",
    "Eu-152": "0",
    "Eu-154": "0",
    "Cs-137": "0",
    "Sr-90": "0",
    "Ni-59": "0",
    "C-14": "0",
    "Tc-99": "0",
    "I-129": "0",
    "Pu-241": "0",
    "Am-241": "0",
    "Pu-239": "0",
  });
  const [shown, setShown] = useState(false);

  const A0 = useMemo<Record<string, number>>(() => {
    const out: Record<string, number> = {};
    const rho = parseFloat(densityStr) || 7.85;
    for (const n of NUCLIDES) {
      const raw = parseFloat(vals[n.key] ?? "0");
      if (!Number.isFinite(raw) || raw <= 0) continue;
      out[n.key] = toInternal(raw, unit, rho, n.unit);
    }
    return out;
  }, [vals, unit, densityStr]);

  const result = useMemo(() => {
    if (!shown) return null;
    const now = classifyAtYear(A0, 0);
    const dem = findDemotionYears(A0);
    const milestones = [0, 10, 30, 50, 100, 300].map(t => ({ t, ...classifyAtYear(A0, t) }));
    return { now, dem, milestones };
  }, [shown, A0]);

  const chartMaxYear = result?.dem.toClassA && result.dem.toClassA > 0
    ? Math.max(50, Math.min(1000, Math.ceil(result.dem.toClassA * 1.2)))
    : 300;

  const verdictColor = (v: WasteClass) =>
    v === "Class A" ? "text-green-400 bg-green-400/10 border-green-400/30"
    : v === "Class B" ? "text-yellow-400 bg-yellow-400/10 border-yellow-400/30"
    : v === "Class C" ? "text-orange-400 bg-orange-400/10 border-orange-400/30"
    : "text-red-400 bg-red-400/10 border-red-400/30";

  return (
    <>
      <SiteMeta
        title="Decay-in-Storage Class Demotion Solver | Kojie"
        description="Licensed time-dependent waste-class solver: enter per-nuclide activity in activated steel/concrete or contaminated waste, get the year of demotion from GTCC → Class C → B → A under 10 CFR 61.55. Handles Pu-241 → Am-241 Bateman ingrowth and flags long-lived controllers (Nb-94, Ni-59, Tc-99) that produce no demotion within a 10,000-yr analysis horizon. Maps to 10 CFR 61.55/56, IAEA SRS-44, NUREG-1640, NUREG/CR-3474, EPRI 1015168, DOE M 435.1-1, ASTM C1572."
        keywords="decay in storage, waste classification demotion, 10 CFR 61.55 sum of fractions, GTCC to Class A, Pu-241 Am-241 ingrowth Bateman, decommissioning LLW storage strategy, EPRI 1015168, NUREG/CR-3474"
        canonical="https://kojie.works/kojie-tools/decay-class-demotion"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Decay-in-Storage Class Demotion Solver",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Decommissioning / Waste Classification",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Time-dependent multi-nuclide 10 CFR 61.55 waste-classification solver. Computes year-of-demotion from GTCC → Class C → Class B → Class A for any user-defined inventory of Co-60, Fe-55, Ni-63, Sr-90, Cs-137, Eu-152/154, H-3, Ni-59, Nb-94, C-14, Tc-99, I-129, Pu-241, Am-241, and Pu-239. Implements Pu-241 → Am-241 Bateman ingrowth and flags long-lived controllers (Nb-94, Ni-59, Tc-99, I-129) that produce no demotion within a 10,000-yr analysis horizon when they exceed Class C limits.",
            "url": "https://kojie.works/kojie-tools/decay-class-demotion",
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
            Decay-in-Storage<br />
            <span className="text-primary">Class Demotion Solver</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            For when the activation estimator says GTCC and you want to know whether 30 or 300 years
            of storage will demote it. Computes the year of demotion to Class C, Class B, and Class A under
            <span className="text-foreground"> 10 CFR 61.55</span> Tables 1 &amp; 2 with full sum-of-fractions,
            and includes <span className="text-primary">Pu-241 → Am-241 Bateman ingrowth</span> so the TRU answer is right.
            Flags long-lived controllers (Nb-94, Ni-59, Tc-99, I-129) that produce no demotion within the 10,000-year analysis horizon.
          </p>
        </div>

        {/* Inputs */}
        <div className="space-y-6 p-6 rounded-xl border border-border bg-card">

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Input unit</Label>
              <Select value={unit} onValueChange={v => setUnit(v as InputUnit)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bq/g">Bq / g (becquerels per gram)</SelectItem>
                  <SelectItem value="pCi/g">pCi / g</SelectItem>
                  <SelectItem value="nCi/g">nCi / g</SelectItem>
                  <SelectItem value="Ci/m3">Ci / m³ (already volumetric)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Material density <span className="text-xs font-normal text-muted-foreground">(g/cm³)</span></Label>
              <Input type="number" min="0" step="any" value={densityStr} onChange={e => setDensityStr(e.target.value)} className="bg-background border-border" placeholder="7.85" />
              <p className="text-xs text-muted-foreground">Steel 7.85 · SS 8.0 · Inconel 8.47 · concrete 2.35 · barite 3.5 — needed to convert {unit} ↔ Ci/m³.</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">Per-nuclide initial activity ({unit}) — leave 0 to exclude</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {NUCLIDES.map(n => (
                <div key={n.key} className="flex items-center gap-2 bg-background/50 border border-border rounded px-2 py-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono font-bold text-foreground truncate">{n.label}</p>
                    <p className="text-[10px] text-muted-foreground">T½ {n.halfLife_yr >= 1000 ? sci(n.halfLife_yr) + " yr" : n.halfLife_yr + " yr"} · {n.unit === "Ci/m3" ? `${n.classA}/${n.classC} Ci/m³ A/C` : `${n.classA}/${n.classC} nCi/g A/C`}</p>
                  </div>
                  <Input
                    type="text"
                    value={vals[n.key] ?? "0"}
                    onChange={e => setVals(v => ({ ...v, [n.key]: e.target.value }))}
                    className="bg-background border-border w-24 h-7 text-xs font-mono"
                  />
                </div>
              ))}
            </div>
          </div>

          <Button onClick={() => setShown(true)} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Solve Demotion Timeline <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-6">

            {/* Verdict + demotion years */}
            <div className={`rounded-xl border-2 p-5 ${verdictColor(result.now.cls)}`}>
              <div className="flex items-start gap-3">
                {result.now.cls === "Class A" ? <CheckCircle className="w-6 h-6 shrink-0 mt-0.5" /> : <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />}
                <div className="flex-1">
                  <p className="text-xs font-mono uppercase tracking-widest opacity-80">Current Verdict (t = 0)</p>
                  <p className="text-xl font-bold mt-0.5">{result.now.cls}</p>
                  <p className="text-xs opacity-80 mt-2">Controlling: <span className="font-mono">{result.now.controlling}</span> · Table 1 SOF<sub>A</sub>={sci(result.now.sofA_T1)}, SOF<sub>C</sub>={sci(result.now.sofC_T1)} · Table 2 SOF<sub>A</sub>={sci(result.now.sofA_T2)}, SOF<sub>B</sub>={sci(result.now.sofB_T2)}, SOF<sub>C</sub>={sci(result.now.sofC_T2)} · short pool {sci(result.now.pool_short_Ci_m3)} Ci/m³</p>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Stable demote to Class C</p>
                <p className="text-2xl font-bold text-orange-400">{result.dem.toClassC === null ? "Not in horizon" : `${result.dem.toClassC} yr`}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Stable demote to Class B</p>
                <p className="text-2xl font-bold text-yellow-400">{result.dem.toClassB === null ? "Not in horizon" : `${result.dem.toClassB} yr`}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Stable demote to Class A</p>
                <p className="text-2xl font-bold text-green-400">{result.dem.toClassA === null ? "Not in horizon" : `${result.dem.toClassA} yr`}</p>
              </div>
            </div>

            {(result.dem.horizonGTCC || result.dem.toClassC === null) && (
              <div className="rounded-xl border-2 border-red-400/40 bg-red-400/10 p-4 text-red-400 text-xs flex gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">No demotion within the {MAX_SEARCH_YR.toLocaleString()}-year analysis horizon.</p>
                  <p className="opacity-80 mt-0.5">Asymptotic class controlled by long-lived nuclide <span className="font-mono">{result.now.controlling}</span> (T½ ≫ engineering timeline). Treat as GTCC for disposal planning: pathway is the GTCC deep-geologic option per DOE/NRC GTCC EIS (NUREG-1573) or a 10 CFR 20.2002 alternate-procedure petition.</p>
                </div>
              </div>
            )}

            {/* SOF chart */}
            <div className="rounded-xl border border-border bg-card p-4 text-foreground">
              <div className="flex items-center gap-2 mb-2">
                <TrendingDown className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold">Sum-of-fractions over storage time (0 → {chartMaxYear} yr)</p>
              </div>
              <SOFChart A0={A0} maxYear={chartMaxYear} />
              <p className="text-[11px] text-muted-foreground mt-2">Class-A SOF normalised so 1.0 = Class A boundary (Table 1 SOF×10, Table 2 SOF, short-lived pool/700 — whichever is highest). Class-C SOF: 1.0 = GTCC boundary.</p>
            </div>

            {/* Milestones table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold text-foreground">Verdict at milestone years</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 border-b border-border">
                    <tr className="text-left text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                      <th className="px-3 py-2">Year</th>
                      <th className="px-3 py-2">Class</th>
                      <th className="px-3 py-2 text-right">Controlling</th>
                      <th className="px-3 py-2 text-right">T1 SOF<sub>A</sub></th>
                      <th className="px-3 py-2 text-right">T1 SOF<sub>C</sub></th>
                      <th className="px-3 py-2 text-right">T2 SOF<sub>B</sub></th>
                      <th className="px-3 py-2 text-right">Pool (Ci/m³)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.milestones.map(m => (
                      <tr key={m.t}>
                        <td className="px-3 py-2 font-mono text-foreground">{m.t}</td>
                        <td className="px-3 py-2"><span className={`font-mono text-[10px] px-2 py-0.5 rounded border ${verdictColor(m.cls)}`}>{m.cls}</span></td>
                        <td className="px-3 py-2 text-right font-mono text-muted-foreground">{m.controlling}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{sci(m.sofA_T1)}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{sci(m.sofC_T1)}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{sci(m.sofB_T2)}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{sci(m.pool_short_Ci_m3)}</td>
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
                  <p>· Decay: A(t) = A₀·e<sup>−λt</sup>, λ = ln 2 / T½, t in years. Annual resolution — sufficient for storage-program planning.</p>
                  <p>· <strong>Pu-241 → Am-241 Bateman</strong>: A<sub>Am</sub>(t) = A<sub>Am</sub>(0)·e<sup>−λ<sub>Am</sub>t</sup> + A<sub>Pu</sub>(0)·[λ<sub>Am</sub>/(λ<sub>Pu</sub>−λ<sub>Am</sub>)]·(e<sup>−λ<sub>Am</sub>t</sup>−e<sup>−λ<sub>Pu</sub>t</sup>). Branching factor for Pu-241 β⁻ → Am-241 ≈ 1.0. For T½(Pu-241) = 14.4 yr and T½(Am-241) = 432 yr, Am-241 peaks around year 75–90.</p>
                  <p>· Table 1 (long-lived) verdict: SOF<sub>A</sub> ≤ 0.1 → Class A; SOF<sub>C</sub> ≤ 1 → Class C; else GTCC. No Class B from Table 1.</p>
                  <p>· Table 2 (short-lived) verdict per 10 CFR 61.55(a)(7): GTCC iff SOF<sub>C</sub> &gt; 1 (any nuclide or the sum exceeds Class-C limits). Class A requires SOF<sub>A</sub> ≤ 1 AND the "&lt; 5 yr T½ all others" short-lived pool ≤ 700 Ci/m³ (covers Co-60 and Fe-55 in this dataset). Otherwise Class B if SOF<sub>B</sub> ≤ 1, else Class C. <strong className="text-foreground">Note</strong>: Eu-152 (T½ 13.5 yr) and Eu-154 (8.6 yr) do not qualify for the &lt;5 yr pool — they are handled under 61.55(a)(6) as unlisted nuclides.</p>
                  <p>· "Stable demotion" = first year the class is reached AND maintained for the remainder of the {MAX_SEARCH_YR.toLocaleString()}-yr analysis horizon. This is the right metric when Pu-241 → Am-241 ingrowth causes the class to worsen before improving (Am-241 peaks ~year 75).</p>
                  <p>· Long-lived controllers in activated steel that defeat decay storage at any practical timescale: <span className="font-mono">Nb-94</span> (T½ 20.3 ka), <span className="font-mono">Ni-59</span> (76 ka), <span className="font-mono">Tc-99</span> (211 ka), <span className="font-mono">I-129</span> (15.7 Ma). If any of these are above Class C now, the answer is "no demotion within horizon" — disposal pathway is GTCC EIS / 20.2002 / deep geologic.</p>
                  <p>· This is a screening solver. For the binding Class-A/B/C determination at a specific year of disposal, use the formal <button onClick={() => navigate("/waste-classification")} className="text-primary underline">Waste Classification</button> tool with the decayed concentrations from this output.</p>
                </div>
              </div>
            </div>

            {/* Standards */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold text-foreground">Standards applicability map</p>
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider ml-auto">{STANDARDS.length} citations</span>
              </div>
              <ul className="divide-y divide-border">
                {STANDARDS.map(s => (
                  <li key={s.code} className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4">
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
                <p className="text-xs text-muted-foreground mt-0.5">Generate the per-nuclide Bq/g inventory that feeds this solver.</p>
              </button>
              <button onClick={() => navigate("/waste-classification")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Binding</p>
                <p className="text-sm font-bold text-foreground">Formal Waste Class →</p>
                <p className="text-xs text-muted-foreground mt-0.5">Run the binding 10 CFR 61.55 determination at the decay-out year.</p>
              </button>
              <button onClick={() => navigate("/cutting-segmentation-selector")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">If GTCC at horizon</p>
                <p className="text-sm font-bold text-foreground">Cutting Selector →</p>
                <p className="text-xs text-muted-foreground mt-0.5">If storage won't help, plan the segmentation cuts.</p>
              </button>
            </div>

            <NuclearAIPanel
              calculator="decay-class-demotion"
              inputs={{
                inputUnit: unit,
                density_g_per_cm3: parseFloat(densityStr),
                nuclide_activity: Object.fromEntries(Object.entries(vals).filter(([, v]) => parseFloat(v) > 0)),
              }}
              outputs={{
                currentClass: result.now.cls,
                controllingNuclide: result.now.controlling,
                stableYearsToClassC: result.dem.toClassC,
                stableYearsToClassB: result.dem.toClassB,
                stableYearsToClassA: result.dem.toClassA,
                gtccAtHorizon: result.dem.horizonGTCC,
                analysisHorizon_yr: MAX_SEARCH_YR,
                sof_table1_classA: result.now.sofA_T1,
                sof_table1_classC: result.now.sofC_T1,
                sof_table2_classB: result.now.sofB_T2,
                shortLivedPool_Ci_per_m3: result.now.pool_short_Ci_m3,
              }}
            />
          </div>
        )}

        {!result && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Activity className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Defaults model an internals-class steel waste stream (1×10⁶ Bq/g Co-60, 5×10⁵ Bq/g Ni-63, 100 Bq/g Nb-94, 5×10⁴ Bq/g Fe-55, 1×10³ Bq/g H-3) — typical PWR vessel internals after 10 yr cooling.</span>
          </div>
        )}

      </div>
    </>
  );
}
