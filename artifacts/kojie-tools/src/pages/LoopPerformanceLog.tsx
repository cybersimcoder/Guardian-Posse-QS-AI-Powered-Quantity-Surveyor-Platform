import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  Activity, TrendingUp, TrendingDown, AlertTriangle,
  CheckCircle, Clock, Tag, ChevronRight, BarChart2,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}loop-performance-log`;

const DEMO_LOGS = [
  { tag: "FIC-1201", date: "2026-03-28", mode: "Auto", sp: 280, pv: 282, op: 58, err: 2.0,  iae: 18.4, oscillation: false, tuned: true,  technician: "J. Ramos"   },
  { tag: "TIC-2301", date: "2026-03-27", mode: "Auto", sp: 185, pv: 189, op: 72, err: 4.0,  iae: 52.1, oscillation: true,  tuned: false, technician: "K. Patel"   },
  { tag: "LIC-3401", date: "2026-03-25", mode: "Man",  sp: 60,  pv: 61,  op: 45, err: 1.0,  iae: 9.8,  oscillation: false, tuned: true,  technician: "D. Torres"  },
  { tag: "PIC-1101", date: "2026-03-22", mode: "Auto", sp: 95,  pv: 98,  op: 63, err: 3.0,  iae: 31.2, oscillation: false, tuned: true,  technician: "J. Ramos"   },
  { tag: "FIC-4502", date: "2026-03-20", mode: "Auto", sp: 120, pv: 115, op: 41, err: -5.0, iae: 44.7, oscillation: true,  tuned: false, technician: "K. Patel"   },
];

const FUTURE_FEATURES = [
  { title: "Trend View",                desc: "SP / PV / Output time-series chart per loop — spot oscillation visually before it trips an alarm" },
  { title: "IAE / ISE / ITAE Metrics",  desc: "Integral of Absolute Error calculated automatically from historian data — compare before vs after tuning" },
  { title: "Tuning Audit Trail",        desc: "Log Kp, Ki, Kd changes with technician name, date, and reason — searchable for compliance audits" },
  { title: "Priority Loop Watchlist",   desc: "Flag critical loops (safety, quality, throughput) and receive alerts when performance degrades" },
];

export default function LoopPerformanceLog() {
  const [activeTab, setActiveTab] = useState<"log" | "entry">("log");

  return (
    <>
      <SiteMeta
        title="Loop Performance Log — PID Loop Monitoring | Kojie Tools"
        description="Track PID loop performance for industrial process control. Log setpoint, PV, output, and error metrics. Spot oscillation, flag poorly performing loops, and audit tuning changes."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Loop Performance Log", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Activity className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Loop Performance Log</h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                INDUSTRIAL MAINTENANCE
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                PHASE 2
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              PID loop performance tracking for process maintenance teams. Record loop checks, flag oscillating or poorly-tuned loops, and build an audit trail of tuning changes — all in one place.
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-muted/30 rounded-xl p-1 w-fit">
          {[{ k: "log", label: "Performance Log" }, { k: "entry", label: "New Loop Check" }].map(t => (
            <button key={t.k} onClick={() => setActiveTab(t.k as any)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === t.k ? "bg-card border border-border text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === "log" && (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-primary" />
                <h2 className="font-bold text-sm">Recent Loop Checks</h2>
                <span className="text-[10px] font-mono text-muted-foreground/50 bg-muted/30 px-2 py-0.5 rounded">Demo data — read-only</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="border-b border-border bg-muted/20">
                    {["Tag", "Date", "Mode", "SP", "PV", "Out%", "Error%", "IAE", "Oscillating", "Tuned", "Technician"].map(h => (
                      <th key={h} className="text-left px-3 py-3 text-muted-foreground font-bold uppercase tracking-wider text-[9px] whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DEMO_LOGS.map((row, i) => (
                    <tr key={i} className="border-b border-border/50 hover:bg-muted/10 transition-colors opacity-75">
                      <td className="px-3 py-3 font-bold text-primary">{row.tag}</td>
                      <td className="px-3 py-3 text-foreground/70">{row.date}</td>
                      <td className="px-3 py-3">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${row.mode === "Auto" ? "bg-emerald-500/10 text-emerald-400" : "bg-yellow-500/10 text-yellow-400"}`}>{row.mode}</span>
                      </td>
                      <td className="px-3 py-3 text-foreground/80">{row.sp}</td>
                      <td className="px-3 py-3 text-foreground/80">{row.pv}</td>
                      <td className="px-3 py-3 text-foreground/70">{row.op}%</td>
                      <td className={`px-3 py-3 font-bold ${Math.abs(row.err) > 3 ? "text-red-400" : "text-emerald-400"}`}>{row.err > 0 ? "+" : ""}{row.err}%</td>
                      <td className={`px-3 py-3 ${row.iae > 40 ? "text-red-400" : row.iae > 25 ? "text-yellow-400" : "text-emerald-400"}`}>{row.iae}</td>
                      <td className="px-3 py-3">
                        {row.oscillation
                          ? <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                          : <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                      </td>
                      <td className="px-3 py-3">
                        {row.tuned
                          ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                          : <TrendingDown className="w-3.5 h-3.5 text-yellow-400" />}
                      </td>
                      <td className="px-3 py-3 text-foreground/60">{row.technician}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-3 border-t border-border bg-muted/20">
              <p className="text-[10px] text-muted-foreground font-mono">5 loop checks shown · Full database, historian import, and trend view in Phase 2</p>
            </div>
          </div>
        )}

        {activeTab === "entry" && (
          <div className="bg-card border border-border rounded-2xl p-6 space-y-5 opacity-60">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: "Loop Tag",      placeholder: "FIC-1201" },
                { label: "Date",          placeholder: "2026-04-04" },
                { label: "Setpoint (SP)", placeholder: "280"       },
                { label: "Process Value", placeholder: "282"       },
                { label: "Output (%)",    placeholder: "58"        },
                { label: "Mode",          placeholder: "Auto"      },
                { label: "Technician",    placeholder: "Name"      },
                { label: "Work Order",    placeholder: "WO-12345"  },
              ].map(f => (
                <div key={f.label} className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{f.label}</label>
                  <input type="text" placeholder={f.placeholder} disabled
                    className="w-full h-9 bg-muted/30 border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 cursor-not-allowed" />
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4">
              <p className="text-xs font-bold text-yellow-400 mb-1">Phase 2 — Under Development</p>
              <p className="text-xs text-muted-foreground">Full loop check entry form with trend export is coming in the next release.</p>
            </div>
          </div>
        )}

        {/* Coming features */}
        <div>
          <h2 className="text-sm font-display font-bold mb-4">What's Coming in Phase 2</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FUTURE_FEATURES.map(f => (
              <div key={f.title} className="bg-card border border-border rounded-xl p-4 flex gap-4">
                <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold">{f.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bridge */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Available Now — Related Calculators
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Control Loop Step Response → PID tuning from ζ and ωn", href: `${BASE}control-loop-response` },
              { label: "Loop Scaling → 4-20mA ↔ engineering units",             href: `${BASE}loop-scaling-calculator` },
              { label: "Loop Power Budget → compliance voltage + cable length",  href: `${BASE}loop-power-budget` },
            ].map(l => (
              <a key={l.label} href={l.href}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/8 border border-primary/15 text-primary text-xs font-medium hover:bg-primary/15 transition-colors">
                {l.label} <ChevronRight className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
