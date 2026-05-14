/**
 * Multi-Work Package EVM Dashboard
 *
 * Solves what a single-point EVM calculator cannot:
 * — Multiple cost accounts / work packages rolling up to project total
 * — All four ANSI/EIA-748 EAC methods compared side-by-side
 * — Completion date forecast from current SPI
 * — TCPI per work package AND at project level
 * — CPR-format printable performance report
 *
 * The daily tool for project controls engineers on D&D contracts.
 * Currently done in Excel at most sites — no structured web tool exists.
 *
 * EAC Methods (ANSI/EIA-748):
 *  M1: EAC = AC + Bottom-Up ETC          (re-estimate remaining work)
 *  M2: EAC = BAC / CPI                   (current efficiency continues)
 *  M3: EAC = AC + (BAC − EV)             (remaining at original plan rate)
 *  M4: EAC = AC + (BAC − EV) / (CPI×SPI) (composite: cost+schedule pressure)
 *
 * Refs: ANSI/EIA-748-D; DOE Order 413.3B; PMI PMBOK 7th Ed.
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import {
  TrendingUp, TrendingDown, Minus, AlertTriangle, CheckCircle2,
  Plus, Trash2, Printer, Info, BarChart3,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

// ── Formatting ────────────────────────────────────────────────────────────────
const $  = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
const $k = (v: number) => {
  if (Math.abs(v) >= 1e6) return `$${(v/1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e3) return `$${(v/1e3).toFixed(0)}K`;
  return $(v);
};
const pct  = (v: number) => (v * 100).toFixed(1) + "%";
const idx  = (v: number) => v.toFixed(3);
const days = (d: number) => d === 1 ? "1 day" : `${Math.round(d)} days`;

function health(v: number, gtGood: boolean): "good" | "warn" | "bad" {
  if (gtGood) return v >= 1.05 ? "good" : v >= 0.90 ? "warn" : "bad";
  return v <= 0.95 ? "good" : v <= 1.10 ? "warn" : "bad";
}
const HC = {
  good: { text: "text-primary",      icon: CheckCircle2,  bg: "bg-primary/10"      },
  warn: { text: "text-yellow-400",   icon: Minus,         bg: "bg-yellow-400/10"   },
  bad:  { text: "text-red-400",      icon: AlertTriangle, bg: "bg-red-400/10"      },
};

// ── Types ─────────────────────────────────────────────────────────────────────
interface WorkPackage {
  id: number;
  name: string;
  bac: string;
  pv: string;
  ev: string;
  ac: string;
  btcEtc: string;   // Bottom-up ETC for M1
}

let _id = 1;
const newWP = (name = ""): WorkPackage => ({
  id: _id++, name, bac: "", pv: "", ev: "", ac: "", btcEtc: "",
});

function n(v: string) { return parseFloat(v.replace(/,/g, "")) || 0; }

function calcWP(wp: WorkPackage) {
  const bac  = n(wp.bac);
  const pv   = n(wp.pv);
  const ev   = n(wp.ev);
  const ac   = n(wp.ac);
  const btc  = n(wp.btcEtc);

  const ready = bac > 0 && (pv > 0 || ev > 0 || ac > 0);

  const sv   = ev - pv;
  const cv   = ev - ac;
  const spi  = pv > 0 ? ev / pv : 0;
  const cpi  = ac > 0 ? ev / ac : 0;

  // Four EAC methods
  const m1   = btc > 0 ? ac + btc : 0;          // Bottom-up ETC
  const m2   = cpi > 0 ? bac / cpi : 0;         // CPI continues
  const m3   = bac - ev + ac;                    // Remaining at plan
  const m4   = (cpi > 0 && spi > 0) ? ac + (bac - ev) / (cpi * spi) : 0;  // Composite

  const eac  = m2 > 0 ? m2 : m3;                // Primary EAC for summary
  const etc  = eac - ac;
  const vac  = bac - eac;
  const tcpi = (bac - ac) > 0 ? (bac - ev) / (bac - ac) : 0;
  const pctComplete = bac > 0 ? ev / bac : 0;

  return { bac, pv, ev, ac, btc, sv, cv, spi, cpi, m1, m2, m3, m4, eac, etc, vac, tcpi, pctComplete, ready };
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function EVMDashboard() {

  useEffect(() => { trackCalcUse("evm-dashboard"); }, []);

  // ─ Project Header ─
  const [projectName,  setProjectName]  = useState("");
  const [contractNo,   setContractNo]   = useState("");
  const [reportPeriod, setReportPeriod] = useState("");
  const [pm,           setPm]           = useState("");
  const [pco,          setPco]          = useState("");
  const [startDate,    setStartDate]    = useState("");
  const [baselineEnd,  setBaselineEnd]  = useState("");
  const [showInfo,     setShowInfo]     = useState(false);

  // ─ Work Packages ─
  const [wps, setWps] = useState<WorkPackage[]>([
    newWP("Work Package 1"),
    newWP("Work Package 2"),
  ]);
  const updateWP = (id: number, patch: Partial<WorkPackage>) =>
    setWps(prev => prev.map(w => w.id === id ? { ...w, ...patch } : w));
  const removeWP = (id: number) => setWps(prev => prev.filter(w => w.id !== id));

  // ─ Completion date options ─
  const [useSchedule, setUseSchedule] = useState(false);

  // ── Computed ──────────────────────────────────────────────────────────────
  const results = useMemo(() => wps.map(wp => ({ ...wp, calc: calcWP(wp) })), [wps]);

  const rollup = useMemo(() => {
    const bac = results.reduce((s, r) => s + r.calc.bac, 0);
    const pv  = results.reduce((s, r) => s + r.calc.pv,  0);
    const ev  = results.reduce((s, r) => s + r.calc.ev,  0);
    const ac  = results.reduce((s, r) => s + r.calc.ac,  0);
    const btc = results.reduce((s, r) => s + r.calc.btc, 0);

    const sv  = ev - pv;
    const cv  = ev - ac;
    const spi = pv > 0 ? ev / pv : 0;
    const cpi = ac > 0 ? ev / ac : 0;

    const m1  = btc > 0 ? ac + btc : 0;
    const m2  = cpi > 0 ? bac / cpi : 0;
    const m3  = bac - ev + ac;
    const m4  = (cpi > 0 && spi > 0) ? ac + (bac - ev) / (cpi * spi) : 0;

    const tcpi = (bac - ac) > 0 ? (bac - ev) / (bac - ac) : 0;
    const pctComplete = bac > 0 ? ev / bac : 0;

    // Completion date forecast
    let forecastEnd = "";
    let slipDays = 0;
    if (useSchedule && startDate && baselineEnd && spi > 0) {
      const start = new Date(startDate).getTime();
      const end   = new Date(baselineEnd).getTime();
      const totalDaysPlanned = (end - start) / 86400000;
      const daysElapsed = (Date.now() - start) / 86400000;
      const pctTimeElapsed = totalDaysPlanned > 0 ? daysElapsed / totalDaysPlanned : 0;
      const pctSchedule = pv > 0 ? pv / bac : pctTimeElapsed;
      const remainingWork = 1 - pctComplete;
      const remainingDays = spi > 0 ? (remainingWork / spi) * (totalDaysPlanned * (1 - pctSchedule) / Math.max(1 - pctComplete, 0.001)) : totalDaysPlanned;
      const forecastDate = new Date(Date.now() + remainingDays * 86400000);
      forecastEnd = forecastDate.toLocaleDateString("en-US");
      slipDays = (forecastDate.getTime() - new Date(baselineEnd).getTime()) / 86400000;
    }

    return { bac, pv, ev, ac, sv, cv, spi, cpi, m1, m2, m3, m4, tcpi, pctComplete, forecastEnd, slipDays };
  }, [results, useSchedule, startDate, baselineEnd]);

  const hasResults = results.some(r => r.calc.ready);
  const projectHealth = rollup.cpi >= 1.0 && rollup.spi >= 1.0 ? "good"
    : rollup.cpi >= 0.90 && rollup.spi >= 0.90 ? "warn" : "bad";

  const fieldCls = "w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40";
  const labelCls = "text-[13px] font-mono text-muted-foreground uppercase tracking-wider";

  function IndexBadge({ v, gtGood, label }: { v: number; gtGood: boolean; label: string }) {
    const h = health(v, gtGood);
    const { text } = HC[h];
    return (
      <div className="text-center">
        <p className="text-[13px] font-mono text-muted-foreground uppercase">{label}</p>
        <p className={`text-xl font-display font-bold ${text}`}>{v > 0 ? idx(v) : "—"}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Multi-Work Package EVM Dashboard — Project Controls | Kojie"
        description="Roll up multiple cost accounts to project total. All four ANSI/EIA-748 EAC methods compared. Completion date forecast from SPI. CPR-format printable performance report."
        keywords="EVM dashboard project controls, multi work package earned value, EAC methods comparison, ANSI EIA 748 EVM, nuclear decommissioning project controls, DOE 413.3B EVM, CPR CFSR format"
        canonical={`${PLATFORM_URL}/evm-dashboard`}
        jsonLd={[{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Multi-Work Package EVM Dashboard",
          "applicationCategory": "BusinessApplication",
          "applicationSubCategory": "Project Controls / Engineering",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "Multi-WP EVM rollup, all 4 EAC methods, completion forecast, CPR-format report.",
          "url": "https://kojie.works/kojie-tools/evm-dashboard",
          "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
        }]}
      />

      <div className="max-w-6xl mx-auto space-y-6">

        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <BarChart3 className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">
            Multi-Work Package EVM Dashboard
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            Multiple cost accounts rolling up to project total — all four ANSI/EIA-748 EAC methods
            compared side-by-side, SPI-based completion forecast, and a CPR-format printable
            performance report. Built for D&D project controls.
          </p>
          <button onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary">
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} EVM formula reference
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-2 max-w-3xl leading-relaxed">
              <p><strong className="text-foreground">SPI</strong> = EV/PV — Schedule Performance Index. SPI &lt; 1.0 = behind schedule.</p>
              <p><strong className="text-foreground">CPI</strong> = EV/AC — Cost Performance Index. CPI &lt; 1.0 = over budget. The most stable EVM predictor.</p>
              <p><strong className="text-foreground">EAC Method 1</strong> = AC + Bottom-Up ETC — Best when original estimate is no longer valid. Requires re-estimating remaining work.</p>
              <p><strong className="text-foreground">EAC Method 2</strong> = BAC/CPI — Best when current CPI is expected to continue. Industry default for troubled projects.</p>
              <p><strong className="text-foreground">EAC Method 3</strong> = AC + (BAC−EV) — Best when past variances are atypical and future work will proceed at plan rate.</p>
              <p><strong className="text-foreground">EAC Method 4</strong> = AC + (BAC−EV)/(CPI×SPI) — Composite index. Best for behind-schedule projects where schedule pressure drives cost.</p>
              <p><strong className="text-foreground">TCPI</strong> = (BAC−EV)/(BAC−AC) — Efficiency required for remaining work to hit BAC. TCPI &gt; 1.15 is generally considered unachievable.</p>
            </div>
          )}
        </div>

        {/* ── Project Header ────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Project Information</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className={labelCls}>Project Name</label>
              <input value={projectName} onChange={e => setProjectName(e.target.value)}
                placeholder="e.g. X-326 Process Building D&D" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Contract / Task Order No.</label>
              <input value={contractNo} onChange={e => setContractNo(e.target.value)}
                placeholder="DE-AC30-00CC40442" className={fieldCls} />
            </div>
          </div>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Reporting Period</label>
              <input value={reportPeriod} onChange={e => setReportPeriod(e.target.value)}
                placeholder="Apr 2026" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Project Manager</label>
              <input value={pm} onChange={e => setPm(e.target.value)} placeholder="Name" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Project Controls Officer</label>
              <input value={pco} onChange={e => setPco(e.target.value)} placeholder="Name" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Schedule Option</label>
              <label className="flex items-center gap-2 mt-2 text-sm cursor-pointer">
                <input type="checkbox" checked={useSchedule} onChange={e => setUseSchedule(e.target.checked)} className="accent-primary" />
                <span className="text-muted-foreground">Enable completion date forecast</span>
              </label>
            </div>
          </div>
          {useSchedule && (
            <div className="grid sm:grid-cols-2 gap-3 pt-1 border-t border-border">
              <div className="space-y-1">
                <label className={labelCls}>Project Start Date (Baseline)</label>
                <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className={fieldCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Baseline Completion Date</label>
                <input type="date" value={baselineEnd} onChange={e => setBaselineEnd(e.target.value)} className={fieldCls} />
              </div>
            </div>
          )}
        </div>

        {/* ── Work Packages ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">Cost Accounts / Work Packages</h2>
              <p className="text-[13px] text-muted-foreground mt-0.5">Enter BAC, PV, EV, and AC for each work package. Metrics auto-compute. Rollup to project total is instantaneous.</p>
            </div>
            {wps.length < 20 && (
              <button onClick={() => setWps(p => [...p, newWP(`Work Package ${p.length + 1}`)])}
                className="flex items-center gap-1 text-xs text-primary border border-primary/30 px-2.5 py-1.5 rounded-lg hover:bg-primary/10">
                <Plus className="w-3.5 h-3.5" /> Add Work Package
              </button>
            )}
          </div>

          {results.map((r, idx_) => {
            const c = r.calc;
            const h_cpi = c.cpi > 0 ? health(c.cpi, true) : "warn";
            const h_spi = c.spi > 0 ? health(c.spi, true) : "warn";
            return (
              <div key={r.id} className="border border-border/60 rounded-xl overflow-hidden">
                {/* Input row */}
                <div className="p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-mono text-primary uppercase tracking-widest w-4">{idx_ + 1}</span>
                    <input value={r.name} onChange={e => updateWP(r.id, { name: e.target.value })}
                      placeholder="Work package name / WBS element"
                      className="flex-1 bg-transparent border-b border-border pb-0.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none" />
                    {wps.length > 1 && (
                      <button onClick={() => removeWP(r.id)} className="text-muted-foreground hover:text-destructive ml-2"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {([
                      ["BAC — Budget at Completion ($)", "bac", r.bac],
                      ["PV — Planned Value ($)",         "pv",  r.pv ],
                      ["EV — Earned Value ($)",          "ev",  r.ev ],
                      ["AC — Actual Cost ($)",           "ac",  r.ac ],
                      ["Bottom-Up ETC ($) — for M1",    "btcEtc", r.btcEtc],
                    ] as [string, keyof WorkPackage, string][]).map(([label, key, val]) => (
                      <div key={key} className="space-y-1">
                        <label className={labelCls}>{label}</label>
                        <input type="text" value={val}
                          onChange={e => updateWP(r.id, { [key]: e.target.value })}
                          placeholder="0" className={fieldCls} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Computed results row */}
                {c.ready && (
                  <div className="bg-muted/10 border-t border-border px-4 py-3 grid grid-cols-3 sm:grid-cols-7 gap-3 text-xs">
                    <div>
                      <p className="text-[13px] text-muted-foreground uppercase font-mono">% Complete</p>
                      <p className="font-bold text-foreground">{pct(c.pctComplete)}</p>
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground uppercase font-mono">SV</p>
                      <p className={`font-bold ${c.sv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(c.sv)}</p>
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground uppercase font-mono">CV</p>
                      <p className={`font-bold ${c.cv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(c.cv)}</p>
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground uppercase font-mono">SPI</p>
                      <p className={`font-bold ${HC[h_spi].text}`}>{c.spi > 0 ? idx(c.spi) : "—"}</p>
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground uppercase font-mono">CPI</p>
                      <p className={`font-bold ${HC[h_cpi].text}`}>{c.cpi > 0 ? idx(c.cpi) : "—"}</p>
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground uppercase font-mono">EAC (M2)</p>
                      <p className={`font-bold ${c.vac < 0 ? "text-red-400" : "text-foreground"}`}>{c.m2 > 0 ? $k(c.m2) : "—"}</p>
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground uppercase font-mono">TCPI</p>
                      <p className={`font-bold ${c.tcpi > 1.15 ? "text-red-400" : c.tcpi > 1.0 ? "text-yellow-400" : "text-primary"}`}>
                        {c.tcpi > 0 ? idx(c.tcpi) : "—"}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── PROJECT ROLLUP ─────────────────────────────────────────────────── */}
        {hasResults && (
          <>
            <div className={`rounded-2xl border p-5 space-y-5 ${HC[projectHealth].bg} border-${projectHealth === "good" ? "primary" : projectHealth === "warn" ? "yellow-400" : "red-400"}/20`}>
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-lg font-display font-bold text-foreground">Project-Level Performance</h2>
                <div className={`flex items-center gap-1.5 text-sm font-bold ${HC[projectHealth].text}`}>
                  {projectHealth === "good" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  {projectHealth === "good" ? "Cost & Schedule On Track" : projectHealth === "warn" ? "Caution — Performance Degrading" : "At Risk — Recovery Action Required"}
                </div>
              </div>

              {/* BAC / PV / EV / AC summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "BAC — Budget at Completion", value: $k(rollup.bac), sub: "Total authorized budget" },
                  { label: "PV — Planned Value",         value: $k(rollup.pv),  sub: `${pct(rollup.bac > 0 ? rollup.pv/rollup.bac : 0)} of BAC scheduled` },
                  { label: "EV — Earned Value",          value: $k(rollup.ev),  sub: `${pct(rollup.pctComplete)} % work complete` },
                  { label: "AC — Actual Cost",           value: $k(rollup.ac),  sub: `CV: ${$k(rollup.cv)}` },
                ].map(c => (
                  <div key={c.label} className="bg-muted/20 rounded-xl px-4 py-3">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">{c.label}</p>
                    <p className="text-2xl font-display font-bold text-foreground">{c.value}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{c.sub}</p>
                  </div>
                ))}
              </div>

              {/* Index row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-muted/10 rounded-xl px-4 py-4">
                <IndexBadge v={rollup.spi} gtGood={true}  label="SPI — Schedule" />
                <IndexBadge v={rollup.cpi} gtGood={true}  label="CPI — Cost" />
                <IndexBadge v={rollup.tcpi} gtGood={false} label="TCPI — To-Complete" />
                <div className="text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase">SV / CV</p>
                  <p className={`text-base font-display font-bold ${rollup.sv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(rollup.sv)}</p>
                  <p className={`text-base font-display font-bold ${rollup.cv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(rollup.cv)}</p>
                </div>
              </div>

              {/* TCPI warning */}
              {rollup.tcpi > 1.15 && (
                <div className="flex items-start gap-2.5 bg-red-400/10 border border-red-400/30 rounded-xl px-4 py-3 text-xs">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-red-400 font-bold">TCPI {idx(rollup.tcpi)} — Recovery Mathematically Unlikely</p>
                    <p className="text-muted-foreground mt-0.5">TCPI &gt; 1.15 is considered unachievable under standard industry guidance. The project requires re-baselining or additional funding authorization. Notify contracting officer.</p>
                  </div>
                </div>
              )}

              {/* Completion forecast */}
              {useSchedule && rollup.forecastEnd && (
                <div className={`flex items-center justify-between flex-wrap gap-3 bg-muted/20 rounded-xl px-4 py-3 ${rollup.slipDays > 0 ? "border border-yellow-400/20" : ""}`}>
                  <div>
                    <p className={labelCls}>SPI-Based Completion Forecast</p>
                    <p className={`text-xl font-display font-bold mt-0.5 ${rollup.slipDays > 0 ? "text-yellow-400" : "text-primary"}`}>{rollup.forecastEnd}</p>
                  </div>
                  <div className="text-right">
                    <p className={labelCls}>Schedule Slip vs. Baseline</p>
                    <p className={`text-xl font-display font-bold ${rollup.slipDays > 0 ? "text-yellow-400" : "text-primary"}`}>
                      {rollup.slipDays > 0 ? `+${days(rollup.slipDays)} late` : rollup.slipDays < 0 ? `${days(-rollup.slipDays)} early` : "On schedule"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={labelCls}>Baseline Completion</p>
                    <p className="text-sm text-muted-foreground">{new Date(baselineEnd).toLocaleDateString("en-US")}</p>
                  </div>
                </div>
              )}
            </div>

            {/* ── ALL 4 EAC METHODS ──────────────────────────────────────────── */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-foreground">EAC Comparison — All Four ANSI/EIA-748 Methods</h2>
                <p className="text-[13px] text-muted-foreground mt-0.5">Compare all EAC methodologies. Project controls judgment determines which method best represents remaining risk.</p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    method: "Method 1",
                    label: "Bottom-Up ETC",
                    formula: "AC + Re-Estimated ETC",
                    value: rollup.m1 > 0 ? $k(rollup.m1) : "—",
                    raw: rollup.m1,
                    when: "Use when: original estimate is fundamentally flawed. Requires re-estimating all remaining work packages.",
                  },
                  {
                    method: "Method 2",
                    label: "CPI Continues",
                    formula: "BAC ÷ CPI",
                    value: rollup.m2 > 0 ? $k(rollup.m2) : "—",
                    raw: rollup.m2,
                    when: "Use when: current CPI trend is expected to persist. Industry default for troubled projects. Statistically most accurate on projects > 20% complete.",
                  },
                  {
                    method: "Method 3",
                    label: "Remaining at Plan",
                    formula: "AC + (BAC − EV)",
                    value: $k(rollup.m3),
                    raw: rollup.m3,
                    when: "Use when: past variances were atypical (one-time events) and future work will proceed per baseline estimate.",
                  },
                  {
                    method: "Method 4",
                    label: "Composite CPI×SPI",
                    formula: "AC + (BAC−EV) ÷ (CPI×SPI)",
                    value: rollup.m4 > 0 ? $k(rollup.m4) : "—",
                    raw: rollup.m4,
                    when: "Use when: behind schedule AND over budget. Schedule pressure is driving cost overruns. Best for recovery scenarios.",
                  },
                ].map(m => {
                  const over = m.raw > 0 && m.raw > rollup.bac;
                  return (
                    <div key={m.method} className={`border rounded-xl p-4 space-y-2 ${over ? "border-red-400/30 bg-red-400/5" : "border-border bg-muted/10"}`}>
                      <div>
                        <p className="text-[13px] font-mono text-primary uppercase tracking-wider">{m.method}</p>
                        <p className="text-xs font-bold text-foreground">{m.label}</p>
                        <p className="text-[13px] font-mono text-muted-foreground">{m.formula}</p>
                      </div>
                      <p className={`text-2xl font-display font-bold ${over ? "text-red-400" : "text-foreground"}`}>{m.value}</p>
                      {m.raw > 0 && (
                        <p className={`text-xs font-bold ${over ? "text-red-400" : "text-primary"}`}>
                          VAC: {$k(rollup.bac - m.raw)} {over ? "over" : "under"} BAC
                        </p>
                      )}
                      <p className="text-[13px] text-muted-foreground leading-relaxed border-t border-border/40 pt-2 mt-1">{m.when}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* ── FORMAL CPR REPORT ─────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-lg font-bold text-foreground">Contract Performance Report (CPR Format)</h2>
              <p className="text-xs text-muted-foreground">ANSI/EIA-748-D · DOE Order 413.3B Format · {reportPeriod || "—"}</p>
            </div>
            <button onClick={() => window.print()}
              className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-4 py-2 rounded-lg font-bold hover:bg-primary/90">
              <Printer className="w-3.5 h-3.5" /> Print / Export PDF
            </button>
          </div>

          <div className="p-6 space-y-0">
            {/* Project block */}
            <div className="border border-border rounded-t-lg grid grid-cols-2 sm:grid-cols-3 divide-x divide-border text-xs">
              {[
                ["Project Name", projectName || "—"],
                ["Contract / Task Order", contractNo || "—"],
                ["Reporting Period", reportPeriod || "—"],
                ["Project Manager", pm || "—"],
                ["Project Controls Officer", pco || "—"],
                ["Report Date", new Date().toLocaleDateString("en-US")],
              ].map(([k, v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className="text-foreground font-medium truncate">{v}</p>
                </div>
              ))}
            </div>

            {/* Summary EVM block */}
            {hasResults && (
              <>
                <div className="border border-border border-t-0 grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
                  {[
                    ["BAC", $k(rollup.bac)],
                    ["PV (BCWS)", $k(rollup.pv)],
                    ["EV (BCWP)", $k(rollup.ev)],
                    ["AC (ACWP)", $k(rollup.ac)],
                    ["SV = EV−PV", `${$k(rollup.sv)} (${rollup.sv >= 0 ? "+" : ""}${pct(rollup.pv > 0 ? rollup.sv/rollup.pv : 0)})`],
                    ["CV = EV−AC", `${$k(rollup.cv)} (${rollup.cv >= 0 ? "+" : ""}${pct(rollup.ac > 0 ? rollup.cv/rollup.ac : 0)})`],
                    ["SPI", idx(rollup.spi)],
                    ["CPI", idx(rollup.cpi)],
                  ].map(([k, v]) => (
                    <div key={k} className="px-3 py-2">
                      <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                      <p className="text-foreground font-medium">{v}</p>
                    </div>
                  ))}
                </div>

                {/* Work package table */}
                <div className="border border-border border-t-0 overflow-x-auto">
                  <table className="w-full text-xs min-w-[900px]">
                    <thead>
                      <tr className="bg-muted/20 border-b border-border">
                        {["Work Package / WBS", "BAC", "PV", "EV", "AC", "SV", "CV", "SPI", "CPI", "EAC (M2)", "VAC", "TCPI"].map(h => (
                          <th key={h} className={`px-3 py-2 font-mono text-[13px] text-muted-foreground uppercase ${h === "Work Package / WBS" ? "text-left" : "text-right"}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {results.filter(r => r.calc.ready).map(r => {
                        const c = r.calc;
                        return (
                          <tr key={r.id} className="border-b border-border/40">
                            <td className="px-3 py-2 text-foreground">{r.name || "—"}</td>
                            <td className="px-3 py-2 text-right font-mono text-foreground">{$k(c.bac)}</td>
                            <td className="px-3 py-2 text-right font-mono text-foreground">{$k(c.pv)}</td>
                            <td className="px-3 py-2 text-right font-mono text-foreground">{$k(c.ev)}</td>
                            <td className="px-3 py-2 text-right font-mono text-foreground">{$k(c.ac)}</td>
                            <td className={`px-3 py-2 text-right font-mono font-bold ${c.sv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(c.sv)}</td>
                            <td className={`px-3 py-2 text-right font-mono font-bold ${c.cv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(c.cv)}</td>
                            <td className={`px-3 py-2 text-right font-mono font-bold ${HC[health(c.spi, true)].text}`}>{c.spi > 0 ? idx(c.spi) : "—"}</td>
                            <td className={`px-3 py-2 text-right font-mono font-bold ${HC[health(c.cpi, true)].text}`}>{c.cpi > 0 ? idx(c.cpi) : "—"}</td>
                            <td className={`px-3 py-2 text-right font-mono font-bold ${c.m2 > c.bac ? "text-red-400" : "text-foreground"}`}>{c.m2 > 0 ? $k(c.m2) : "—"}</td>
                            <td className={`px-3 py-2 text-right font-mono font-bold ${c.vac >= 0 ? "text-primary" : "text-red-400"}`}>{c.m2 > 0 ? $k(c.vac) : "—"}</td>
                            <td className={`px-3 py-2 text-right font-mono font-bold ${c.tcpi > 1.15 ? "text-red-400" : c.tcpi > 1.0 ? "text-yellow-400" : "text-primary"}`}>{c.tcpi > 0 ? idx(c.tcpi) : "—"}</td>
                          </tr>
                        );
                      })}
                      {/* Rollup row */}
                      <tr className="bg-muted/20 border-t border-border font-bold">
                        <td className="px-3 py-2 text-muted-foreground font-mono text-[13px] uppercase">Project Total</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{$k(rollup.bac)}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{$k(rollup.pv)}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{$k(rollup.ev)}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{$k(rollup.ac)}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${rollup.sv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(rollup.sv)}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${rollup.cv >= 0 ? "text-primary" : "text-red-400"}`}>{$k(rollup.cv)}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${HC[health(rollup.spi, true)].text}`}>{rollup.spi > 0 ? idx(rollup.spi) : "—"}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${HC[health(rollup.cpi, true)].text}`}>{rollup.cpi > 0 ? idx(rollup.cpi) : "—"}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${rollup.m2 > rollup.bac ? "text-red-400" : "text-foreground"}`}>{rollup.m2 > 0 ? $k(rollup.m2) : "—"}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${rollup.bac - rollup.m2 >= 0 ? "text-primary" : "text-red-400"}`}>{rollup.m2 > 0 ? $k(rollup.bac - rollup.m2) : "—"}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${rollup.tcpi > 1.15 ? "text-red-400" : rollup.tcpi > 1.0 ? "text-yellow-400" : "text-primary"}`}>{rollup.tcpi > 0 ? idx(rollup.tcpi) : "—"}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* EAC methods summary in report */}
                <div className="border border-border border-t-0 grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
                  {[
                    ["EAC M1 — Bottom-Up ETC", rollup.m1 > 0 ? $k(rollup.m1) : "Not entered"],
                    ["EAC M2 — BAC/CPI",       rollup.m2 > 0 ? $k(rollup.m2) : "—"],
                    ["EAC M3 — Remain at Plan", $k(rollup.m3)],
                    ["EAC M4 — CPI×SPI Comp.",  rollup.m4 > 0 ? $k(rollup.m4) : "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="px-3 py-2">
                      <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                      <p className="text-foreground font-bold">{v}</p>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Signature block */}
            <div className="border border-border border-t-0 rounded-b-lg grid grid-cols-2 divide-x divide-border text-xs">
              {["Prepared by (Project Controls)", "Approved by (Project Manager)"].map(label => (
                <div key={label} className="px-5 py-4 space-y-4">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide">{label}</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[13px] text-muted-foreground mb-1">Signature / Name</p>
                      <div className="border-b border-border h-6" />
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground mb-1">Date</p>
                      <div className="border-b border-border h-6" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="px-6 pb-4 pt-1">
            <p className="text-[13px] text-muted-foreground">
              Generated by Kojie AI · kojie.works · {new Date().toLocaleDateString()} · ANSI/EIA-748-D · DOE Order 413.3B ·
              EAC Method 2 (BAC/CPI) is statistically the most accurate predictor for projects ≥ 20% complete.
            </p>
          </div>
        </div>

        <CalcLeadCapture hasResult={hasResults} source="evm-dashboard" />
      </div>
    </div>
  );
}
