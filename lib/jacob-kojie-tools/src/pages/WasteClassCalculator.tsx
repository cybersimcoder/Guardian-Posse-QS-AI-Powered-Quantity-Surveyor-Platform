/**
 * 10 CFR 61 Waste Classification Calculator
 *
 * Implements the summing-fractions rule from 10 CFR 61.55 to determine
 * Low-Level Radioactive Waste (LLW) class for nuclear D&D projects.
 * Supports C-14, H-3, and 11 other common D&D radionuclides.
 * KUMC Smith-East Lab presets included.
 */

import { useState, useMemo, useEffect } from "react";
import RegGuideCallout from "@/components/RegGuideCallout";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import { useTranslation } from "react-i18next";
import { bridgeSmear, bridgeNdaIsotopes, bridgeDecayStorage, bridgeWasteManifest } from "@/lib/calcDataBridge";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ReferenceLine, ResponsiveContainer, Cell,
} from "recharts";
import { Plus, Trash2, AlertTriangle, CheckCircle2, Info, Archive, ChevronDown, Printer } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";
import { findNuclide } from "@/ontology";

// ── 10 CFR 61.55 Nuclide Database ───────────────────────────────────────────
//
// Wiring policy: Class A/B/C concentration limits (Ci/m³) and table
// assignment come from `@/ontology` (single regulatory source of truth
// — same values SumOfFractionsCalculator and the asset-register manifest
// tool see). Per-isotope display strings (calculator-specific notes,
// condensed half-life formatting) stay local so other calculators can
// render the same nuclide differently. If any of these symbols is
// removed from the ontology or loses its wasteTable / classA fields,
// this module will throw at load — that's intentional.
interface NuclideSpec {
  symbol: string;
  name: string;
  halfLife: string;
  table: 1 | 2;
  classA: number;        // Ci/m³ — Class A concentration limit
  classB: number | null; // Ci/m³ — Class B (Table 2 only)
  classC: number | null; // Ci/m³ — Class C limit; null = same facility as B
  notes?: string;
}

function lookupWaste(id: string): { table: 1 | 2; classA: number; classB: number | null; classC: number | null } {
  const n = findNuclide(id);
  if (!n || n.wasteTable == null || typeof n.classA_Ci_m3 !== "number") {
    throw new Error(`WasteClassCalculator: ontology missing waste-class data for "${id}" (wasteTable + classA required)`);
  }
  // Per-table invariants (10 CFR 61.55):
  //   Table 1 (long-lived): A and C limits required, no B column.
  //   Table 2 (short-lived): A required; B and C optional.
  // Throw-at-load if an ontology entry violates its table shape so under-
  // classification can't silently slip through a future ontology edit.
  if (n.wasteTable === 1 && typeof n.classC_Ci_m3 !== "number") {
    throw new Error(`WasteClassCalculator: "${id}" is Table 1 but missing classC_Ci_m3`);
  }
  return {
    table: n.wasteTable,
    classA: n.classA_Ci_m3,
    classB: n.classB_Ci_m3 ?? null,
    classC: n.classC_Ci_m3 ?? null,
  };
}

