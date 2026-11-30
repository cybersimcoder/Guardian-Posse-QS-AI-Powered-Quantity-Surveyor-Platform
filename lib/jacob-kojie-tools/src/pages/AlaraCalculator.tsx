/**
 * Annual Dose & ALARA Estimator
 *
 * Projects annual effective dose from measured dose rates and occupancy patterns.
 * Compares to 10 CFR 20 regulatory limits and NRC ALARA action levels.
 * Supports multiple exposure locations / tasks for a cumulative dose summary.
 */
import { useState, useMemo, useEffect } from "react";
import { Plus, Trash2, AlertTriangle, CheckCircle2, Activity, DollarSign, Radiation, Loader2, RefreshCw, Info, Printer } from "lucide-react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import RegGuideCallout from "@/components/RegGuideCallout";
import { trackCalcUse } from "@/lib/calcTrack";
import { useTranslation } from "react-i18next";
import { bridgeDoseRate, bridgeAlara, bridgeAirSample, bridgeHotspot } from "@/lib/calcDataBridge";
import { Wind, Flame, X as XIcon } from "lucide-react";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend,
} from "recharts";
import SiteMeta from "@/components/SiteMeta";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";

// ── Regulatory thresholds (mrem/yr) ─────────────────────────────────────────
const LIMITS = {
  worker: {
    annual:     5000,   // 10 CFR 20.1201 TEDE
    alara_inv:  500,    // NRC RG 8.29 AL-1: 10% of 5,000 mrem = 500 mrem
    alara_act:  1500,   // NRC RG 8.29 AL-2: 30% of 5,000 mrem = 1,500 mrem
    quarterly:  1250,   // NRC quarterly limit
    label:      "Radiation Worker",
    reg:        "10 CFR 20.1201",
  },
  public: {
    annual:     100,    // 10 CFR 20.1301 total effective dose equivalent
    alara_inv:  10,     // NRC RG 8.29 AL-1: 10% of 100 mrem
    alara_act:  30,     // NRC RG 8.29 AL-2: 30% of 100 mrem = 30 mrem
    quarterly:  25,
    label:      "Member of Public",
    reg:        "10 CFR 20.1301",
  },
  embryo: {
    annual:     500,    // 10 CFR 20.1208 gestation limit
    alara_inv:  50,     // NRC RG 8.29 AL-1: 10% of 500 mrem
    alara_act:  150,    // NRC RG 8.29 AL-2: 30% of 500 mrem = 150 mrem
    quarterly:  125,
    label:      "Declared Pregnant Worker",
    reg:        "10 CFR 20.1208",
  },
};

type PersonType = keyof typeof LIMITS;

interface DoseEntry {
  id: number;
  name: string;
  doseRateMremHr: string;
  hoursPerWeek: string;
  weeksPerYear: string;
}

function newEntry(id: number, defaults?: Partial<DoseEntry>): DoseEntry {
  return { id, name: `Location ${id}`, doseRateMremHr: "", hoursPerWeek: "40", weeksPerYear: "50", ...defaults };
}

const ENTRY_COLORS = ["var(--clr-ok)","var(--clr-gold)","#7c3aed","#f97316","#06b6d4","#ec4899","#84cc16","#ef4444"];

function pct(v: number, limit: number) { return Math.min((v / limit) * 100, 100); }

function fmtDose(v: number) {
  if (v >= 1000) return `${(v / 1000).toFixed(2)} rem`;
  return `${v.toFixed(1)} mrem`;
}

function fmtDoseRem(v: number) {
  return `${(v / 1000).toFixed(3)} rem`;
}

function DoseBar({ label, value, limit, color }: { label: string; value: number; limit: number; color: string }) {
  const p = pct(value, limit);
  const over = value > limit;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className={`font-mono font-bold ${over ? "text-red-400" : p > 80 ? "text-orange-400" : "text-foreground"}`}>
          {fmtDose(value)} / {fmtDose(limit)} ({p.toFixed(1)}%)
        </span>
      </div>
      <div className="h-3 rounded-full bg-muted/30 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500"
          style={{ width: `${p}%`, background: over ? "#ef4444" : p > 80 ? "#f97316" : color }} />
      </div>
    </div>
  );
}

