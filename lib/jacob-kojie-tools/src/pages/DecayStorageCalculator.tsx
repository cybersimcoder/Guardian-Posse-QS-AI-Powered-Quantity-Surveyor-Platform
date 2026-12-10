/**
 * Decay-in-Storage (DIS) Calculator
 *
 * Computes radioactive decay over storage time using A(t) = A₀ · 2^(-t/t½).
 * Determines when a waste stream crosses class thresholds (10 CFR 61.55),
 * enabling cost-optimised disposal timing decisions.
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import RegGuideCallout from "@/components/RegGuideCallout";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeDecayStorage } from "@/lib/calcDataBridge";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ReferenceLine, ResponsiveContainer, Legend,
} from "recharts";
import { Clock, AlertTriangle, CheckCircle2, TrendingDown, DollarSign, Printer } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";

// ── Nuclide data (practical DIS candidates — half-life < 200 yr) ─────────────
interface DisNuclide {
  symbol: string;
  name: string;
  halfLifeYr: number;
  table: 1 | 2;
  classA: number;
  classB: number | null;
  classC: number | null;
  kumc?: boolean;
}

const DIS_NUCLIDES: DisNuclide[] = [
  { symbol: "H-3",    name: "Tritium",         halfLifeYr: 12.32,      table: 2, classA: 40,    classB: null, classC: null,  kumc: true },
  { symbol: "C-14",   name: "Carbon-14",       halfLifeYr: 5730,       table: 1, classA: 8,     classB: null, classC: 80,    kumc: true },
  { symbol: "Mn-54",  name: "Manganese-54",    halfLifeYr: 0.855,      table: 2, classA: 7.6,   classB: null, classC: null  },
  { symbol: "Fe-55",  name: "Iron-55",         halfLifeYr: 2.73,       table: 2, classA: 960,   classB: null, classC: null  },
  { symbol: "Co-60",  name: "Cobalt-60",       halfLifeYr: 5.27,       table: 2, classA: 700,   classB: null, classC: null  },
  { symbol: "Ni-59",  name: "Nickel-59",       halfLifeYr: 75000,      table: 1, classA: 22,    classB: null, classC: 220   },
  { symbol: "Ni-63",  name: "Nickel-63",       halfLifeYr: 100,        table: 2, classA: 3.5,   classB: 70,   classC: 700   },
  { symbol: "Sr-90",  name: "Strontium-90",    halfLifeYr: 28.8,       table: 2, classA: 0.04,  classB: 150,  classC: 7000  },
  { symbol: "Nb-94",  name: "Niobium-94",      halfLifeYr: 20300,      table: 1, classA: 0.02,  classB: null, classC: 0.2   },
  { symbol: "Tc-99",  name: "Technetium-99",   halfLifeYr: 211000,     table: 1, classA: 0.3,   classB: null, classC: 3     },
  { symbol: "I-129",  name: "Iodine-129",      halfLifeYr: 15700000,   table: 1, classA: 0.008, classB: null, classC: 0.08  },
  { symbol: "Cs-137", name: "Cesium-137",      halfLifeYr: 30.2,       table: 2, classA: 1,     classB: 44,   classC: 4600  },
  { symbol: "Ra-226", name: "Radium-226",      halfLifeYr: 1600,       table: 1, classA: 0.1,   classB: null, classC: 3     },
  { symbol: "Ra-228", name: "Radium-228",      halfLifeYr: 5.75,       table: 1, classA: 0.1,   classB: null, classC: 3     },
  { symbol: "Eu-152", name: "Europium-152",    halfLifeYr: 13.5,       table: 2, classA: 1,     classB: null, classC: null  },
  { symbol: "Eu-154", name: "Europium-154",    halfLifeYr: 8.59,       table: 2, classA: 0.8,   classB: null, classC: null  },
  { symbol: "Sm-151", name: "Samarium-151",    halfLifeYr: 90,         table: 1, classA: 170,   classB: null, classC: 170   },
  { symbol: "Pu-238", name: "Plutonium-238",   halfLifeYr: 87.7,       table: 1, classA: 0.01,  classB: null, classC: 0.01  },
  { symbol: "Pu-239", name: "Plutonium-239",   halfLifeYr: 24110,      table: 1, classA: 0.01,  classB: null, classC: 0.01  },
  { symbol: "Pu-241", name: "Plutonium-241",   halfLifeYr: 14.35,      table: 1, classA: 3.5,   classB: null, classC: 3.5   },
  { symbol: "Am-241", name: "Americium-241",   halfLifeYr: 432,        table: 1, classA: 0.01,  classB: null, classC: 0.01  },
  { symbol: "U-235",  name: "Uranium-235",     halfLifeYr: 704000000,  table: 1, classA: 0.01,  classB: null, classC: 0.01  },
  { symbol: "U-238",  name: "Uranium-238",     halfLifeYr: 4470000000, table: 1, classA: 0.01,  classB: null, classC: 0.01  },
  { symbol: "Th-230", name: "Thorium-230",     halfLifeYr: 75400,      table: 1, classA: 0.001, classB: null, classC: 0.001 },
  { symbol: "Th-232", name: "Thorium-232",     halfLifeYr: 14000000000,table: 1, classA: 0.001, classB: null, classC: 0.001 },
];

type WasteClass = "Exempt" | "Class A" | "Class B" | "Class C" | "GTCC";

const CLASS_COLOR: Record<WasteClass, string> = {
  Exempt:   "#51cf66",
  "Class A":"var(--clr-ok)",
  "Class B":"var(--clr-warning)",
  "Class C":"#FF6B00",
  GTCC:     "#ff4757",
};

const DISPOSAL_COST_MID: Record<WasteClass, number> = {
  Exempt:   0,
  "Class A": 80,
  "Class B": 500,
  "Class C": 3000,
  GTCC:     30000,
};

function getClass(n: DisNuclide, c: number): WasteClass {
  if (c <= 0)                          return "Exempt";
  if (c <= n.classA * 0.1)            return "Exempt";        // screening threshold
  if (c <= n.classA)                   return "Class A";
  if (n.classB != null && c <= n.classB) return "Class B";
  if (n.classC != null && c <= n.classC) return "Class C";
  if (n.classB == null && n.classC == null) return "Class C"; // Table 2, only classA listed — no column 2/3 means > classA is treated as Class C per 10 CFR 61.55
  return "GTCC";
}

function timeToLimit(c0: number, limit: number, halfLifeYr: number): number | null {
  if (c0 <= limit) return 0;
  return halfLifeYr * Math.log2(c0 / limit);
}

function fmt(yr: number): string {
  if (yr < 0.5)  return `${(yr * 12).toFixed(1)} months`;
  if (yr < 2)    return `${(yr * 12).toFixed(0)} months`;
  return `${yr.toFixed(1)} years`;
}

function fmtConc(v: number): string {
  if (v <= 0)      return "0";
  if (v < 0.0001)  return v.toExponential(2);
  if (v < 0.01)    return v.toFixed(5);
  if (v >= 100)    return v.toFixed(1);
  return v.toPrecision(3);
}

function fmtCost(n: number): string {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

const MILESTONES = [0, 1, 2, 5, 10, 20, 30, 50];

export default function DecayStorageCalculator() {
  const [nuclideSymbol, setNuclideSymbol] = useState("H-3");
  const [conc0, setConc0] = useState("0.85");
  const [volume, setVolume] = useState("");

  useEffect(() => { trackCalcUse("decay-storage"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const nuclide = DIS_NUCLIDES.find(n => n.symbol === nuclideSymbol)!;
  const c0 = parseFloat(conc0) || 0;

  const currentClass = useMemo(() => getClass(nuclide, c0), [nuclide, c0]);

  // Time to each threshold
  const timeToA   = useMemo(() => timeToLimit(c0, nuclide.classA, nuclide.halfLifeYr), [c0, nuclide]);
  const timeToB   = useMemo(() => nuclide.classB ? timeToLimit(c0, nuclide.classB, nuclide.halfLifeYr) : null, [c0, nuclide]);
  const timeToC   = useMemo(() => nuclide.classC ? timeToLimit(c0, nuclide.classC, nuclide.halfLifeYr) : null, [c0, nuclide]);
  const timeToExempt = useMemo(() => timeToLimit(c0, nuclide.classA * 0.1, nuclide.halfLifeYr), [c0, nuclide]);

  // Chart data — log scale concentration over time
  const maxYr = useMemo(() => {
    const tA = timeToA ?? 0;
    return Math.min(Math.max(tA * 1.5, 20, nuclide.halfLifeYr * 3), 100);
  }, [nuclide, timeToA]);

  const chartData = useMemo(() => {
    if (c0 <= 0) return [];
    const pts: { yr: number; conc: number }[] = [];
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const yr = (i / steps) * maxYr;
      const conc = c0 * Math.pow(2, -yr / nuclide.halfLifeYr);
      pts.push({ yr: parseFloat(yr.toFixed(2)), conc: parseFloat(conc.toPrecision(4)) });
    }
    return pts;
  }, [c0, nuclide, maxYr]);

  // Milestone table
  const milestoneRows = useMemo(() => MILESTONES.map(yr => {
    const conc = c0 * Math.pow(2, -yr / nuclide.halfLifeYr);
    return { yr, conc, cls: getClass(nuclide, conc) };
  }), [c0, nuclide]);

  // Cost savings
  const vol = parseFloat(volume) || 0;
  const savingsA = vol > 0 && currentClass !== "Class A" && currentClass !== "Exempt"
    ? (DISPOSAL_COST_MID[currentClass] - DISPOSAL_COST_MID["Class A"]) * vol
    : null;

  const needsDIS = currentClass !== "Exempt" && currentClass !== "Class A";

  async function handlePrint(action: "print" | "email" = "print") {
    if (!(c0 > 0)) { toast.error("Select a nuclide and enter initial concentration before printing."); return; }
    const cfg: NuclearReportConfig = {
      title:    "Radioactive Waste Decay-in-Storage Assessment",
      subtitle: `${nuclide?.name ?? nuclideSymbol} — 10 CFR 61.56 Decay-in-Storage Evaluation`,
      standard: "10 CFR 61.55 · 10 CFR 61.56 · NRC Branch Technical Position on DIS",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Radionuclide",              value: nuclide?.name ? `${nuclide.name} (${nuclideSymbol})` : nuclideSymbol },
        { label: "Initial Concentration (C₀)", value: conc0 || "—", unit: "Ci/m³" },
        { label: "Volume",                    value: volume || "—", unit: "ft³" },
        { label: "Class A Limit",             value: nuclide?.classA != null ? fmtConc(nuclide.classA) : "—", unit: "Ci/m³", note: "10 CFR 61.55 Table 1/2" },
        { label: "Current Waste Class",       value: currentClass },
        { label: "Decay-in-Storage Required", value: needsDIS ? "YES" : "NO" },
      ],
      calcChain: [
        {
          step:    "Initial Classification",
          formula: "Compare C₀ to 10 CFR 61.55 Table 1 (long-lived) or Table 2 (short-lived) limits",
          result:  `C₀ = ${c0 > 0 ? c0.toExponential(4) : "0"} Ci/m³ → ${currentClass}`,
        },
        {
          step:    "Exponential Decay",
          formula: `C(t) = C₀ × e^(−λt) where λ = ln(2) / t½`,
          result:  needsDIS ? "Tracking decay toward Class A demotion" : "Already Class A or Exempt — no DIS required",
        },
        ...(needsDIS && timeToA != null ? [{
          step:    "Time to Class A Demotion",
          formula: `t = −ln(Limit_A / C₀) / λ`,
          result:  `${timeToA.toFixed(2)} years until Class A threshold`,
        }] : []),
      ],
      results: [
        { label: "Current Waste Class",  value: currentClass,       status: (currentClass === "GTCC" ? "FAIL" : currentClass === "Class C" ? "WARN" : currentClass === "Class B" ? "INFO" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS" },
        { label: "DIS Required",         value: needsDIS ? "YES" : "NO", status: (needsDIS ? "WARN" : "PASS") as "WARN" | "PASS" },
        ...(timeToA != null ? [{ label: "Time to Class A",   value: `${timeToA.toFixed(2)} years`,  status: (timeToA > 30 ? "WARN" : "INFO") as "WARN" | "INFO" }] : []),
        ...(savingsA != null ? [{ label: "Est. Disposal Cost Savings vs. Dispose Now", value: `$${savingsA.toLocaleString(undefined, {maximumFractionDigits: 0})}`, unit: `for ${volume} ft³`, status: "INFO" as "INFO" }] : []),
      ],
      pointTable: milestoneRows.length > 0 ? {
        headers: ["Milestone", "Time (years)", "Target Class"],
        rows: milestoneRows.map((r) => ({
          cells: [`${r.yr} yr`, `${r.conc.toExponential(4)} Ci/m³`, String(r.cls)],
          status: (r.cls === "Exempt" ? "PASS" : r.cls === "Class A" ? "PASS" : r.cls === "Class B" ? "INFO" : "WARN") as "FAIL" | "WARN" | "INFO" | "PASS",
        })),
      } : undefined,
      findings: [
        needsDIS
          ? `DECAY-IN-STORAGE REQUIRED: Current ${currentClass} waste must be stored until it decays to Class A (${timeToA != null ? `~${timeToA.toFixed(1)} years` : "see table"}) before disposal at a standard LLW facility.`
          : `No DIS required: Waste is already ${currentClass}. Standard LLW disposal procedures apply.`,
        ...(currentClass === "GTCC" ? ["GTCC WASTE: No licensed commercial near-surface disposal available. DOE management required per 10 CFR 61.55(a)(2)(iv)."] : []),
        `10 CFR 61.56 waste form requirements apply regardless of class. Confirm waste form stability before transfer.`,
      ],
      references: [
        "10 CFR 61.55 — Waste classification: Table 1 (long-lived), Table 2 (short-lived nuclide limits)",
        "10 CFR 61.56 — Waste characteristics and stability requirements for near-surface disposal",
        "NRC Branch Technical Position on DIS — Decay-in-storage for short-lived radionuclides",
        "NRC Information Notice 2013-20 — LLW disposal cost trends and classification considerations",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }

  // ── Bridge: publish post-decay snapshot to Waste Class Calculator (B3) ────
  useEffect(() => {
    if (c0 <= 0) return;
    // After timeToA years the concentration equals classA limit (or below).
    // Useful for WasteClass: model the *post-decay* class without re-typing.
    const decayConc = needsDIS && timeToA != null
      ? nuclide.classA               // exactly at Class A threshold
      : c0;                          // already eligible — keep as-is
    bridgeDecayStorage.save({
      nuclide: nuclide.symbol,
      initialConc_Ci_m3: c0,
      currentClass,
      halfLifeYr: nuclide.halfLifeYr,
      classA_limit_Ci_m3: nuclide.classA,
      timeToClassA_yr: timeToA,
      decayConc_Ci_m3: +decayConc.toPrecision(6),
      volume_ft3: vol > 0 ? vol : undefined,
      source: "decay-storage",
    });
  }, [c0, nuclide, currentClass, timeToA, needsDIS, vol]);

  return (
    <>
      <SiteMeta
        title="Decay-in-Storage Calculator — 10 CFR 61.56 Radioactive Waste | Kojie"
        description="Licensed Decay-in-Storage (DIS) calculator for nuclear decommissioning. Compute when radioactive waste decays to LLW Class A or near-background using A(t) = A₀·2^(-t/t½). Supports H-3, P-32, S-35, Fe-55, Ni-63, and 10 other nuclides."
        keywords="decay in storage calculator, radioactive decay calculator, DIS nuclear waste, 10 CFR 61.56 decay storage, H-3 decay time, radioactive half-life calculator, LLW class decay, nuclear waste disposal timing"
        canonical="https://kojie.works/kojie-tools/decay-storage"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Decay-in-Storage Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Calculate radioactive decay over storage time per 10 CFR 61.56. Determines when nuclear waste crosses class thresholds for cost-optimised disposal timing.",
            "url": "https://kojie.works/kojie-tools/decay-storage",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Decay-in-Storage Calculator", "item": "https://kojie.works/kojie-tools/decay-storage" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-mono text-xs uppercase tracking-wider mb-6">
            <TrendingDown className="w-3.5 h-3.5" />
            Radioactive Storage · 10 CFR 61.56
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Radioactive Storage<br />
            <span className="text-emerald-400">Calculator</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Compute radioactive decay over storage time to optimise disposal timing and waste class.
            A(t) = A₀ · 2<sup>−t/t½</sup> — reduces disposal costs by waiting for Class A eligibility.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        <RegGuideCallout
          blogSlug="decay-in-storage-nuclear-dd-cost-strategy"
          title="Decay-in-Storage: How 10 CFR 61 Waste Class Thresholds Drive D&D Cost Strategy"
          citation="10 CFR 61.55 / 10 CFR 61.56"
        />

        {/* Inputs */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display font-bold text-lg mb-5">Waste Stream Parameters</h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Radionuclide</label>
              <select
                value={nuclideSymbol}
                onChange={e => setNuclideSymbol(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-border bg-muted/30 text-sm font-mono appearance-none focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                {DIS_NUCLIDES.map(n => (
                  <option key={n.symbol} value={n.symbol}>
                    {n.symbol} — {n.name} (t½ = {n.halfLifeYr >= 1 ? n.halfLifeYr + " yr" : (n.halfLifeYr * 365.25).toFixed(0) + " d"})
                    {n.kumc ? " ★ KUMC" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Starting Concentration (Ci/m³)</label>
              <input
                type="number" min="0" step="any"
                value={conc0}
                onChange={e => setConc0(e.target.value)}
                placeholder="e.g. 0.85"
                className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Waste Volume (ft³) — optional</label>
              <input
                type="number" min="0" step="any"
                value={volume}
                onChange={e => setVolume(e.target.value)}
                placeholder="for cost savings estimate"
                className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>
          {/* KUMC shortcut */}
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => { setNuclideSymbol("H-3"); setConc0("0.85"); }}
              className="px-3 py-1.5 rounded-lg text-xs font-mono border font-bold transition-all hover:opacity-80"
              style={{ background: "#10b98115", borderColor: "#10b98140", color: "#10b981" }}>
              ⚛ KUMC H-3 preset
            </button>
          </div>
        </div>

        {/* Results */}
        {c0 > 0 && (
          <>
            <div className="flex justify-end">
              <button onClick={() => handlePrint()} className="flex items-center gap-1 text-xs bg-primary text-primary-foreground px-3 py-1.5 rounded-lg hover:bg-primary/90">
                <Printer className="w-3 h-3" /> Print Calc Sheet
              </button>
              <button onClick={() => handlePrint("email")} className="flex items-center gap-1 text-xs bg-blue-600/20 border border-blue-500/30 text-blue-300 px-3 py-1.5 rounded-lg hover:bg-blue-600/30 ml-1">
                ✉ Email
              </button>
            </div>
            {/* Current class & DIS verdict */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-2xl border p-5"
                style={{ background: `${CLASS_COLOR[currentClass]}12`, borderColor: `${CLASS_COLOR[currentClass]}40` }}>
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Current Waste Class</p>
                <div className="text-4xl font-display font-black" style={{ color: CLASS_COLOR[currentClass] }}>{currentClass}</div>
                <p className="text-xs text-muted-foreground mt-2">
                  C₀ = {fmtConc(c0)} Ci/m³ · Class A limit = {fmtConc(nuclide.classA)} Ci/m³
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
                {needsDIS ? (
                  <>
                    <div className="flex items-center gap-2 mb-2">
                      <Clock className="w-4 h-4 text-emerald-400" />
                      <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Time to Class A</p>
                    </div>
                    <div className="text-3xl font-display font-black text-emerald-400">
                      {timeToA != null ? fmt(timeToA) : "Already Class A"}
                    </div>
                    {savingsA != null && (
                      <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-300">
                        <DollarSign className="w-3.5 h-3.5" />
                        Potential savings vs. dispose now: <strong>{fmtCost(savingsA)}</strong>
                        <span className="text-muted-foreground">(for {vol} ft³)</span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <p className="text-[13px] font-mono text-emerald-400 uppercase tracking-wider">Already Class A or Exempt</p>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      No decay-in-storage needed — waste already qualifies for Class A disposal.
                      {timeToExempt != null && timeToExempt > 0 &&
                        ` Time to exempt screening threshold (0.1× Class A): ${fmt(timeToExempt)}.`}
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Time to each class */}
            {needsDIS && (
              <div className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display font-bold mb-4">Storage Duration to Change Class</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { label: "→ Class A",  time: timeToA,     cls: "Class A"  as WasteClass },
                    { label: "→ Class B",  time: timeToB,     cls: "Class B"  as WasteClass },
                    { label: "→ Class C",  time: timeToC,     cls: "Class C"  as WasteClass },
                    { label: "→ Exempt",   time: timeToExempt, cls: "Exempt"  as WasteClass },
                  ].filter(r => r.time != null && r.time > 0).map(r => (
                    <div key={r.label} className="rounded-xl p-3 border text-center"
                      style={{ background: `${CLASS_COLOR[r.cls]}10`, borderColor: `${CLASS_COLOR[r.cls]}30` }}>
                      <div className="text-[13px] font-mono text-muted-foreground uppercase mb-1">{r.label}</div>
                      <div className="font-display font-bold text-lg" style={{ color: CLASS_COLOR[r.cls] }}>
                        {fmt(r.time!)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Decay chart */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-1">Decay Curve — {nuclideSymbol}</h3>
              <p className="text-xs text-muted-foreground mb-5">
                Concentration (Ci/m³) vs. storage time. Dashed lines show 10 CFR 61.55 class limits.
              </p>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                  <XAxis dataKey="yr" tick={{ fill: "#b8b8b8", fontSize: 10 }} tickFormatter={v => `${v}yr`} label={{ value: "Years in storage", position: "insideBottom", offset: -5, fill: "#a8a8a8", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#b8b8b8", fontSize: 10 }} tickFormatter={v => fmtConc(v)} />
                  <Tooltip
                    contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid var(--clr-chart-border)", borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number) => [`${fmtConc(v)} Ci/m³`, "Concentration"]}
                    labelFormatter={v => `Year ${v}`}
                  />
                  <Line dataKey="conc" stroke="#10b981" strokeWidth={2.5} dot={false} name="Concentration" />
                  <ReferenceLine y={nuclide.classA} stroke={CLASS_COLOR["Class A"]} strokeDasharray="5 3"
                    label={{ value: `Class A = ${fmtConc(nuclide.classA)}`, fill: CLASS_COLOR["Class A"], fontSize: 12.5, position: "insideTopLeft" }} />
                  {nuclide.classB && (
                    <ReferenceLine y={nuclide.classB} stroke={CLASS_COLOR["Class B"]} strokeDasharray="5 3"
                      label={{ value: `Class B = ${fmtConc(nuclide.classB)}`, fill: CLASS_COLOR["Class B"], fontSize: 12.5, position: "insideTopLeft" }} />
                  )}
                  {nuclide.classC && (
                    <ReferenceLine y={nuclide.classC} stroke={CLASS_COLOR["Class C"]} strokeDasharray="5 3"
                      label={{ value: `Class C = ${fmtConc(nuclide.classC)}`, fill: CLASS_COLOR["Class C"], fontSize: 12.5, position: "insideTopLeft" }} />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Milestone table */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-4">Concentration at Key Storage Milestones</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                      <th className="text-left py-2 pr-4">Storage time</th>
                      <th className="text-right pr-4">Concentration (Ci/m³)</th>
                      <th className="text-right pr-4">% of Class A limit</th>
                      <th className="text-right pr-4">Remaining half-lives</th>
                      <th className="text-center">Waste Class</th>
                    </tr>
                  </thead>
                  <tbody>
                    {milestoneRows.map((r, i) => (
                      <tr key={i} className={`border-b border-border/50 transition-colors ${r.cls === "Class A" || r.cls === "Exempt" ? "bg-emerald-500/5" : ""}`}>
                        <td className="py-2.5 pr-4 font-mono font-bold">{r.yr === 0 ? "Now" : `${r.yr} yr`}</td>
                        <td className="text-right pr-4 font-mono">{fmtConc(r.conc)}</td>
                        <td className="text-right pr-4 font-mono text-muted-foreground">{((r.conc / nuclide.classA) * 100).toFixed(1)}%</td>
                        <td className="text-right pr-4 font-mono text-muted-foreground">{(r.yr / nuclide.halfLifeYr).toFixed(2)}</td>
                        <td className="text-center py-2.5">
                          <span className="px-2 py-0.5 rounded-full text-[13px] font-mono font-bold"
                            style={{ background: `${CLASS_COLOR[r.cls]}20`, color: CLASS_COLOR[r.cls] }}>
                            {r.cls}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Disclaimer */}
        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Regulatory Note.</strong> Decay-in-storage is permissible under 10 CFR 61.56(a) waste form requirements.
            Storage facilities must be licensed or exempted. Waste must remain characterised and documented throughout storage.
            Multi-nuclide waste streams require full summing-fractions analysis — consult your HP/RSO and Agreement State (KDHE for Kansas).
          </div>
        </div>

        <CalcLeadCapture hasResult={true} source="decay-storage" />
      </div>
    </div>
    </>
  );
}