const NUCLIDE_DB: NuclideSpec[] = [
  { symbol: "H-3",    name: "Tritium",         halfLife: "12.3 yr",    ...lookupWaste("H-3"),    notes: "Gas/vapour — measure airborne carefully" },
  { symbol: "C-14",   name: "Carbon-14",       halfLife: "5,730 yr",   ...lookupWaste("C-14"),   notes: "Class C limit = 80 Ci/m³; GTCC if exceeded" },
  { symbol: "Fe-55",  name: "Iron-55",         halfLife: "2.73 yr",    ...lookupWaste("Fe-55") },
  { symbol: "Mn-54",  name: "Manganese-54",    halfLife: "0.855 yr",   ...lookupWaste("Mn-54") },
  { symbol: "Co-60",  name: "Cobalt-60",       halfLife: "5.27 yr",    ...lookupWaste("Co-60") },
  { symbol: "Ni-59",  name: "Nickel-59",       halfLife: "75,000 yr",  ...lookupWaste("Ni-59") },
  { symbol: "Ni-63",  name: "Nickel-63",       halfLife: "100 yr",     ...lookupWaste("Ni-63") },
  { symbol: "Sr-90",  name: "Strontium-90",    halfLife: "28.8 yr",    ...lookupWaste("Sr-90") },
  { symbol: "Nb-94",  name: "Niobium-94",      halfLife: "20,300 yr",  ...lookupWaste("Nb-94") },
  { symbol: "Tc-99",  name: "Technetium-99",   halfLife: "213,000 yr", ...lookupWaste("Tc-99") },
  { symbol: "I-129",  name: "Iodine-129",      halfLife: "15.7 Myr",   ...lookupWaste("I-129") },
  { symbol: "Cs-137", name: "Cesium-137",      halfLife: "30.2 yr",    ...lookupWaste("Cs-137") },
  { symbol: "Ra-226", name: "Radium-226",      halfLife: "1,600 yr",   ...lookupWaste("Ra-226") },
  { symbol: "Ra-228", name: "Radium-228",      halfLife: "5.75 yr",    ...lookupWaste("Ra-228"), notes: "Thorium-232 decay chain. Same limits as Ra-226." },
  { symbol: "Eu-152", name: "Europium-152",    halfLife: "13.5 yr",    ...lookupWaste("Eu-152"), notes: "Activation product from reactor concrete/steel. Use HPGe spectrometry." },
  { symbol: "Eu-154", name: "Europium-154",    halfLife: "8.59 yr",    ...lookupWaste("Eu-154"), notes: "Harder gamma spectrum than Eu-152. Higher dose per unit activity." },
  { symbol: "Sm-151", name: "Samarium-151",    halfLife: "90 yr",      ...lookupWaste("Sm-151"), notes: "Low-energy beta. Activation product in reactor materials." },
  { symbol: "U-234",  name: "Uranium-234",     halfLife: "246,000 yr", ...lookupWaste("U-234"),  notes: "Alpha emitter. In secular equilibrium with U-238 in natural U. Limits per 10 CFR 61.55 Table 1." },
  { symbol: "U-235",  name: "Uranium-235",     halfLife: "704 Myr",    ...lookupWaste("U-235"),  notes: "Alpha + 185.7 keV gamma. Natural abundance 0.72%. Use enrichment-specific dose modeling." },
  { symbol: "U-238",  name: "Uranium-238",     halfLife: "4.47 Gyr",   ...lookupWaste("U-238"),  notes: "Alpha emitter. Dose primarily from decay chain (Th-234, Ra-226, Rn-222). Limits per 10 CFR 61.55 Table 1." },
  { symbol: "Th-229", name: "Thorium-229",     halfLife: "7,340 yr",   ...lookupWaste("Th-229"), notes: "Alpha emitter. U-233 decay chain. Very low concentration limits." },
  { symbol: "Th-230", name: "Thorium-230",     halfLife: "75,400 yr",  ...lookupWaste("Th-230"), notes: "Alpha emitter. Uranium mill tailings. In equilibrium with U-234." },
  { symbol: "Th-232", name: "Thorium-232",     halfLife: "14 Gyr",     ...lookupWaste("Th-232"), notes: "Alpha emitter. Naturally occurring. Decay chain includes Ra-228, Ra-224, Rn-220 — in equilibrium total dose is much higher." },
  { symbol: "Pu-238", name: "Plutonium-238",   halfLife: "87.7 yr",    ...lookupWaste("Pu-238"), notes: "TRU alpha emitter. 10 CFR 61.55: also governed by 10 nCi/g (Class A) / 100 nCi/g (Class C) TRU nCi/g rule." },
  { symbol: "Pu-239", name: "Plutonium-239",   halfLife: "24,110 yr",  ...lookupWaste("Pu-239"), notes: "TRU alpha emitter. Governed by both Ci/m³ limits and 100 nCi/g TRU rule. Alpha spectrometry required for quantification." },
  { symbol: "Pu-240", name: "Plutonium-240",   halfLife: "6,563 yr",   ...lookupWaste("Pu-240"), notes: "TRU alpha emitter. Co-present with Pu-239 in weapons/reactor material. Indistinguishable from Pu-239 without high-resolution alpha spectrometry." },
  { symbol: "Pu-241", name: "Plutonium-241",   halfLife: "14.35 yr",   ...lookupWaste("Pu-241"), notes: "Beta emitter. Decays to Am-241 — track in-growth over time. Lower activity limits reflect long-lived daughter dose." },
  { symbol: "Am-241", name: "Americium-241",   halfLife: "432 yr",     ...lookupWaste("Am-241"), notes: "TRU alpha emitter. Decay product of Pu-241. Very low limits. 59.5 keV gamma useful for detection but LSC required for quantification." },
  { symbol: "Am-243", name: "Americium-243",   halfLife: "7,370 yr",   ...lookupWaste("Am-243"), notes: "TRU alpha emitter. Long-lived — strict concentration limits. Governed by TRU nCi/g rule." },
  { symbol: "Cm-244", name: "Curium-244",      halfLife: "18.1 yr",    ...lookupWaste("Cm-244"), notes: "TRU alpha emitter. Alpha spectrometry required. TRU nCi/g rule applies." },
  { symbol: "Np-237", name: "Neptunium-237",   halfLife: "2.14 Myr",   ...lookupWaste("Np-237"), notes: "TRU alpha emitter. Very long half-life. Pa-233 daughter produces detectable gamma. Extremely low concentration limits." },
];

// ── Conversion factors to Ci/m³ ─────────────────────────────────────────────
const MATERIAL_DENSITY: Record<string, number> = {
  "Concrete / masonry": 2.3,
  "Soil / backfill":    1.5,
  "Metal / hardware":   7.8,
  "Water / liquid":     1.0,
  "Plastic / labware":  1.2,
  "Mixed solid waste":  1.0,
};

// ── Classification logic ─────────────────────────────────────────────────────
type WasteClass = "Exempt" | "Class A" | "Class B" | "Class C" | "GTCC";

interface Row {
  nuclideSymbol: string;
  concCiM3: number;
  fracA: number;
  fracB: number | null;
  fracC: number | null;
  individualClass: WasteClass;
}

