/**
 * Occupational Dose Ledger — 10 CFR 20.1502 / 20.2104 / ALARA Tracking
 *
 * Regulatory basis:
 *   10 CFR 20.1201   — Occupational dose limits (TEDE 5 rem/yr; lens 15 rem/yr;
 *                       extremities/skin 50 rem/yr; shallow dose 50 rem/yr)
 *   10 CFR 20.1502   — Requires individual monitoring (TLD/badge) for workers
 *                       likely to receive ≥ 10% of any annual limit or ≥ 100 mrem
 *                       from declared pregnant worker perspective
 *   10 CFR 20.2104   — Requires use of prior occupational dose records; prior
 *                       5-year total must not exceed 5 × annual limit
 *   OSHA 29 CFR 1910.96 — 1.25 rem/quarter whole-body (applies at non-NRC sites)
 *   10 CFR 835.209   — DOE DAC-hours tracking (≥ 2000 DAC-hrs = 1 ALI)
 *   NRC RG 8.29      — ALARA Action Levels: AL-1 = 10% of limit; AL-2 = 30% of limit
 *   NRC RG 8.34      — Monitoring pregnancies — 0.5 rem/gestational period limit
 *
 * Key dose limits (10 CFR 20.1201):
 *   TEDE (whole body):     5,000 mrem/yr (5 rem/yr)
 *   Lens of eye:          15,000 mrem/yr (15 rem/yr)
 *   Extremities/skin:     50,000 mrem/yr (50 rem/yr)
 *   Shallow dose (skin):  50,000 mrem/yr (50 rem/yr)
 *   Declared pregnant:       500 mrem/gestational period (10 CFR 20.1208)
 *   Minor (< 18 yr):        500 mrem/yr (10 CFR 20.1207)
 *   5-year cumulative:    25,000 mrem / 5 yr (5 × annual limit)
 *
 * ALARA Action Levels (NRC RG 8.29):
 *   AL-1 = 500 mrem/yr TEDE (10% of 5 rem) — enhanced ALARA review
 *   AL-2 = 1,500 mrem/yr TEDE (30% of 5 rem) — formal ALARA investigation
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import {
  Activity, AlertTriangle, CheckCircle2, Plus, Trash2, Copy, User, ChevronDown
} from "lucide-react";

const BASE = import.meta.env.BASE_URL as string;

// ── Dose limits (mrem) ───────────────────────────────────────────────────────
const LIMITS = {
  TEDE:       { annual: 5000,  quarterly: 1250, label: "TEDE (Whole Body)",      cite: "10 CFR 20.1201(a)(1)(i)" },
  LENS:       { annual: 15000, quarterly: 3750, label: "Lens of Eye",             cite: "10 CFR 20.1201(a)(1)(ii)" },
  EXTREMITY:  { annual: 50000, quarterly: 12500,label: "Extremities / Skin",      cite: "10 CFR 20.1201(a)(2)" },
  SHALLOW:    { annual: 50000, quarterly: 12500,label: "Shallow Dose (Skin)",     cite: "10 CFR 20.1201(a)(3)" },
  PREGNANT:   { annual: 500,   quarterly: 125,  label: "Declared Pregnant (gestational)", cite: "10 CFR 20.1208" },
  MINOR:      { annual: 500,   quarterly: 125,  label: "Minor (< 18 yr)",         cite: "10 CFR 20.1207" },
};

// ALARA thresholds for TEDE (NRC RG 8.29)
const ALARA_AL1 = 500;   // mrem/yr — 10% of 5 rem/yr
const ALARA_AL2 = 1500;  // mrem/yr — 30% of 5 rem/yr

type DoseType = keyof typeof LIMITS;
type Quarter = "Q1" | "Q2" | "Q3" | "Q4";
const QUARTERS: Quarter[] = ["Q1", "Q2", "Q3", "Q4"];
const CURRENT_YEAR = new Date().getFullYear();

interface Entry {
  id: string;
  worker: string;
  workerType: "standard" | "pregnant" | "minor";
  year: number;
  doses: Partial<Record<DoseType, Partial<Record<Quarter, string>>>>;
  priorYearDose: string;
  dacHours: string;
}

function emptyEntry(): Entry {
  return {
    id: crypto.randomUUID(),
    worker: "",
    workerType: "standard",
    year: CURRENT_YEAR,
    doses: { TEDE: {}, LENS: {}, EXTREMITY: {}, SHALLOW: {} },
    priorYearDose: "",
    dacHours: "",
  };
}

function calcSummary(entry: Entry) {
  const results: Partial<Record<DoseType, {
    q: Record<Quarter, number>;
    ytd: number;
    limit: number;
    qLimit: number;
    fracLimit: number;
    projected: number;
    alara: "OK" | "AL1" | "AL2" | "EXCEEDED";
    al1: number; al2: number;
  }>> = {};

  const effectiveLimits: DoseType[] = entry.workerType === "pregnant"
    ? ["PREGNANT"]
    : entry.workerType === "minor"
    ? ["MINOR"]
    : ["TEDE", "LENS", "EXTREMITY", "SHALLOW"];

  for (const dtype of effectiveLimits) {
    const limit = LIMITS[dtype];
    const q: Record<Quarter, number> = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
    for (const qtr of QUARTERS) {
      const val = parseFloat(entry.doses[dtype]?.[qtr] ?? "0");
      q[qtr] = isNaN(val) ? 0 : val;
    }
    const ytd = q.Q1 + q.Q2 + q.Q3 + q.Q4;
    const activeQs = QUARTERS.filter(qt => parseFloat(entry.doses[dtype]?.[qt] ?? "") > 0 || entry.doses[dtype]?.[qt] === "0").length || 1;
    const projected = (ytd / activeQs) * 4;

    let alara: "OK" | "AL1" | "AL2" | "EXCEEDED" = "OK";
    if (dtype === "TEDE" || dtype === "PREGNANT" || dtype === "MINOR") {
      if (ytd >= limit.annual) alara = "EXCEEDED";
      else if (ytd >= ALARA_AL2 && (dtype === "TEDE")) alara = "AL2";
      else if (ytd >= ALARA_AL1 && (dtype === "TEDE")) alara = "AL1";
    } else {
      if (ytd >= limit.annual) alara = "EXCEEDED";
    }

    results[dtype] = { q, ytd, limit: limit.annual, qLimit: limit.quarterly, fracLimit: ytd / limit.annual, projected, alara, al1: ALARA_AL1, al2: ALARA_AL2 };
  }

  const priorDose = parseFloat(entry.priorYearDose || "0") || 0;
  const dacHrs = parseFloat(entry.dacHours || "0") || 0;
  const tedeSummary = results["TEDE"] ?? results["PREGNANT"] ?? results["MINOR"];
  const fiveYrTotal = priorDose + (tedeSummary?.ytd ?? 0);

  return { results, priorDose, dacHrs, fiveYrTotal, tedeSummary };
}

const ALARA_COLORS = {
  OK:       "text-emerald-400",
  AL1:      "text-yellow-400",
  AL2:      "text-orange-400",
  EXCEEDED: "text-red-400",
};
const ALARA_LABELS = {
  OK:       "ALARA OK",
  AL1:      "AL-1 — Enhanced ALARA Review",
  AL2:      "AL-2 — ALARA Investigation Required",
  EXCEEDED: "LIMIT EXCEEDED — Stop Work",
};

export default function OccupationalDoseLedger() {
  const [entries, setEntries] = useState<Entry[]>([emptyEntry()]);
  const [activeId, setActiveId] = useState<string>(entries[0].id);
  const [copied, setCopied] = useState(false);

  const active = entries.find(e => e.id === activeId) ?? entries[0];
  const summary = useMemo(() => calcSummary(active), [active]);

  function update(patch: Partial<Entry>) {
    setEntries(prev => prev.map(e => e.id === activeId ? { ...e, ...patch } : e));
  }

  function setDose(dtype: DoseType, qtr: Quarter, val: string) {
    update({
      doses: {
        ...active.doses,
        [dtype]: { ...(active.doses[dtype] ?? {}), [qtr]: val },
      },
    });
    trackCalcUse("occupational-dose-ledger");
  }

  function addWorker() {
    const ne = emptyEntry();
    setEntries(prev => [...prev, ne]);
    setActiveId(ne.id);
  }

  function removeWorker(id: string) {
    setEntries(prev => {
      const next = prev.filter(e => e.id !== id);
      if (next.length === 0) return [emptyEntry()];
      if (activeId === id) setActiveId(next[0].id);
      return next;
    });
  }

  function copyCitation() {
    const { results, priorDose, dacHrs, fiveYrTotal, tedeSummary } = summary;
    const lines = [
      `OCCUPATIONAL DOSE LEDGER — 10 CFR 20.1502 / 20.2104 — ${new Date().toISOString().slice(0,10)}`,
      `Worker: ${active.worker || "Unnamed"} | Type: ${active.workerType} | Year: ${active.year}`,
      `Prior Year Dose on File: ${priorDose} mrem | 5-Year Cumulative: ${fiveYrTotal.toFixed(0)} mrem`,
      `5-Year Limit (10 CFR 20.2104): 25,000 mrem | Status: ${fiveYrTotal >= 25000 ? "EXCEEDED" : "OK"}`,
      `DAC-Hours: ${dacHrs} (limit 2,000 DAC-hr/yr per 10 CFR 835.209)`,
      `---`,
      ...Object.entries(results).map(([dtype, r]) => {
        if (!r) return "";
        const limit = LIMITS[dtype as DoseType];
        return `${limit.label}: YTD ${r.ytd.toFixed(1)} mrem (${(r.fracLimit*100).toFixed(1)}% of ${r.limit} mrem limit) | Q1:${r.q.Q1} Q2:${r.q.Q2} Q3:${r.q.Q3} Q4:${r.q.Q4} | ${ALARA_LABELS[r.alara]} | ${limit.cite}`;
      }),
      `---`,
      `ALARA Ref: NRC RG 8.29 — AL-1 = 500 mrem/yr (10%), AL-2 = 1,500 mrem/yr (30%)`,
      `Generated by Kojie Tools — kojie.works`,
    ];
    navigator.clipboard.writeText(lines.join("\n")).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const summaryEntries = Object.entries(summary.results);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Occupational Dose Ledger — 10 CFR 20.1502 / 20.2104 ALARA Tracking"
        description="TLD/badge quarterly dose tracking per 10 CFR 20.1502. Computes YTD dose, fraction of annual limit, ALARA Action Level tiers (NRC RG 8.29), projected annual dose, and 5-year cumulative dose per 10 CFR 20.2104."
        canonical={`${PLATFORM_URL}${BASE}occupational-dose-ledger`}
      />
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-widest">
            <Activity className="w-3.5 h-3.5 text-primary" />
            10 CFR 20.1502 · 20.1201 · 20.2104 · NRC RG 8.29 · NUCLEAR
          </div>
          <h1 className="text-2xl font-display font-bold">Occupational Dose Ledger</h1>
          <p className="text-sm text-muted-foreground font-mono leading-relaxed">
            TLD/badge quarterly dose tracking — TEDE, lens, extremity, shallow dose.
            ALARA Action Level tier (NRC RG 8.29), 5-year cumulative per 10 CFR 20.2104, DAC-hours log.
          </p>
        </div>

        {/* Worker tabs */}
        <div className="rounded-xl border border-border/50 bg-card p-3 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest">Workers / Badges</p>
            <button onClick={addWorker} className="flex items-center gap-1 text-[13px] font-mono text-primary hover:text-primary/80 transition-colors">
              <Plus className="w-3.5 h-3.5" /> Add Worker
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {entries.map(e => (
              <div key={e.id} className="flex items-center gap-1">
                <button
                  onClick={() => setActiveId(e.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-mono transition-colors ${e.id === activeId ? "bg-primary text-primary-foreground font-bold" : "bg-muted/30 text-muted-foreground hover:bg-muted/60"}`}
                >
                  <User className="w-3 h-3" />
                  {e.worker || `Worker ${entries.indexOf(e) + 1}`}
                </button>
                {entries.length > 1 && <button onClick={() => removeWorker(e.id)} className="text-muted-foreground/40 hover:text-red-400 transition-colors"><Trash2 className="w-3 h-3" /></button>}
              </div>
            ))}
          </div>
        </div>

        {/* Worker details */}
        <div className="rounded-xl border border-border/50 bg-card p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2">
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Worker Name / Badge ID</label>
              <input className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="e.g. J. Collins — HP-042" value={active.worker} onChange={e => update({ worker: e.target.value })} />
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Worker Type</label>
              <select className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" value={active.workerType} onChange={e => update({ workerType: e.target.value as Entry["workerType"] })}>
                <option value="standard">Standard Adult</option>
                <option value="pregnant">Declared Pregnant</option>
                <option value="minor">Minor (&lt;18 yr)</option>
              </select>
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Monitoring Year</label>
              <input type="number" className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" value={active.year} onChange={e => update({ year: parseInt(e.target.value) || CURRENT_YEAR })} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Prior Year Dose on File (mrem) — 10 CFR 20.2104</label>
              <input type="number" className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="0" value={active.priorYearDose} onChange={e => update({ priorYearDose: e.target.value })} />
              <p className="text-[13px] text-muted-foreground/50 mt-1 font-mono">Last 4 year total (for 5-yr cumulative check)</p>
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">DAC-Hours YTD — 10 CFR 835.209</label>
              <input type="number" className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="0" value={active.dacHours} onChange={e => update({ dacHours: e.target.value })} />
              <p className="text-[13px] text-muted-foreground/50 mt-1 font-mono">Limit: 2,000 DAC-hr/yr = 1 ALI</p>
            </div>
          </div>
        </div>

        {/* Quarterly dose input */}
        <div className="rounded-xl border border-border/50 bg-card p-4 space-y-4">
          <p className="text-xs font-bold font-mono text-muted-foreground uppercase tracking-widest">Quarterly TLD / Badge Readings (mrem)</p>
          {(active.workerType === "pregnant" ? ["PREGNANT"] : active.workerType === "minor" ? ["MINOR"] : ["TEDE", "LENS", "EXTREMITY", "SHALLOW"]).map(dtype => {
            const limit = LIMITS[dtype as DoseType];
            return (
              <div key={dtype} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-foreground">{limit.label}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/60">{limit.cite} · Annual limit: {limit.annual.toLocaleString()} mrem · Quarterly: {limit.quarterly.toLocaleString()} mrem</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {QUARTERS.map(qtr => (
                    <div key={qtr}>
                      <label className="text-[13px] font-mono text-muted-foreground uppercase block mb-1">{qtr}</label>
                      <input
                        type="number"
                        min="0"
                        className="w-full bg-background border border-border/50 rounded px-2 py-1.5 text-sm font-mono focus:outline-none focus:border-primary/50"
                        placeholder="0"
                        value={active.doses[dtype as DoseType]?.[qtr] ?? ""}
                        onChange={e => setDose(dtype as DoseType, qtr, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Results */}
        {summaryEntries.length > 0 && (
          <div className="space-y-3">
            {summaryEntries.map(([dtype, r]) => {
              if (!r) return null;
              const limit = LIMITS[dtype as DoseType];
              const pct = Math.min(r.fracLimit * 100, 100);
              const barColor = r.alara === "EXCEEDED" ? "bg-red-500" : r.alara === "AL2" ? "bg-orange-500" : r.alara === "AL1" ? "bg-yellow-500" : "bg-emerald-500";
              return (
                <div key={dtype} className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold font-mono text-foreground">{limit.label}</p>
                      <p className="text-[13px] font-mono text-muted-foreground/60">{limit.cite}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold font-display text-foreground">{r.ytd.toFixed(1)} <span className="text-sm font-normal text-muted-foreground">mrem YTD</span></p>
                      <p className={`text-[13px] font-mono font-bold ${ALARA_COLORS[r.alara]}`}>{ALARA_LABELS[r.alara]}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[13px] font-mono text-muted-foreground">
                      <span>0</span>
                      {dtype === "TEDE" && <span className="text-yellow-400">AL-1 {ALARA_AL1} mrem</span>}
                      {dtype === "TEDE" && <span className="text-orange-400">AL-2 {ALARA_AL2} mrem</span>}
                      <span className="text-red-400">Limit {r.limit.toLocaleString()} mrem</span>
                    </div>
                    <div className="h-3 bg-muted/30 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[13px] font-mono text-muted-foreground text-right">{pct.toFixed(1)}% of annual limit | Projected annual: <span className="font-bold text-foreground">{r.projected.toFixed(0)} mrem</span></p>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {QUARTERS.map(qtr => {
                      const qval = r.q[qtr];
                      const qpct = r.qLimit > 0 ? Math.min(qval / r.qLimit * 100, 100) : 0;
                      return (
                        <div key={qtr} className={`rounded p-1.5 text-center ${qval > r.qLimit ? "bg-red-500/20 border border-red-500/30" : "bg-muted/20"}`}>
                          <p className="text-[13px] font-mono text-muted-foreground">{qtr}</p>
                          <p className="text-xs font-bold font-mono text-foreground">{qval.toFixed(0)}</p>
                          <p className="text-[13px] font-mono text-muted-foreground/50">{qpct.toFixed(0)}% of Qlimit</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* 5-year cumulative */}
            <div className={`rounded-xl border p-4 space-y-2 ${summary.fiveYrTotal >= 25000 ? "border-red-500/40 bg-red-500/10" : "border-border/50 bg-card"}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold font-mono text-foreground">5-Year Cumulative Dose — 10 CFR 20.2104</p>
                  <p className="text-[13px] font-mono text-muted-foreground/60">Prior 4-year dose + current YTD TEDE · Limit: 25,000 mrem over any 5-year period</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold font-display text-foreground">{summary.fiveYrTotal.toFixed(0)} <span className="text-sm font-normal text-muted-foreground">mrem</span></p>
                  <p className={`text-[13px] font-mono font-bold ${summary.fiveYrTotal >= 25000 ? "text-red-400" : summary.fiveYrTotal >= 15000 ? "text-yellow-400" : "text-emerald-400"}`}>
                    {summary.fiveYrTotal >= 25000 ? "EXCEEDED — STOP WORK — NRC REVIEW REQUIRED" : `${((summary.fiveYrTotal / 25000) * 100).toFixed(1)}% of 5-yr limit`}
                  </p>
                </div>
              </div>
              {summary.dacHrs > 0 && (
                <div className={`rounded p-2 text-xs font-mono ${summary.dacHrs >= 2000 ? "bg-red-500/10 text-red-400" : summary.dacHrs >= 1000 ? "bg-yellow-500/10 text-yellow-400" : "bg-muted/20 text-muted-foreground"}`}>
                  DAC-Hours: {summary.dacHrs} / 2,000 DAC-hr/yr limit (10 CFR 835.209) — {summary.dacHrs >= 2000 ? "1 ALI REACHED — bioassay required" : `${((summary.dacHrs / 2000) * 100).toFixed(0)}% of 1 ALI`}
                </div>
              )}
              <div className="flex justify-end">
                <button onClick={copyCitation} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[13px] font-mono font-bold hover:bg-primary/20 transition-colors">
                  <Copy className="w-3.5 h-3.5" /> {copied ? "Copied!" : "Copy Dose Record"}
                </button>
              </div>
            </div>

            {/* ALARA legend */}
            <div className="rounded-xl border border-border/30 bg-card/50 p-3">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2">NRC RG 8.29 ALARA Action Levels (TEDE)</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: "ALARA OK", range: "< 500 mrem/yr", color: "text-emerald-400", bg: "bg-emerald-500/10" },
                  { label: "AL-1", range: "500–1,499 mrem/yr", color: "text-yellow-400", bg: "bg-yellow-500/10", action: "Enhanced ALARA review — supervisor notification" },
                  { label: "AL-2", range: "1,500–4,999 mrem/yr", color: "text-orange-400", bg: "bg-orange-500/10", action: "Formal ALARA investigation — RSO involvement" },
                  { label: "LIMIT", range: "≥ 5,000 mrem/yr", color: "text-red-400", bg: "bg-red-500/10", action: "Stop work immediately — NRC notification may be required" },
                ].map(al => (
                  <div key={al.label} className={`rounded p-2 ${al.bg}`}>
                    <p className={`text-[13px] font-bold font-mono ${al.color}`}>{al.label}</p>
                    <p className="text-[13px] font-mono text-muted-foreground">{al.range}</p>
                    {al.action && <p className="text-[13px] font-mono text-muted-foreground/60 mt-0.5">{al.action}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <CalcLeadCapture hasResult={true} source="occupational-dose-ledger" />

        {/* Cross-links */}
        <div className="rounded-xl border border-border/30 bg-card/50 p-4">
          <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-3">Pair with:</p>
          <div className="flex flex-wrap gap-2">
            {[
              { href: `${BASE}alara-calculator`, label: "ALARA Dose Estimator" },
              { href: `${BASE}air-sample-calculator`, label: "Air Sample Calculator (DAC-hrs)" },
              { href: `${BASE}respiratory-protection-advisor`, label: "Respiratory Protection Advisor" },
              { href: `${BASE}dose-rate-stay-time`, label: "Dose Rate & Stay Time" },
              { href: `${BASE}dac-calculator`, label: "DAC Calculator" },
            ].map(l => (
              <a key={l.href} href={l.href} className="px-2 py-1 rounded bg-muted/30 text-[13px] font-mono text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors">
                {l.label} →
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