const US_STATES = [
  ["US","National Avg"],["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],
  ["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],
  ["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],
  ["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],
  ["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],
  ["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],
  ["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],
  ["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],
  ["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],
  ["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],
];

type RadnetData = {
  state: string;
  ambientGamma: { avgUremHr: number; mremPerYear: number; note: string | null };
};

const API_BASE = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

export default function AlaraCalculator() {
  const params = useCalcParams();
  const [personType, setPersonType] = useState<PersonType>(
    params.person && params.person in LIMITS ? (params.person as PersonType) : "worker"
  );
  const { t } = useTranslation();
  const [doseRateBridge] = useState(() => bridgeDoseRate.load());
  const [airBridge,     setAirBridge]     = useState(() => bridgeAirSample.load());
  const [hotspotBridge, setHotspotBridge] = useState(() => bridgeHotspot.load());
  const [entries, setEntries] = useState<DoseEntry[]>(() => {
    const dr = bridgeDoseRate.load();
    if (dr) {
      return [newEntry(1, {
        name: dr.locationName || "Survey area (from Dose Rate Calculator)",
        doseRateMremHr: String(dr.doseRateMremHr),
      })];
    }
    return [newEntry(1, { name: "Lab area", doseRateMremHr: "0.5" })];
  });
  const [nextId, setNextId] = useState(2);

  const [radnetState,   setRadnetState]   = useState("KS");
  const [radnetData,    setRadnetData]    = useState<RadnetData | null>(null);
  const [radnetLoading, setRadnetLoading] = useState(false);
  const [radnetError,   setRadnetError]   = useState("");

  useEffect(() => { trackCalcUse("alara"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadRadnet(state = radnetState) {
    setRadnetLoading(true); setRadnetError("");
    try {
      const r = await fetch(`${API_BASE()}/epa/radnet?state=${state}`);
      if (!r.ok) throw new Error("RadNet unavailable");
      const json: RadnetData = await r.json();
      setRadnetData(json);
    } catch {
      setRadnetError("Could not load EPA ambient background data.");
    } finally {
      setRadnetLoading(false);
    }
  }

  function addBackgroundEntry() {
    if (!radnetData) return;
    const rateUremHr  = radnetData.ambientGamma.avgUremHr;
    const rateMremHr  = rateUremHr * 0.001; // 1 µR/hr = 0.001 mrem/hr
    const newE = newEntry(nextId, {
      name:         `Ambient background (${radnetData.state})`,
      doseRateMremHr: rateMremHr.toFixed(4),
      hoursPerWeek:  "40",
      weeksPerYear:  "50",
    });
    setEntries(e => [...e, newE]);
    setNextId(n => n + 1);
  }

  const limits = LIMITS[personType];

  const addEntry = () => {
    setEntries(e => [...e, newEntry(nextId)]);
    setNextId(n => n + 1);
  };

  const removeEntry = (id: number) => setEntries(e => e.filter(x => x.id !== id));
  const updateEntry = (id: number, field: string, value: string) =>
    setEntries(e => e.map(x => x.id === id ? { ...x, [field]: value } : x));

  // Compute dose per entry
  const computed = useMemo(() => entries.map(e => {
    const r = parseFloat(e.doseRateMremHr) || 0;
    const h = parseFloat(e.hoursPerWeek) || 0;
    const w = parseFloat(e.weeksPerYear) || 0;
    const annual = r * h * w;
    const quarterly = r * h * Math.min(w, 13);
    return { ...e, annual, quarterly };
  }), [entries]);

  const totalAnnual = computed.reduce((s, e) => s + e.annual, 0);
  const totalQuarterly = computed.reduce((s, e) => s + e.quarterly, 0);

  const alaraStatus =
    totalAnnual > limits.annual     ? "EXCEED"  :
    totalAnnual > limits.alara_act  ? "ACTION"  :
    totalAnnual > limits.alara_inv  ? "INVEST"  : "OK";

  // Write ALARA results to the intelligence bridge so other calcs can read them
  useEffect(() => {
    if (totalAnnual <= 0) return;
    const top = computed.reduce((a, b) => (b.annual > a.annual ? b : a), computed[0]);
    bridgeAlara.save({
      totalMremYr: +totalAnnual.toFixed(2),
      personType,
      pctOfLimit: +((totalAnnual / limits.annual) * 100).toFixed(2),
      locationCount: computed.length,
      topLocationName: top?.name ?? "",
      topLocationMremYr: +(top?.annual ?? 0).toFixed(2),
    });
  }, [totalAnnual, personType, computed, limits]);

  const statusConfig = {
    EXCEED: { label: "Limit Exceeded", color: "#ef4444", bg: "#ef444415", icon: AlertTriangle },
    ACTION: { label: "ALARA Action Required", color: "#f97316", bg: "#f9731615", icon: AlertTriangle },
    INVEST: { label: "ALARA Investigation", color: "var(--clr-warning)", bg: "var(--clr-warning-bg)", icon: AlertTriangle },
    OK:     { label: "Within ALARA Limits", color: "var(--clr-ok)",      bg: "var(--clr-ok-bg)",      icon: CheckCircle2 },
  }[alaraStatus];

  const StatusIcon = statusConfig.icon;

  // Days remaining at current rate to reach limit
  const dailyDose = totalAnnual / 365;

  async function handlePrint(action: "print" | "email" = "print") {
    if (entries.length === 0 || !(totalAnnual > 0)) { toast.error("Add at least one dose entry with values before printing."); return; }
    const cfg: NuclearReportConfig = {
      title:    "Annual Occupational Dose Projection — ALARA Assessment",
      subtitle: `${limits.label} · ${limits.reg}`,
      standard: "10 CFR 20.1201 · 10 CFR 20.1301 · 10 CFR 20.1208 · 10 CFR 835.101 · NRC RG 8.29",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Person Type",            value: limits.label },
        { label: "Annual Dose Limit",      value: limits.annual.toLocaleString(), unit: "mrem/yr", note: limits.reg },
        { label: "Quarterly Dose Limit",   value: limits.quarterly.toLocaleString(), unit: "mrem/qtr" },
        { label: "Number of Tasks/Locations", value: entries.length.toString() },
        ...entries.map((e, i) => ({
          label: `${e.name || `Entry ${i+1}`}`,
          value: `${e.doseRateMremHr} mrem/hr × ${e.hoursPerWeek} hr/wk × ${e.weeksPerYear} wk/yr`,
          note: `= ${((parseFloat(e.doseRateMremHr)||0) * (parseFloat(e.hoursPerWeek)||0) * (parseFloat(e.weeksPerYear)||0)).toFixed(1)} mrem/yr`,
        })),
      ],
      calcChain: [
        {
          step:    "Annual Dose per Task",
          formula: "Annual_i = dose rate (mrem/hr) × hours/week × weeks/year",
          result:  `${entries.length} tasks → total ${totalAnnual.toFixed(2)} mrem/yr`,
        },
        {
          step:    "Quarterly Dose",
          formula: "Quarterly = Annual / 4 (uniform distribution assumption)",
          result:  `${totalQuarterly.toFixed(2)} mrem/qtr vs. limit ${limits.quarterly} mrem/qtr`,
        },
        {
          step:    "ALARA Status Determination",
          formula: `OK < 10% of limit · INVEST 10–30% · ACTION > 30% · EXCEED > 100%`,
          result:  `${statusConfig.label} — ${((totalAnnual / limits.annual) * 100).toFixed(1)}% of ${limits.annual} mrem/yr limit`,
        },
        {
          step:    "Daily Dose & Time-to-Limit",
          formula: `Daily = Annual / 365; Days to limit = Limit / Daily`,
          result:  `Daily = ${dailyDose.toFixed(3)} mrem/day · Days to limit = ${isFinite(daysToLimit) && daysToLimit > 0 ? daysToLimit.toFixed(0) : "N/A"} days`,
        },
      ],
      results: [
        {
          label:  "Projected Annual Dose",
          value:  `${fmtDose(totalAnnual)} / ${limits.annual.toLocaleString()} mrem/yr`,
          status: alaraStatus === "EXCEED" ? "FAIL" : alaraStatus === "ACTION" ? "WARN" : alaraStatus === "INVEST" ? "INFO" : "PASS" as const,
          note:   `${((totalAnnual / limits.annual) * 100).toFixed(1)}% of annual limit`,
        },
        {
          label:  "Projected Quarterly Dose",
          value:  `${fmtDose(totalQuarterly)} / ${limits.quarterly.toLocaleString()} mrem/qtr`,
          status: totalQuarterly > limits.quarterly ? "FAIL" : totalQuarterly > 0.3 * limits.quarterly ? "WARN" : "PASS" as const,
        },
        { label: "Daily Dose Rate",            value: `${dailyDose.toFixed(3)} mrem/day`,   status: "INFO" as const },
        { label: "Days to Annual Limit",       value: isFinite(daysToLimit) && daysToLimit > 0 ? `${daysToLimit.toFixed(0)} days` : "—", status: daysToLimit < 30 ? "WARN" : "INFO" as const },
        { label: "Days to ALARA Action Level", value: isFinite(daysToAction) && daysToAction > 0 ? `${daysToAction.toFixed(0)} days` : "Already exceeded", status: (daysToAction < 30 || !isFinite(daysToAction)) ? "WARN" : "PASS" as const },
        { label: "ALARA Status",               value: statusConfig.label, status: alaraStatus === "EXCEED" ? "FAIL" : alaraStatus === "ACTION" ? "WARN" : alaraStatus === "INVEST" ? "INFO" : "PASS" as const },
      ],
      pointTable: entries.length > 0 ? {
        headers: ["Task / Location", "Dose Rate (mrem/hr)", "Hr/Wk", "Wk/Yr", "Annual (mrem)", "% of Limit"],
        rows: entries.map((e, i) => {
          const ann = (parseFloat(e.doseRateMremHr) || 0) * (parseFloat(e.hoursPerWeek) || 0) * (parseFloat(e.weeksPerYear) || 0);
          const pct = (ann / limits.annual) * 100;
          return {
            cells: [e.name || `Entry ${i+1}`, e.doseRateMremHr, e.hoursPerWeek, e.weeksPerYear, ann.toFixed(1), `${pct.toFixed(1)}%`],
            status: (pct >= 100 ? "FAIL" : pct >= 30 ? "WARN" : pct >= 10 ? "INFO" : "PASS") as "FAIL" | "WARN" | "INFO" | "PASS",
          };
        }),
      } : undefined,
      findings: [
        alaraStatus === "EXCEED"
          ? `DOSE LIMIT EXCEEDED: ${fmtDose(totalAnnual)} > ${limits.annual} mrem/yr limit (${limits.reg}). Immediate corrective action and dose investigation required.`
          : alaraStatus === "ACTION"
          ? `ALARA ACTION LEVEL: ${((totalAnnual/limits.annual)*100).toFixed(1)}% of limit. Implement engineering controls, time or distance optimization.`
          : alaraStatus === "INVEST"
          ? `ALARA INVESTIGATION LEVEL: ${((totalAnnual/limits.annual)*100).toFixed(1)}% of limit. Evaluate dose reduction measures per 10 CFR 20.1101.`
          : `ALARA OK: ${fmtDose(totalAnnual)} projected (${((totalAnnual/limits.annual)*100).toFixed(1)}% of limit). Maintain and document current controls.`,
        ...(alaraEngNote ? [alaraEngNote] : []),
      ],
      references: [
        "10 CFR 20.1201 — Occupational dose limits: 5,000 mrem/yr TEDE · 50,000 mrem/yr shallow dose",
        "10 CFR 20.1301 — Dose limits to members of the public: 100 mrem/yr TEDE",
        "10 CFR 20.1208 — Dose to an embryo/fetus: 500 mrem during entire gestation",
        "10 CFR 20.1101(b) — ALARA requirement for licensed operations",
        "10 CFR 835.101 — DOE ALARA occupational radiation protection requirement",
        "NRC RG 8.29 Rev.1 — Instruction Concerning Risks from Occupational Radiation Exposure",
        "NRC RG 8.10 — Operating Philosophy for Maintaining Occupational Exposure ALARA",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }
  const daysToLimit = dailyDose > 0 ? (limits.annual - totalAnnual) / dailyDose : Infinity;
  const daysToAction = dailyDose > 0 ? (limits.alara_act - totalAnnual) / dailyDose : Infinity;

  // Engineering note for report
  const alaraEngNote = (() => {
    const pct = limits.annual > 0 ? (totalAnnual / limits.annual) * 100 : 0;
    if (totalAnnual > limits.annual)    return `CRITICAL: Projected dose of ${totalAnnual.toFixed(0)} mrem/yr exceeds the ${limits.annual.toLocaleString()} mrem/yr ${limits.reg} annual limit (${pct.toFixed(1)}% of limit). An administrative dose hold is required immediately. No further dose-accumulating work should proceed without RSO and Consultant sign-off. If the limit is actually reached, submit a written report to NRC within 30 days per 10 CFR 20.2203.`;
    if (totalAnnual > limits.alara_act) return `ALARA Action Level — projected dose of ${totalAnnual.toFixed(0)} mrem/yr (${pct.toFixed(1)}% of the ${limits.annual.toLocaleString()} mrem/yr ${limits.reg} limit) requires a Corrective Action Plan per 10 CFR 20.1101. Actions: task-by-task dose rate review, reduce time in high-dose areas, evaluate engineering controls (shielding, remote operations), re-optimize work sequencing.`;
    if (totalAnnual > limits.alara_inv) return `ALARA Investigation Level — projected dose of ${totalAnnual.toFixed(0)} mrem/yr (${pct.toFixed(1)}% of limit) exceeds the investigation threshold of ${limits.alara_inv.toLocaleString()} mrem/yr. A formal Dose Review Record is required per 10 CFR 20.1101. Review all dose-contributing tasks with the Radiation Protection Supervisor and document corrective action items in writing.`;
    return `Within ALARA limits — projected dose of ${totalAnnual.toFixed(0)} mrem/yr is ${pct.toFixed(1)}% of the ${limits.annual.toLocaleString()} mrem/yr ${limits.reg} limit, below the investigation threshold of ${limits.alara_inv.toLocaleString()} mrem/yr. Document in your Dosimetry Tracking Log and review time, distance, and shielding controls at your next quarterly RP meeting per 10 CFR 20.1101.`;
  })();

  // Chart data
  const barData = computed.filter(e => e.annual > 0).map((e, i) => ({
    name: e.name.length > 14 ? e.name.slice(0, 12) + "…" : e.name,
    annual: parseFloat(e.annual.toFixed(1)),
    color: ENTRY_COLORS[i % ENTRY_COLORS.length],
  }));

  const pieData = computed.filter(e => e.annual > 0).map((e, i) => ({
    name: e.name,
    value: parseFloat(e.annual.toFixed(1)),
    fill: ENTRY_COLORS[i % ENTRY_COLORS.length],
  }));

  return (
    <>
      <SiteMeta
        title="ALARA Dose Estimator — Annual Occupational Dose, 10 CFR 20 | Nuclear D&D | Kojie"
        description="Licensed annual dose and ALARA estimator for nuclear decommissioning workers. Projects occupational dose from measured dose rates and occupancy patterns. Compares to 10 CFR 20 limits (5,000 mrem/yr TWA) and NRC ALARA action levels."
        keywords="ALARA calculator nuclear, annual occupational dose estimator, 10 CFR 20 dose limit calculator, radiation worker dose calculator, nuclear decommissioning dose, ALARA principle nuclear, mrem/yr dose calculator, occupational radiation exposure"
        canonical="https://kojie.works/kojie-tools/alara-estimator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie ALARA Dose Estimator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Projects annual effective dose from dose rates and occupancy. Compares to 10 CFR 20 limits and NRC ALARA action levels. Supports multiple exposure tasks for cumulative dose summary.",
            "url": "https://kojie.works/kojie-tools/alara-estimator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "ALARA Dose Estimator", "item": "https://kojie.works/kojie-tools/alara-estimator" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-400 font-mono text-xs uppercase tracking-wider mb-6">
            <Activity className="w-3.5 h-3.5" />
            10 CFR 20 · ALARA Principle
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Annual Dose &amp;<br />
            <span className="text-rose-400">ALARA Estimator</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Project annual effective dose from measured dose rates and work schedules.
            Compare to 10 CFR 20 occupational and public dose limits and trigger
            ALARA investigation and action levels automatically.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        <RegGuideCallout
          blogSlug="alara-nuclear-decommissioning"
          title="ALARA in Nuclear Decommissioning: 10 CFR 20.1101 Explained — Principles, Action Levels, and Dose Tracking"
          citation="10 CFR 20.1101 / 20.1201"
        />

        {/* ── EPA RadNet Ambient Background Reference ───────────────────────── */}
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Radiation className="w-4 h-4 text-rose-400" />
              <h2 className="font-display font-bold text-sm text-rose-400 uppercase tracking-widest">EPA RadNet — Ambient Background Reference</h2>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={radnetState}
                onChange={e => { setRadnetState(e.target.value); setRadnetData(null); }}
                className="rounded-lg border border-border bg-background/50 px-3 py-1.5 text-sm text-foreground focus:outline-none focus:border-primary/60"
              >
                {US_STATES.map(([code, label]) => (
                  <option key={code} value={code}>{label}</option>
                ))}
              </select>
              <button
                onClick={() => loadRadnet(radnetState)}
                disabled={radnetLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-mono hover:bg-rose-500/20 transition-colors disabled:opacity-50"
              >
                {radnetLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Load Background
              </button>
            </div>
          </div>

          {radnetError && <p className="text-xs text-muted-foreground mb-3">{radnetError}</p>}

          {!radnetData && !radnetLoading && !radnetError && (
            <p className="text-xs text-muted-foreground">
              Select a state and click Load Background to fetch NCRP-160 ambient gamma dose rates from EPA RadNet.
              Use as a baseline reference to determine net occupational dose above natural background.
            </p>
          )}

          {radnetData && (
            <div className="flex flex-wrap items-start gap-6">
              <div className="space-y-1">
                <p className="text-[13px] text-muted-foreground uppercase tracking-wider">Avg Ambient Gamma</p>
                <p className="text-3xl font-bold text-foreground">{radnetData.ambientGamma.avgUremHr} <span className="text-lg font-normal text-muted-foreground">µR/hr</span></p>
                <p className="text-xs text-muted-foreground">{(radnetData.ambientGamma.avgUremHr * 0.001).toFixed(4)} mrem/hr · {radnetData.ambientGamma.mremPerYear} mrem/yr</p>
              </div>
              <div className="flex-1 min-w-0">
                {radnetData.ambientGamma.note && (
                  <p className="text-xs text-muted-foreground mb-2">{radnetData.ambientGamma.note}</p>
                )}
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  Source: NCRP Report No. 160 + EPA RadNet monitoring averages.
                  External gamma only — excludes radon/internal dose. Site-specific measurements always govern per 10 CFR 835.101.
                </p>
                <button
                  onClick={addBackgroundEntry}
                  className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background/50 border border-border text-xs text-foreground hover:border-primary/40 hover:text-primary transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Add as exposure entry
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Person type */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display font-bold text-lg mb-4">Person Category</h2>
          <div className="grid md:grid-cols-3 gap-3">
            {(Object.entries(LIMITS) as [PersonType, typeof LIMITS.worker][]).map(([key, lim]) => (
              <button key={key} onClick={() => setPersonType(key)}
                className={`rounded-xl border p-4 text-left transition-all ${personType === key ? "border-rose-500/50 bg-rose-500/10" : "border-border bg-muted/10 hover:bg-muted/20"}`}>
                <div className={`font-bold text-sm mb-1 ${personType === key ? "text-rose-400" : "text-foreground"}`}>{lim.label}</div>
                <div className="text-[13px] font-mono text-muted-foreground">{lim.reg}</div>
                <div className="text-xs text-muted-foreground mt-1">Limit: {lim.annual.toLocaleString()} mrem/yr</div>
              </button>
            ))}
          </div>
        </div>

        {/* Cross-calc info banner — Air Sample Calculator (B2) ──────────────── */}
        {airBridge && airBridge.cedeEstimate_mrem > 0 && (
          <div className="rounded-2xl border border-secondary/30 bg-secondary/5 p-5 flex items-start gap-3">
            <Wind className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="font-bold text-sm text-foreground">{t("bridges.air.title")}</h3>
                <button onClick={() => { bridgeAirSample.clear(); setAirBridge(null); }}
                        className="text-muted-foreground hover:text-foreground" aria-label={t("bridges.dismiss")}>
                  <XIcon className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-2">
                {t("bridges.air.body")}{" "}
                <span className="font-mono text-secondary font-bold">{t("bridges.air.cedeFmt", { mrem: airBridge.cedeEstimate_mrem.toFixed(1) })}</span>{" "}
                <span className="font-mono">{t("bridges.air.fromDac", { dacHrs: airBridge.totalDacHrs.toFixed(2) })}</span>{" "}
                {t("bridges.air.sampleAndPf", { hours: airBridge.sampleHours.toFixed(1), pf: airBridge.pf })}
                {airBridge.location ? <> {t("bridges.air.locationLabel")} <span className="font-mono">{airBridge.location}</span>.</> : null}
              </p>
              <p className="text-[13px] text-muted-foreground/80 leading-relaxed">
                {t("bridges.air.footnote")}
              </p>
            </div>
          </div>
        )}

        {/* Cross-calc info banner — Hot Spot Evaluator (B4) ─────────────────── */}
        {hotspotBridge && (hotspotBridge.totalMeasurements ?? 0) > 0 && (
          <div className="rounded-2xl border border-orange-500/30 bg-orange-500/5 p-5 flex items-start gap-3">
            <Flame className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="font-bold text-sm text-foreground">{t("bridges.hotspot.title", { name: hotspotBridge.surveyUnitName })}</h3>
                <button onClick={() => { bridgeHotspot.clear(); setHotspotBridge(null); }}
                        className="text-muted-foreground hover:text-foreground" aria-label={t("bridges.dismiss")}>
                  <XIcon className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-2">
                {t("bridges.hotspot.statusLabel")}{" "}
                <span className={`font-mono font-bold ${
                  hotspotBridge.status.startsWith("FAIL") ? "text-red-400"
                  : hotspotBridge.status === "REMEDIATE_HOTSPOT" ? "text-orange-400"
                  : hotspotBridge.status === "HOTSPOT_OK" ? "text-yellow-400"
                  : "text-emerald-400"
                }`}>{hotspotBridge.status}</span>{" · "}
                <span className="font-mono">{t("bridges.hotspot.hotSpotsFmt", { count: hotspotBridge.hotspotMeasurements, total: hotspotBridge.totalMeasurements })}</span>
                {" · "}{t("bridges.hotspot.weightedAvgLabel")} <span className="font-mono">{(hotspotBridge.weightedAvg ?? 0).toLocaleString()}</span> {hotspotBridge.unitLabel} ({((hotspotBridge.fracOfDcglW ?? 0) * 100).toFixed(1)}% {t("bridges.hotspot.ofDcglW")})
                {(hotspotBridge.emcExceedances ?? 0) > 0 ? <> · <span className="text-red-400 font-bold">{
                  (hotspotBridge.emcExceedances ?? 0) === 1
                    ? t("bridges.hotspot.emcExceedanceOne", { count: hotspotBridge.emcExceedances ?? 0 })
                    : t("bridges.hotspot.emcExceedanceOther", { count: hotspotBridge.emcExceedances ?? 0 })
                }</span></> : null}
              </p>
              <p className="text-[13px] text-muted-foreground/80 leading-relaxed">
                {t("bridges.hotspot.footnote")}
              </p>
            </div>
          </div>
        )}

        {/* Exposure entries */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display font-bold text-lg">Exposure Locations / Tasks</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Annual dose = Dose Rate × Hours/week × Weeks/year</p>
            </div>
            <button onClick={addEntry}
              className="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30 transition-all">
              <Plus className="w-4 h-4" /> Add Location
            </button>
          </div>

          {/* Header */}
          <div className="grid grid-cols-12 gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-wider px-1 mb-1">
            <div className="col-span-4">Location / Task</div>
            <div className="col-span-2">mrem/hr</div>
            <div className="col-span-2">hr/wk</div>
            <div className="col-span-2">wk/yr</div>
            <div className="col-span-1">Annual</div>
            <div className="col-span-1" />
          </div>
          <div className="space-y-2">
            {entries.map((e, i) => {
              const comp = computed.find(c => c.id === e.id)!;
              return (
                <div key={e.id} className="grid grid-cols-12 gap-2 items-center p-3 rounded-xl bg-muted/20 border border-border">
                  <div className="col-span-4 flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: ENTRY_COLORS[i % ENTRY_COLORS.length] }} />
                    <input value={e.name} onChange={v => updateEntry(e.id, "name", v.target.value)}
                      className="w-full px-2 py-1 rounded-lg border border-border bg-background text-xs focus:outline-none" />
                  </div>
                  {["doseRateMremHr","hoursPerWeek","weeksPerYear"].map(f => (
                    <div key={f} className="col-span-2">
                      <input type="number" min="0" step="any"
                        value={(e as any)[f]}
                        onChange={v => updateEntry(e.id, f, v.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-border bg-background text-xs font-mono focus:outline-none" />
                    </div>
                  ))}
                  <div className="col-span-1 text-xs font-mono font-bold" style={{ color: ENTRY_COLORS[i % ENTRY_COLORS.length] }}>
                    {comp.annual > 0 ? fmtDose(comp.annual) : "—"}
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {entries.length > 1 && (
                      <button onClick={() => removeEntry(e.id)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-muted-foreground hover:text-red-400 transition-all">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* KUMC D&D scenario preset */}
          <div className="mt-3">
            <button onClick={() => {
              setPersonType("worker");
              setEntries([
                newEntry(nextId,   { name: "Decon work zone",    doseRateMremHr: "2.5",  hoursPerWeek: "20", weeksPerYear: "40" }),
                newEntry(nextId+1, { name: "Survey / scanning",  doseRateMremHr: "0.5",  hoursPerWeek: "15", weeksPerYear: "40" }),
                newEntry(nextId+2, { name: "Office / breaks",    doseRateMremHr: "0.05", hoursPerWeek: "25", weeksPerYear: "50" }),
              ]);
              setNextId(n => n + 3);
            }}
              className="px-3 py-1.5 rounded-lg text-[13px] font-mono border font-bold hover:opacity-80 transition-all"
              style={{ background: "#f4433615", borderColor: "#f4433640", color: "#f97316" }}>
              ⚛ KUMC D&D worker scenario
            </button>
          </div>
        </div>

        {/* Results */}
        {totalAnnual > 0 && (
          <>
            {/* ALARA status verdict */}
            <div className="rounded-2xl border p-6"
              style={{ background: statusConfig.bg, borderColor: `${statusConfig.color}40` }}>
              <div className="flex items-center gap-3 mb-4">
                <StatusIcon className="w-5 h-5" style={{ color: statusConfig.color }} />
                <div>
                  <p className="font-display font-black text-xl" style={{ color: statusConfig.color }}>
                    {statusConfig.label}
                  </p>
                  <p className="text-xs text-muted-foreground">{limits.label} · {limits.reg}</p>
                </div>
                <div className="ml-auto text-right">
                  <p className="text-3xl font-display font-black" style={{ color: statusConfig.color }}>
                    {fmtDose(totalAnnual)}
                  </p>
                  <p className="text-xs text-muted-foreground">projected annual dose</p>
                </div>
                <button onClick={() => handlePrint()} className="flex items-center gap-1 text-xs bg-background/30 border border-white/20 text-foreground px-3 py-1.5 rounded-lg hover:bg-background/50 ml-4 shrink-0">
                  <Printer className="w-3 h-3" /> Print Calc Sheet
                </button>
              </div>

              {/* Progress bars */}
              <div className="space-y-3">
                <DoseBar label={`ALARA Investigation Level (${limits.alara_inv.toLocaleString()} mrem/yr)`} value={totalAnnual} limit={limits.alara_inv} color="var(--clr-warning)" />
                <DoseBar label={`ALARA Action Level (${limits.alara_act.toLocaleString()} mrem/yr)`} value={totalAnnual} limit={limits.alara_act} color="#f97316" />
                <DoseBar label={`Annual Dose Limit — ${limits.reg} (${limits.annual.toLocaleString()} mrem/yr)`} value={totalAnnual} limit={limits.annual} color="#ef4444" />
              </div>
            </div>

            {/* Key metrics grid */}
            <div className="grid md:grid-cols-4 gap-4">
              {[
                { label: "Annual Dose", value: fmtDose(totalAnnual), sub: `${fmtDoseRem(totalAnnual)} / ${fmtDoseRem(limits.annual)} limit` },
                { label: "Quarterly Dose", value: fmtDose(totalQuarterly), sub: totalQuarterly > limits.quarterly ? "⚠ Quarterly limit exceeded" : `${fmtDose(limits.quarterly)} quarterly limit` },
                { label: "% of Annual Limit", value: `${((totalAnnual / limits.annual) * 100).toFixed(1)}%`, sub: totalAnnual > limits.annual ? "Exceeds limit" : `${fmtDose(limits.annual - totalAnnual)} remaining` },
                { label: "Days to ALARA Action", value: daysToAction <= 0 ? "Now" : daysToAction === Infinity ? "∞" : `${Math.floor(daysToAction)} d`, sub: `at current exposure rate` },
              ].map((m, i) => (
                <div key={i} className="rounded-2xl border border-border bg-card p-4 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">{m.label}</p>
                  <p className="text-2xl font-display font-black text-foreground">{m.value}</p>
                  <p className="text-[13px] text-muted-foreground mt-1">{m.sub}</p>
                </div>
              ))}
            </div>

            {/* Save to Project */}
            <SaveToProject
              tool="alara-calculator"
              toolLabel="ALARA Dose Estimator"
              inputs={{ personType, entries: entries.map(e => ({ location: e.name, doseRate_mremHr: e.doseRateMremHr, hoursPerWeek: e.hoursPerWeek, weeksPerYear: e.weeksPerYear })) }}
              outputs={{ totalAnnual_mrem: +totalAnnual.toFixed(1), totalQuarterly_mrem: +totalQuarterly.toFixed(1), pctOfLimit: +((totalAnnual / limits.annual) * 100).toFixed(1), limitType: limits.reg, alaraZone: alaraStatus, engineeringNote: alaraEngNote }}
              resultSummary={`${totalAnnual.toFixed(0)} mrem/yr — ${((totalAnnual / limits.annual) * 100).toFixed(1)}% of ${limits.reg} limit`}
            />

            {/* ── Professional Action Chain ─────────────────────────────────── */}
            {(() => {
              const pct = (totalAnnual / limits.annual) * 100;
              const aboveInv = totalAnnual > limits.alara_inv;
              const aboveAct = totalAnnual > limits.alara_act;
              const aboveLim = totalAnnual > limits.annual;
              const aboveQtr = totalQuarterly > limits.quarterly;

              // Which zone: OK → investigation → action → over limit
              const zone = aboveLim ? "over"
                         : aboveAct ? "action"
                         : aboveInv ? "investigate"
                         :            "alara";

              const messages: Record<string, { title: string; color: string; body: string }> = {
                alara: {
                  title: "Below ALARA Investigation Level — Maintain Exposure Records",
                  color: "text-primary border-primary/20 bg-primary/5",
                  body: `Projected annual dose of ${totalAnnual.toFixed(0)} mrem/yr is ${pct.toFixed(1)}% of the ${limits.annual.toLocaleString()} mrem/yr ${limits.reg} limit — well within the ALARA investigation threshold of ${limits.alara_inv.toLocaleString()} mrem/yr. The NRC ALARA principle (10 CFR 20.1101) requires keeping exposures as low as reasonably achievable — not just below limits. Document this dose estimate in your radiation worker training records and Dosimetry Tracking Log. Review time, distance, and shielding controls at your next quarterly RP meeting. If actual TLD badge readings track above this projection, investigate the discrepancy immediately.`,
                },
                investigate: {
                  title: "Above ALARA Investigation Level — Formal Dose Review Required",
                  color: "text-yellow-400 border-yellow-500/20 bg-yellow-500/5",
                  body: `At ${totalAnnual.toFixed(0)} mrem/yr (${pct.toFixed(1)}% of limit), you have exceeded the NRC ALARA investigation level of ${limits.alara_inv.toLocaleString()} mrem/yr — the point at which 10 CFR 20.1101 requires formal attention. Required actions: (1) Formally review all dose-contributing tasks with the Radiation Protection Supervisor; (2) Document the review in writing with corrective action items; (3) Consider rotation of workers across high-dose tasks; (4) Verify TLD dosimetry is calibrated and worn correctly. Exposure must be tracked quarterly. At current rate, you reach the investigation level with ${daysToAction <= 0 ? "no time remaining" : `~${Math.floor(daysToAction)} days remaining`} this monitoring period.`,
                },
                action: {
                  title: "Above ALARA Action Level — Corrective Action Plan Required Now",
                  color: "text-orange-400 border-orange-500/20 bg-orange-500/5",
                  body: `At ${totalAnnual.toFixed(0)} mrem/yr (${pct.toFixed(1)}% of the ${limits.annual.toLocaleString()} mrem/yr limit), you are in the ALARA Action zone. A Corrective Action Plan (CAP) must be developed and implemented per 10 CFR 20.1101 and your facility's Radiation Protection Program. Required actions: (1) Immediate task-by-task dose rate review; (2) Reduce work time in each area — use the time formula: T_allowed = (limit_remaining) / dose_rate; (3) Evaluate engineering controls (shielding, tooling, remote operations); (4) Re-optimize work sequencing. Do not wait for the annual limit to drive action — NRC considers action-level exceedances a leading indicator of program weakness.`,
                },
                over: {
                  title: "Projected Dose Exceeds Annual Limit — Administrative Stop Required",
                  color: "text-red-400 border-red-500/20 bg-red-500/5",
                  body: `Projected dose of ${totalAnnual.toFixed(0)} mrem/yr exceeds the ${limits.annual.toLocaleString()} mrem/yr ${limits.reg} annual limit. Under 10 CFR 20.1201/1301/1208, this is a regulatory violation if it occurs. Required actions: (1) Impose an administrative dose hold on further work in this area until a dose reduction plan is approved; (2) Contact your Radiation Safety Officer immediately; (3) No further dose-accumulating work should proceed without RSO and Consultant sign-off; (4) Evaluate whether a dose variance under 10 CFR 20.1201(c) is applicable. Submit a written report to NRC within 30 days if the limit is actually reached.`,
                },
              };

              const msg = messages[zone];

              return (
                <div className={`p-5 border rounded-xl space-y-3 ${msg.color}`}>
                  <p className={`text-xs font-bold flex items-center gap-2 ${msg.color.split(" ")[0]}`}>
                    <Info className="w-4 h-4" />
                    {msg.title}
                  </p>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">{msg.body}</p>

                  {aboveQtr && (
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/25">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <p className="text-[13px] text-muted-foreground">
                        <span className="font-bold text-red-400">Quarterly Limit Warning: </span>
                        Projected quarterly dose ({totalQuarterly.toFixed(0)} mrem) exceeds the {limits.quarterly.toLocaleString()} mrem quarterly limit. NRC requires quarterly monitoring under 10 CFR 20.2106. This must be addressed before the end of the current quarter — do not wait for the annual review.
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
                    {[
                      { label: "Regulation", value: limits.reg },
                      { label: "ALARA investigation level", value: `${limits.alara_inv.toLocaleString()} mrem/yr` },
                      { label: "Required document", value: aboveAct ? "Corrective Action Plan" : aboveInv ? "Dose Review Record" : "Dosimetry Tracking Log" },
                      { label: "Review authority", value: "Radiation Safety Officer" },
                    ].map(r => (
                      <div key={r.label} className="space-y-0.5">
                        <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{r.label}</p>
                        <p className="text-[13px] text-foreground font-medium">{r.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Charts */}
            {computed.filter(e => e.annual > 0).length > 1 && (
              <div className="grid md:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h3 className="font-display font-bold mb-4">Dose by Location (mrem/yr)</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={barData} margin={{ top: 5, right: 10, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                      <XAxis dataKey="name" tick={{ fill: "#b8b8b8", fontSize: 10 }} angle={-20} textAnchor="end" />
                      <YAxis tick={{ fill: "#b8b8b8", fontSize: 10 }} tickFormatter={v => `${v}`} />
                      <Tooltip contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid var(--clr-chart-border)", borderRadius: 8, fontSize: 11 }}
                        formatter={(v: number) => [`${v} mrem/yr`, "Annual Dose"]} />
                      <Bar dataKey="annual" radius={[6, 6, 0, 0]}>
                        {barData.map((d, i) => <Cell key={i} fill={d.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h3 className="font-display font-bold mb-4">Dose Share by Source</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={9} />
                      <Tooltip contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid var(--clr-chart-border)", borderRadius: 8, fontSize: 11 }}
                        formatter={(v: number) => [`${v} mrem/yr`]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* ALARA reduction guidance */}
            {alaraStatus !== "OK" && (
              <div className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display font-bold mb-4">ALARA Dose Reduction Options</h3>
                <div className="grid md:grid-cols-3 gap-4 text-xs">
                  {[
                    { method: "Time reduction", formula: `Target: ${fmtDose(limits.alara_inv)} → reduce work hours by ${(100 - (limits.alara_inv / totalAnnual) * 100).toFixed(0)}%`, icon: "⏱" },
                    { method: "Distance increase", formula: `Dose ∝ 1/r² — doubling distance reduces dose by 75%`, icon: "📏" },
                    { method: "Shielding", formula: `Use Shielding Calculator → target ≤ ${(limits.alara_inv / (computed[0]?.hoursPerWeek ? parseFloat(computed[0]?.hoursPerWeek) * parseFloat(computed[0]?.weeksPerYear || "50") : 1)).toFixed(2)} mrem/hr`, icon: "🛡" },
                  ].map((r, i) => (
                    <div key={i} className="rounded-xl border border-border bg-muted/10 p-4">
                      <div className="text-2xl mb-2">{r.icon}</div>
                      <div className="font-bold text-foreground/80 mb-1">{r.method}</div>
                      <div className="text-muted-foreground">{r.formula}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* 10 CFR 20 Reference */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <h3 className="font-display font-bold mb-4">10 CFR 20 Dose Limits Reference</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left py-2 pr-4">Person Category</th>
                  <th className="text-right pr-4">Annual Limit</th>
                  <th className="text-right pr-4">ALARA Invest.</th>
                  <th className="text-right pr-4">ALARA Action</th>
                  <th className="text-left">CFR Reference</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(LIMITS).map(([key, lim]) => (
                  <tr key={key} className={`border-b border-border/50 ${key === personType ? "bg-rose-500/5" : ""}`}>
                    <td className="py-2 pr-4 font-medium">{lim.label}</td>
                    <td className="text-right pr-4 font-mono">{lim.annual.toLocaleString()} mrem/yr</td>
                    <td className="text-right pr-4 font-mono text-yellow-400">{lim.alara_inv.toLocaleString()} mrem/yr</td>
                    <td className="text-right pr-4 font-mono text-orange-400">{lim.alara_act.toLocaleString()} mrem/yr</td>
                    <td className="text-muted-foreground font-mono text-[13px]">{lim.reg}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Regulatory Notice.</strong> This calculator estimates projected dose from entered parameters.
            Actual occupational dose must be tracked through a licensed dosimetry programme (TLD/OSL/EPD).
            Dose estimates do not replace formal dose records. Annual dose limits shown are Total Effective Dose Equivalent (TEDE).
            Internal dose components (inhalation, ingestion) are not included and must be assessed separately.
          </div>
        </div>

        <CalcLeadCapture hasResult={true} source="alara" />
      </div>
    </div>
    </>
  );
}