function classifyWaste(entries: { symbol: string; concCiM3: number }[]): {
  rows: Row[];
  sumFracA: number;
  sumFracB: number;
  sumFracC: number;
  overallClass: WasteClass;
} {
  if (entries.length === 0 || entries.every(e => e.concCiM3 === 0)) {
    return { rows: [], sumFracA: 0, sumFracB: 0, sumFracC: 0, overallClass: "Exempt" };
  }

  const rows: Row[] = [];
  let sumFracA = 0, sumFracB = 0, sumFracC = 0;

  for (const e of entries) {
    const spec = NUCLIDE_DB.find(n => n.symbol === e.symbol);
    if (!spec || e.concCiM3 <= 0) continue;

    const fracA = e.concCiM3 / spec.classA;
    const fracB = spec.classB != null ? e.concCiM3 / spec.classB : null;
    const fracC = spec.classC != null ? e.concCiM3 / spec.classC : null;

    sumFracA += fracA;
    if (fracB != null) sumFracB += fracB;
    if (fracC != null) sumFracC += fracC;

    let individualClass: WasteClass;
    if (fracA <= 1)                          individualClass = "Class A";
    else if (fracB != null && fracB <= 1)    individualClass = "Class B";
    else if (fracC != null && fracC <= 1)    individualClass = "Class C";
    else if (fracC == null && fracA > 1)     individualClass = "Class C"; // Table 2 nuclides with only classA listed — no column 2/3 per 10 CFR 61.55
    else                                     individualClass = "GTCC";

    rows.push({ nuclideSymbol: e.symbol, concCiM3: e.concCiM3, fracA, fracB, fracC, individualClass });
  }

  // Summing fractions rule per 10 CFR 61.55(a)(5)
  let overallClass: WasteClass;
  if (sumFracA <= 1)                                     overallClass = "Class A";
  else if (sumFracB <= 1 && sumFracB > 0)                overallClass = "Class B";
  else if (sumFracC <= 1 && sumFracC > 0)                overallClass = "Class C";
  else if (sumFracA > 1 && sumFracB === 0 && sumFracC === 0) overallClass = "Class C"; // Table 2 only, no B/C limits per 10 CFR 61.55
  else                                                   overallClass = "GTCC";

  return { rows, sumFracA, sumFracB, sumFracC, overallClass };
}

// ── Cost reference data ──────────────────────────────────────────────────────
const DISPOSAL_COSTS: Record<WasteClass, { low: number; high: number; facility: string }> = {
  "Exempt":  { low: 0,     high: 50,    facility: "Unlicensed disposal (verify with Agreement State)" },
  "Class A": { low: 40,    high: 120,   facility: "EnergySolutions (UT) · US Ecology (WA) · WCS (TX)" },
  "Class B": { low: 200,   high: 800,   facility: "EnergySolutions (UT) · WCS (TX)" },
  "Class C": { low: 1000,  high: 5000,  facility: "EnergySolutions (UT) — limited; WCS (TX)" },
  "GTCC":    { low: 10000, high: 50000, facility: "DOE managed — no licensed commercial disposal" },
};

const CLASS_COLOR: Record<WasteClass, string> = {
  "Exempt":  "#51cf66",
  "Class A": "var(--clr-ok)",
  "Class B": "var(--clr-warning)",
  "Class C": "#FF6B00",
  "GTCC":    "#ff4757",
};

const CLASS_BG: Record<WasteClass, string> = {
  "Exempt":  "#51cf6615",
  "Class A": "var(--clr-ok-bg)",
  "Class B": "var(--clr-warning-bg)",
  "Class C": "#FF6B0015",
  "GTCC":    "#ff475715",
};

// ── Component ────────────────────────────────────────────────────────────────
export default function WasteClassCalculator() {
  const [entries, setEntries] = useState<{ id: number; symbol: string; conc: string; unit: "ci_m3" | "uci_g"; material: string }[]>([]);
  const [nextId, setNextId] = useState(1);
  const [addSymbol, setAddSymbol] = useState("H-3");
  const [volume, setVolume] = useState("");
  const { t } = useTranslation();
  const [smearBridge, setSmearBridge] = useState(() => bridgeSmear.load());
  const [ndaBridge, setNdaBridge] = useState(() => bridgeNdaIsotopes.load());
  const [decayBridge, setDecayBridge] = useState(() => bridgeDecayStorage.load());

  useEffect(() => {
    if (entries.length > 0) trackCalcUse("waste-class");
  }, [entries.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Convert entries to Ci/m³
  const concEntries = useMemo(() => entries.map(e => {
    let concCiM3 = parseFloat(e.conc) || 0;
    if (e.unit === "uci_g") {
      const density = MATERIAL_DENSITY[e.material] ?? 1.0;
      concCiM3 = concCiM3 * density; // μCi/g × g/cm³ = μCi/cm³ = Ci/m³ (×10⁶ μCi/Ci ÷ 10⁶ cm³/m³)
    }
    return { symbol: e.symbol, concCiM3 };
  }), [entries]);

  const result = useMemo(() => classifyWaste(concEntries), [concEntries]);

  // ── B5 producer: publish manifest summary so Guardian QS Asset Register can pick it up
  useEffect(() => {
    // Only publish strictly populated (positive, finite) isotope entries — the
    // manifest CSV must not include zero-value placeholder rows nor count them
    // toward totalIsotopes (keeps list and count aligned).
    const populatedIsotopes = concEntries
      .map(ce => ({
        symbol: ce.symbol,
        conc_Ci_m3: ce.concCiM3,
        material: entries.find(en => en.symbol === ce.symbol)?.material ?? "",
      }))
      .filter(iso => Number.isFinite(iso.conc_Ci_m3) && iso.conc_Ci_m3 > 0);

    if (populatedIsotopes.length === 0 || result.overallClass === "Exempt") {
      bridgeWasteManifest.clear();
      return;
    }
    bridgeWasteManifest.save({
      containerId: "—",
      classification: result.overallClass,
      sumFracA: result.sumFracA,
      sumFracC: result.sumFracC,
      isotopes: (populatedIsotopes as unknown) as import("@/lib/calcDataBridge").WasteIsotope[],
      totalIsotopes: populatedIsotopes.length,
    });
  }, [result, entries, concEntries]);

  const addEntry = () => {
    setEntries(prev => [...prev, { id: nextId, symbol: addSymbol, conc: "", unit: "ci_m3", material: "Mixed solid waste" }]);
    setNextId(n => n + 1);
  };

  const loadKUMC = () => {
    setEntries([
      { id: nextId,     symbol: "H-3",  conc: "0.85", unit: "ci_m3", material: "Mixed solid waste" },
      { id: nextId + 1, symbol: "C-14", conc: "0.22", unit: "ci_m3", material: "Mixed solid waste" },
    ]);
    setNextId(n => n + 2);
  };

  const updateEntry = (id: number, field: string, value: string) => {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, [field]: value } : e));
  };

  const removeEntry = (id: number) => setEntries(prev => prev.filter(e => e.id !== id));

  // Chart data — fraction of Class A limit per nuclide
  const chartData = result.rows.map(r => ({
    name: r.nuclideSymbol,
    fracA: Math.min(r.fracA, 10),
    fracC: r.fracC != null ? Math.min(r.fracC, 10) : 0,
    rawFracA: r.fracA,
  }));

  const overallClass = result.overallClass;
  const costs = DISPOSAL_COSTS[overallClass];

  // Disposal cost estimate
  const volNum = parseFloat(volume) || 0;
  const costLow  = volNum * costs.low;
  const costHigh = volNum * costs.high;

  async function handlePrint(action: "print" | "email" = "print") {
    if (result.rows.length === 0) { toast.error("Add nuclide concentrations before printing."); return; }
    const cfg: NuclearReportConfig = {
      title:    "Radioactive Waste Classification Assessment",
      subtitle: "10 CFR 61.55 Sum-of-Fractions Classification",
      standard: "10 CFR 61.55 · 10 CFR 61.56 · NRC RG 1.86 · NUREG-1757 Vol.2",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Volume",       value: volume || "—", unit: "ft³" },
        { label: "Nuclides",     value: entries.length.toString() },
      ],
      calcChain: [
        {
          step:    "Concentration Conversion",
          formula: "Convert each entry to Ci/m³ for comparison with 10 CFR 61.55 Table 1/2 limits",
          result:  `${entries.length} nuclide(s) processed`,
        },
        {
          step:    "Sum-of-Fractions — Class A",
          formula: "SOF_A = Σ(C_i / Limit_A_i)",
          result:  `SOF_A = ${result.rows.reduce((s: number, r: {fracA: number}) => s + r.fracA, 0).toFixed(4)}`,
        },
        {
          step:    "Sum-of-Fractions — Class C",
          formula: "SOF_C = Σ(C_i / Limit_C_i) where Class C limits apply",
          result:  `SOF_C = ${result.rows.filter((r: {fracC: number | null}) => r.fracC != null).reduce((s: number, r: {fracC: number | null}) => s + (r.fracC ?? 0), 0).toFixed(4)}`,
        },
        {
          step:    "Classification",
          formula: "Class A: SOF_A ≤ 1.0; Class B: SOF_A > 1 & SOF_C ≤ 1; Class C: SOF_C > 1; GTCC: exceeds all Class C limits",
          result:  overallClass,
        },
      ],
      results: [
        { label: "10 CFR 61.55 Classification", value: overallClass,
          status: (overallClass === "GTCC" ? "FAIL" : overallClass === "Class C" ? "WARN" : overallClass === "Class B" ? "INFO" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS" },
        ...(volNum > 0 && costLow > 0 ? [
          { label: "Estimated Disposal Cost", value: `$${costLow.toLocaleString()} – $${costHigh.toLocaleString()}`, unit: `for ${volNum} ft³`, status: "INFO" as const },
        ] : []),
      ],
      pointTable: result.rows.length > 0 ? {
        headers: ["Nuclide", "Conc. (Ci/m³)", "Frac. of Class A", "Frac. of Class C", "Row Result"],
        rows: (result.rows as Array<{nuclideSymbol: string; concCiM3: number; fracA: number; fracC: number | null}>).map(row => ({
          cells: [
            row.nuclideSymbol,
            row.concCiM3.toExponential(4),
            row.fracA.toFixed(4),
            row.fracC != null ? row.fracC.toFixed(4) : "—",
            (row.fracC ?? 0) > 1 ? "Exceeds Class C" : row.fracA > 1 ? "Exceeds Class A" : "Within A",
          ],
          status: ((row.fracC ?? 0) > 1 ? "FAIL" : row.fracA > 1 ? "WARN" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS",
        })),
      } : undefined,
      findings: [
        overallClass === "GTCC"
          ? "GREATER-THAN-CLASS-C: No licensed commercial near-surface disposal currently available. DOE management required. Contact NRC immediately. Per 10 CFR 61.55(a)(2)(iv)."
          : overallClass === "Class C"
          ? "CLASS C LLW: Near-surface disposal only at a specifically licensed facility. 500-year intruder protection required. Per 10 CFR 61.55(a)(2)(iii)."
          : overallClass === "Class B"
          ? "CLASS B LLW: Greater waste-form stability requirements. 300-year intruder protection period. Per 10 CFR 61.55(a)(2)(ii)."
          : overallClass === "Class A"
          ? "CLASS A LLW: Lowest-restriction LLW. Disposable at any licensed LLW facility. 100-year intruder protection. Per 10 CFR 61.55(a)(2)(i)."
          : "EXEMPT: Below screening thresholds. Verify with Agreement State before disposal.",
      ],
      references: [
        "10 CFR 61.55 — Waste classification: Table 1 (long-lived nuclides), Table 2 (short-lived nuclides)",
        "10 CFR 61.56 — Waste characteristics: minimum requirements for waste form stability",
        "NRC RG 1.86 — Termination of Operating Licenses; surface contamination limits",
        "NUREG-1757 Vol.2 — Consolidated Decommissioning Guidance; waste characterization",
        "NRC Branch Technical Position on GTCC — Classification and disposal requirements",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }

  const fmt = (n: number) =>
    n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` :
    n >= 1000 ? `$${(n / 1000).toFixed(0)}K` :
    `$${n.toFixed(0)}`;

  const fmtConc = (v: number) =>
    v === 0 ? "—" : v < 0.001 ? v.toExponential(2) : v >= 10 ? v.toFixed(1) : v.toPrecision(3);

  return (
    <>
      <SiteMeta
        title="10 CFR 61 Waste Classification Calculator — LLW Class A/B/C | Kojie"
        description="Licensed 10 CFR 61 low-level radioactive waste classification calculator. Determine LLW Class A, B, or C using the summing-fractions rule for C-14, H-3, Cs-137, Co-60, and 10 other D&D radionuclides. KUMC presets included."
        keywords="10 CFR 61 calculator, LLW waste classification, low-level radioactive waste class, sum of fractions LLW, waste classification C-14 H-3, Class A Class B Class C nuclear waste, radioactive waste disposal calculator, 10 CFR 61.55"
        canonical="https://kojie.works/kojie-tools/waste-classification"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie 10 CFR 61 Waste Classification Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Determines LLW class (A/B/C) for nuclear D&D radionuclides using the summing-fractions method per 10 CFR 61.55. Supports C-14, H-3, Cs-137, Co-60, and 10 other nuclides.",
            "url": "https://kojie.works/kojie-tools/waste-classification",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Waste Classification Calculator", "item": "https://kojie.works/kojie-tools/waste-classification" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#b45309]/40 bg-[#b45309]/10 text-[#b45309] font-mono text-xs uppercase tracking-wider mb-6">
            <Archive className="w-3.5 h-3.5" />
            10 CFR 61 · NUREG/CR-6713
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Waste Classification<br />
            <span style={{ color: "#b45309" }}>Calculator</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Classify Low-Level Radioactive Waste (LLW) per 10 CFR 61.55 using the summing-fractions
            rule. Determines Class A, B, C, or GTCC status for nuclear D&amp;D projects.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        <RegGuideCallout
          blogSlug="10-cfr-61-waste-classification-nuclear-dd"
          title="10 CFR 61 Waste Classification in Nuclear D&D: Class A, B, C, and GTCC Explained"
          citation="10 CFR 61.55 / NUREG/CR-6713"
        />

        {/* Method box */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-4">
            <Info className="w-3.5 h-3.5" /> 10 CFR 61.55 Summing-Fractions Rule
          </div>
          <div className="rounded-xl bg-muted/40 border border-border px-6 py-4 font-mono text-sm text-center mb-4">
            <span className="text-foreground">Σ (C</span>
            <span className="text-muted-foreground text-xs">i</span>
            <span className="text-foreground"> / L</span>
            <span className="text-muted-foreground text-xs">class,i</span>
            <span className="text-foreground">) ≤ 1</span>
            <span className="text-muted-foreground ml-4 text-xs">→ waste qualifies for that class</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {(["Class A","Class B","Class C","GTCC"] as WasteClass[]).map(cls => (
              <div key={cls} className="rounded-lg px-3 py-2.5 text-center"
                style={{ background: CLASS_BG[cls], border: `1px solid ${CLASS_COLOR[cls]}30` }}>
                <div className="font-bold font-mono mb-0.5" style={{ color: CLASS_COLOR[cls] }}>{cls}</div>
                <div className="text-muted-foreground text-[13px]">
                  {cls === "Class A" ? "Sum ≤ 1 (A limits)" :
                   cls === "Class B" ? "Sum ≤ 1 (B limits)" :
                   cls === "Class C" ? "Sum ≤ 1 (C limits)" :
                   "No licensed disposal"}
                </div>
              </div>
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground/60 mt-3 leading-relaxed">
            Table 1 nuclides (long-lived) have no Class B — concentration falls directly from A to C.
            For mixtures, each table is summed separately; the higher result governs.
            Always verify against current 10 CFR 61 and consult your HP/RSO.
          </p>
        </div>

        {/* Nuclide input */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display font-bold text-lg">Radionuclide Inventory</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Add each radionuclide with its concentration</p>
            </div>
            <button onClick={loadKUMC}
              className="px-4 py-2 rounded-xl text-xs font-mono border font-bold transition-all hover:opacity-80"
              style={{ background: "#b4530915", borderColor: "#b4530940", color: "#b45309" }}>
              ⚛ KUMC Preset (C-14 + H-3)
            </button>
          </div>

          {/* Cross-calc banner — load concentration from Smear Converter */}
          {smearBridge && (
            <CrossCalcBanner
              tool="Smear Converter"
              detail={`${smearBridge.nuclide} · ${smearBridge.ciM3.toExponential(3)} Ci/m³ (${smearBridge.material})`}
              storageKey="kojie_xc_waste_smear"
              onLoad={() => {
                setEntries(prev => [
                  ...prev,
                  { id: nextId, symbol: smearBridge.nuclide, conc: smearBridge.ciM3.toExponential(6), unit: "ci_m3", material: smearBridge.material },
                ]);
                setNextId(n => n + 1);
                setSmearBridge(null);
              }}
            />
          )}

          {/* Cross-calc banner — bulk-load isotope inventory from NDA Report (P1) */}
          {ndaBridge && Array.isArray(ndaBridge.isotopes) && ndaBridge.isotopes.length > 0 && (() => {
            type NdaIsotope = { symbol: string; concCiM3: number };
            const known = (ndaBridge.isotopes as unknown[]).filter((i): i is NdaIsotope =>
              !!i && typeof (i as NdaIsotope).symbol === "string"
              && typeof (i as NdaIsotope).concCiM3 === "number" && Number.isFinite((i as NdaIsotope).concCiM3)
              && NUCLIDE_DB.some(n => n.symbol === (i as NdaIsotope).symbol)
            );
            if (known.length === 0) return null;
            return (
              <CrossCalcBanner
                tool="NDA Report Builder"
                detail={`${ndaBridge.containerId} · ${known.length} isotope${known.length === 1 ? "" : "s"} · ${ndaBridge.containerVolM3} m³ · NDA → Class ${ndaBridge.wasteClass}`}
                storageKey={`kojie_xc_waste_nda_${ndaBridge._ts}`}
                onLoad={() => {
                  let id = nextId;
                  const newRows = known.map(i => ({
                    id: id++,
                    symbol: i.symbol,
                    conc: i.concCiM3.toExponential(6),
                    unit: "ci_m3" as const,
                    material: "Mixed solid waste",
                  }));
                  setEntries(prev => [...prev, ...newRows]);
                  setNextId(id);
                  setNdaBridge(null);
                }}
              />
            );
          })()}

          {/* Cross-calc banner — load post-decay concentration from Decay Storage (B3) */}
          {decayBridge && (decayBridge.decayConc_Ci_m3 ?? 0) > 0 && NUCLIDE_DB.some(n => n.symbol === decayBridge.nuclide) && (
            <CrossCalcBanner
              tool={t("bridges.toolDecay")}
              detail={`${decayBridge.nuclide} · ${(decayBridge.decayConc_Ci_m3 ?? 0).toExponential(3)} Ci/m³ ${
                decayBridge.timeToClassA_yr != null && decayBridge.timeToClassA_yr > 0
                  ? t("bridges.decay.afterStorage", { years: decayBridge.timeToClassA_yr.toFixed(1) })
                  : t("bridges.decay.noDecay", { cls: decayBridge.currentClass })
              }`}
              storageKey="kojie_xc_waste_decay"
              onLoad={() => {
                setEntries(prev => [
                  ...prev,
                  { id: nextId, symbol: decayBridge.nuclide, conc: (decayBridge.decayConc_Ci_m3 ?? 0).toExponential(6), unit: "ci_m3", material: "Decay-in-storage waste" },
                ]);
                setNextId(n => n + 1);
                setDecayBridge(null);
              }}
            />
          )}

          {/* Add row */}
          <div className="flex gap-2 mb-4">
            <div className="relative flex-1">
              <select
                value={addSymbol}
                onChange={e => setAddSymbol(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-border bg-muted/30 text-sm font-mono appearance-none pr-8 focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {NUCLIDE_DB.map(n => (
                  <option key={n.symbol} value={n.symbol}>
                    {n.symbol} — {n.name} ({n.halfLife})
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>
            <button onClick={addEntry}
              className="px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-1.5 bg-primary text-primary-foreground hover:opacity-90 transition-all shrink-0">
              <Plus className="w-4 h-4" /> Add Nuclide
            </button>
          </div>

          {/* Entry table */}
          {entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center">
              <Archive className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">Add a radionuclide or use the KUMC preset to begin</p>
            </div>
          ) : (
            <div className="space-y-2">
              {/* Header */}
              <div className="grid grid-cols-12 gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-wider px-1 mb-1">
                <div className="col-span-2">Nuclide</div>
                <div className="col-span-3">Concentration</div>
                <div className="col-span-2">Unit</div>
                <div className="col-span-4">Material (for μCi/g)</div>
                <div className="col-span-1" />
              </div>
              {entries.map(e => {
                const spec = NUCLIDE_DB.find(n => n.symbol === e.symbol)!;
                return (
                  <div key={e.id} className="grid grid-cols-12 gap-2 items-center p-3 rounded-xl bg-muted/20 border border-border">
                    <div className="col-span-2">
                      <span className="font-mono font-bold text-sm" style={{ color: "#b45309" }}>{e.symbol}</span>
                      <div className="text-[13px] text-muted-foreground">Tbl {spec.table}</div>
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number" min="0" step="any"
                        value={e.conc}
                        onChange={v => updateEntry(e.id, "conc", v.target.value)}
                        placeholder="0.00"
                        className="w-full px-2 py-1.5 rounded-lg border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                    <div className="col-span-2">
                      <select value={e.unit} onChange={v => updateEntry(e.id, "unit", v.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-border bg-muted/30 text-xs font-mono appearance-none focus:outline-none focus:ring-2 focus:ring-primary/30">
                        <option value="ci_m3">Ci/m³</option>
                        <option value="uci_g">μCi/g</option>
                      </select>
                    </div>
                    <div className="col-span-4">
                      <select value={e.material} onChange={v => updateEntry(e.id, "material", v.target.value)}
                        disabled={e.unit === "ci_m3"}
                        className="w-full px-2 py-1.5 rounded-lg border border-border bg-muted/30 text-xs appearance-none focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-40">
                        {Object.keys(MATERIAL_DENSITY).map(m => <option key={m}>{m}</option>)}
                      </select>
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button onClick={() => removeEntry(e.id)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-all">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Results */}
        {result.rows.length > 0 && (
          <>
            {/* Classification verdict */}
            <div className="rounded-2xl border p-6 text-center relative"
              style={{ background: CLASS_BG[overallClass], borderColor: `${CLASS_COLOR[overallClass]}40` }}>
              <div className="absolute top-4 right-4 flex gap-1">
                <button onClick={() => handlePrint()} className="flex items-center gap-1 text-xs bg-background/40 border border-white/20 text-foreground px-3 py-1.5 rounded-lg hover:bg-background/60">
                  <Printer className="w-3 h-3" /> Print
                </button>
                <button onClick={() => handlePrint("email")} className="flex items-center gap-1 text-xs bg-blue-600/70 border border-blue-500/30 text-white px-3 py-1.5 rounded-lg hover:bg-blue-600">
                  ✉ Email
                </button>
              </div>
              <div className="flex items-center justify-center gap-2 mb-3">
                {overallClass === "GTCC" || overallClass === "Class C"
                  ? <AlertTriangle className="w-5 h-5" style={{ color: CLASS_COLOR[overallClass] }} />
                  : <CheckCircle2 className="w-5 h-5" style={{ color: CLASS_COLOR[overallClass] }} />
                }
                <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                  10 CFR 61.55 Classification Result
                </span>
              </div>
              <div className="text-5xl font-display font-black mb-2"
                style={{ color: CLASS_COLOR[overallClass] }}>
                {overallClass}
              </div>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                {overallClass === "Exempt"  && "Concentration below screening limits. Verify with your Agreement State (KDHE for Kansas) before disposal."}
                {overallClass === "Class A" && "Lowest-restriction LLW. Can be disposed at any licensed LLW facility. Shortest intruder-protection period (100 yr)."}
                {overallClass === "Class B" && "Intermediate LLW. Requires greater waste stability. 300-year intruder protection period at disposal facility."}
                {overallClass === "Class C" && "Highest-class LLW. Near-surface disposal only at specifically licensed facility. 500-year intruder protection."}
                {overallClass === "GTCC"    && "Greater-Than-Class-C — no licensed commercial disposal currently available. Requires DOE management. Contact NRC immediately."}
              </p>
              <div className="flex items-center justify-center gap-6 mt-4 text-xs font-mono text-muted-foreground">
                <span>Σ(frac A) = <strong style={{ color: CLASS_COLOR[overallClass] }}>{result.sumFracA.toFixed(4)}</strong></span>
                {result.sumFracB > 0 && <span>Σ(frac B) = <strong style={{ color: CLASS_COLOR[overallClass] }}>{result.sumFracB.toFixed(4)}</strong></span>}
                {result.sumFracC > 0 && <span>Σ(frac C) = <strong style={{ color: CLASS_COLOR[overallClass] }}>{result.sumFracC.toFixed(4)}</strong></span>}
              </div>
            </div>

            {/* Per-nuclide table */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-4">Per-Nuclide Breakdown</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                      <th className="text-left py-2 pr-4">Nuclide</th>
                      <th className="text-right pr-4">Conc. (Ci/m³)</th>
                      <th className="text-right pr-4">Class A limit</th>
                      <th className="text-right pr-4">Frac. of A</th>
                      <th className="text-right pr-4">Class C limit</th>
                      <th className="text-right pr-4">Frac. of C</th>
                      <th className="text-center">Class</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, i) => {
                      const spec = NUCLIDE_DB.find(n => n.symbol === row.nuclideSymbol)!;
                      return (
                        <tr key={i} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                          <td className="py-3 pr-4">
                            <span className="font-mono font-bold" style={{ color: "#b45309" }}>{row.nuclideSymbol}</span>
                            <span className="text-muted-foreground text-xs ml-2">{spec.name}</span>
                          </td>
                          <td className="text-right pr-4 font-mono">{fmtConc(row.concCiM3)}</td>
                          <td className="text-right pr-4 font-mono text-muted-foreground">{fmtConc(spec.classA)}</td>
                          <td className="text-right pr-4 font-mono">
                            <span className={row.fracA > 1 ? "text-orange-400 font-bold" : "text-foreground"}>
                              {row.fracA.toFixed(4)}
                            </span>
                          </td>
                          <td className="text-right pr-4 font-mono text-muted-foreground">
                            {spec.classC != null ? fmtConc(spec.classC) : "—"}
                          </td>
                          <td className="text-right pr-4 font-mono">
                            {row.fracC != null
                              ? <span className={row.fracC > 1 ? "text-red-400 font-bold" : "text-foreground"}>{row.fracC.toFixed(4)}</span>
                              : <span className="text-muted-foreground">—</span>
                            }
                          </td>
                          <td className="text-center">
                            <span className="px-2 py-0.5 rounded-full text-[13px] font-mono font-bold"
                              style={{ background: `${CLASS_COLOR[row.individualClass]}20`, color: CLASS_COLOR[row.individualClass] }}>
                              {row.individualClass}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bar chart: fraction of Class A limit */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-1">Fraction of Class A Limit per Nuclide</h3>
              <p className="text-xs text-muted-foreground mb-5">Values above 1.0 indicate the nuclide exceeds its Class A limit and raises the waste classification.</p>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                  <XAxis dataKey="name" tick={{ fill: "#b8b8b8", fontSize: 12.5, fontFamily: "monospace" }} />
                  <YAxis tick={{ fill: "#b8b8b8", fontSize: 10 }} tickFormatter={v => v.toFixed(1)} />
                  <Tooltip
                    contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid var(--clr-chart-border)", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number, _: string, props: any) => [
                      props.payload.rawFracA >= 1000
                        ? `${props.payload.rawFracA.toExponential(2)} (capped at 10)`
                        : v.toFixed(4),
                      "Fraction of Class A limit"
                    ]}
                  />
                  <ReferenceLine y={1} stroke="#ff4757" strokeDasharray="4 3" label={{ value: "Class A limit", fill: "#ff4757", fontSize: 13, position: "insideTopRight" }} />
                  <Bar dataKey="fracA" radius={[6, 6, 0, 0]} name="Fraction of Class A">
                    {chartData.map((d, i) => (
                      <Cell key={i} fill={d.rawFracA > 1 ? "#FF6B00" : "var(--clr-ok)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Disposal cost estimator */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-1">Disposal Cost Estimate</h3>
              <p className="text-xs text-muted-foreground mb-5">
                Reference cost ranges for <strong>{overallClass}</strong> disposal (2024–2026, US market). Actual costs depend on facility, waste form, and contract terms.
              </p>

              <div className="grid md:grid-cols-2 gap-6">
                {/* Cost info */}
                <div className="space-y-3">
                  <div className="rounded-xl p-4 border"
                    style={{ background: CLASS_BG[overallClass], borderColor: `${CLASS_COLOR[overallClass]}30` }}>
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                      Typical cost range per ft³
                    </p>
                    <p className="text-3xl font-display font-black" style={{ color: CLASS_COLOR[overallClass] }}>
                      {overallClass === "Exempt" ? "Free – $50" : `$${costs.low.toLocaleString()} – $${costs.high.toLocaleString()}`}
                    </p>
                    <p className="text-xs text-muted-foreground mt-2">{costs.facility}</p>
                  </div>

                  <div className="rounded-xl p-4 border border-border bg-muted/20">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                      Volume input (ft³)
                    </p>
                    <input
                      type="number" min="0" step="any"
                      value={volume}
                      onChange={e => setVolume(e.target.value)}
                      placeholder="Enter estimated waste volume"
                      className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    {volNum > 0 && (
                      <div className="mt-3 text-sm">
                        <span className="text-muted-foreground">Estimated disposal cost: </span>
                        <span className="font-bold font-mono" style={{ color: CLASS_COLOR[overallClass] }}>
                          {fmt(costLow)} – {fmt(costHigh)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Typical volumes by material */}
                <div className="rounded-xl p-4 border border-border bg-muted/20">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-3">
                    Typical D&amp;D waste volumes (small lab)
                  </p>
                  <div className="space-y-2 text-xs">
                    {[
                      { material: "PPE / dry active waste",     vol: "50–150 ft³",  note: "gloves, tyvek, bench paper" },
                      { material: "Contaminated labware",       vol: "20–80 ft³",   note: "flasks, tubes, pipettes"    },
                      { material: "Liquid scintillation vials", vol: "5–30 ft³",    note: "often Class A or exempt"    },
                      { material: "Concrete / flooring",        vol: "100–500 ft³", note: "surface decon debris"       },
                      { material: "HEPA filters",               vol: "2–10 ft³",    note: "may be higher class"        },
                    ].map((r, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <div className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: "#b45309" }} />
                        <div>
                          <span className="font-medium text-foreground/80">{r.material}</span>
                          <span className="text-muted-foreground ml-1.5">· {r.vol}</span>
                          <div className="text-muted-foreground/60 text-[13px]">{r.note}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Reference table */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <h3 className="font-display font-bold mb-1">10 CFR 61.55 Quick Reference — Concentration Limits (Ci/m³)</h3>
          <p className="text-xs text-muted-foreground mb-5">
            Common nuclear D&D radionuclides. Table 1 = long-lived (no Class B). Table 2 = short-lived (A/B/C columns).
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left py-2 pr-3">Nuclide</th>
                  <th className="text-left pr-3">Half-life</th>
                  <th className="text-center pr-3">Table</th>
                  <th className="text-right pr-3">Class A (Ci/m³)</th>
                  <th className="text-right pr-3">Class B (Ci/m³)</th>
                  <th className="text-right">Class C (Ci/m³)</th>
                </tr>
              </thead>
              <tbody>
                {NUCLIDE_DB.map((n, i) => (
                  <tr key={i} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="py-2 pr-3 font-mono font-bold" style={{ color: n.symbol === "H-3" || n.symbol === "C-14" ? "#b45309" : undefined }}>
                      {n.symbol}
                      {(n.symbol === "H-3" || n.symbol === "C-14") && (
                        <span className="ml-1.5 text-[13px] px-1.5 py-0.5 rounded font-normal"
                          style={{ background: "#b4530920", color: "#b45309" }}>KUMC</span>
                      )}
                    </td>
                    <td className="pr-3 text-muted-foreground">{n.halfLife}</td>
                    <td className="text-center pr-3 text-muted-foreground">{n.table}</td>
                    <td className="text-right pr-3 font-mono">{fmtConc(n.classA)}</td>
                    <td className="text-right pr-3 font-mono text-muted-foreground">{n.classB != null ? fmtConc(n.classB) : "—"}</td>
                    <td className="text-right font-mono text-muted-foreground">{n.classC != null ? fmtConc(n.classC) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[13px] text-muted-foreground/50 mt-4">
            Source: 10 CFR 61.55 Tables 1 & 2 — Long-lived and short-lived radionuclides. Verify against current CFR.
            Alpha-emitting TRU radionuclides and activated metals have additional special limits not listed here.
          </p>
        </div>

        {/* Disclaimer */}
        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Regulatory Disclaimer.</strong> This calculator is a planning aid.
            Actual waste classification must be performed or reviewed by a licensed Radiation Protection professional and verified
            against the current 10 CFR 61.55 tables and your facility's Radiation Protection Program. Contact your Agreement State
            (KDHE for Kansas) before disposal. GTCC waste requires DOE acceptance prior to any disposal action.
          </div>
        </div>

        <CalcLeadCapture hasResult={entries.length > 0} source="waste-class" />
      </div>
    </div>
    </>
  );
}
