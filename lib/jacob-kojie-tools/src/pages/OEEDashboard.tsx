import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, RadialBarChart, RadialBar, Cell,
} from "recharts";
import {
  CheckCircle, XCircle, AlertTriangle, BarChart2,
  TrendingUp, TrendingDown, Clock, Package, Wrench, ChevronRight,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}oee-dashboard`;

const WORLD_CLASS = { a: 90, p: 95, q: 99.9, oee: 85 };

function pct(val: number, ref: number) { return ref > 0 ? Math.min((val / ref) * 100, 100) : 0; }
function fmt(v: number) { return v.toFixed(1) + "%"; }
function vs(v: number, target: number) { return v >= target ? "ok" : v >= target - 8 ? "warn" : "bad"; }
function statusColor(s: string) {
  return s === "ok" ? "text-emerald-400" : s === "warn" ? "text-yellow-400" : "text-red-400";
}
function statusIcon(s: string) {
  if (s === "ok")   return <CheckCircle className="w-4 h-4 text-emerald-400" />;
  if (s === "warn") return <AlertTriangle className="w-4 h-4 text-yellow-400" />;
  return <XCircle className="w-4 h-4 text-red-400" />;
}

const DEMO_TREND = [
  { shift: "Mon AM", oee: 81 }, { shift: "Mon PM", oee: 76 },
  { shift: "Tue AM", oee: 88 }, { shift: "Tue PM", oee: 84 },
  { shift: "Wed AM", oee: 79 }, { shift: "Wed PM", oee: 91 },
  { shift: "Thu AM", oee: 85 }, { shift: "Thu PM", oee: 83 },
  { shift: "Fri AM", oee: 87 }, { shift: "Fri PM", oee: 92 },
];

export default function OEEDashboard() {
  const [plannedTime, setPlannedTime] = useState("480");
  const [downtime,    setDowntime]    = useState("45");
  const [idealCycle,  setIdealCycle]  = useState("1.2");
  const [totalParts,  setTotalParts]  = useState("320");
  const [rejectParts, setRejectParts] = useState("8");
  const [computed,    setComputed]    = useState(false);

  const pt  = parseFloat(plannedTime) || 0;
  const dt  = parseFloat(downtime)    || 0;
  const ic  = parseFloat(idealCycle)  || 0;
  const tp  = parseFloat(totalParts)  || 0;
  const rp  = parseFloat(rejectParts) || 0;

  const runTime  = pt - dt;
  const avail    = pt > 0  ? (runTime / pt) * 100 : 0;
  const perfIdeal= ic > 0  ? (tp * ic)            : 0;
  const perf     = runTime > 0 ? (perfIdeal / runTime) * 100 : 0;
  const qual     = tp > 0  ? ((tp - rp) / tp) * 100 : 0;
  const oee      = (avail / 100) * (perf / 100) * (qual / 100) * 100;

  const aS = vs(avail, WORLD_CLASS.a);
  const pS = vs(perf,  WORLD_CLASS.p);
  const qS = vs(qual,  WORLD_CLASS.q);
  const oS = vs(oee,   WORLD_CLASS.oee);

  return (
    <>
      <SiteMeta
        title="OEE Dashboard — Overall Equipment Effectiveness | Kojie Tools"
        description="Overall Equipment Effectiveness (OEE) dashboard for maintenance and production teams. Calculate Availability, Performance, and Quality with shift trend charts and world-class benchmarks."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "OEE Dashboard", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <BarChart2 className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">OEE Dashboard</h1>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                INDUSTRIAL MAINTENANCE
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Overall Equipment Effectiveness for maintenance and production teams.  OEE = Availability × Performance × Quality. World-class target: 85%. Enter one shift's data and see where your losses are hiding.
            </p>
          </div>
        </div>

        {/* Input form */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            <h2 className="font-bold text-sm">Shift Data Entry</h2>
          </div>
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Planned Production Time (min)</Label>
                <Input value={plannedTime} onChange={e => setPlannedTime(e.target.value)} type="number" min="0" />
                <p className="text-[13px] text-muted-foreground">Shift length minus scheduled breaks</p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Unplanned Downtime (min)</Label>
                <Input value={downtime} onChange={e => setDowntime(e.target.value)} type="number" min="0" />
                <p className="text-[13px] text-muted-foreground">Breakdowns, changeovers, material wait</p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Ideal Cycle Time (min/part)</Label>
                <Input value={idealCycle} onChange={e => setIdealCycle(e.target.value)} type="number" min="0" step="0.01" />
                <p className="text-[13px] text-muted-foreground">Theoretical maximum rate</p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Total Parts Produced</Label>
                <Input value={totalParts} onChange={e => setTotalParts(e.target.value)} type="number" min="0" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Reject / Rework Parts</Label>
                <Input value={rejectParts} onChange={e => setRejectParts(e.target.value)} type="number" min="0" />
              </div>
            </div>
            <Button onClick={() => setComputed(true)} className="bg-primary hover:bg-primary/90">
              Calculate OEE
            </Button>
          </div>
        </div>

        {/* Results */}
        {computed && (
          <div className="space-y-6">
            {/* Main OEE */}
            <div className={`rounded-2xl border p-6 text-center ${oS === "ok" ? "border-emerald-500/30 bg-emerald-500/5" : oS === "warn" ? "border-yellow-500/30 bg-yellow-500/5" : "border-red-500/30 bg-red-500/5"}`}>
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">Overall Equipment Effectiveness</p>
              <p className={`text-6xl font-display font-black ${statusColor(oS)}`}>{fmt(oee)}</p>
              <p className="text-sm text-muted-foreground mt-1">World-class target: ≥ 85%</p>
              <div className="flex items-center justify-center gap-2 mt-2">
                {statusIcon(oS)}
                <span className={`text-sm font-bold ${statusColor(oS)}`}>
                  {oS === "ok" ? "World-class performance" : oS === "warn" ? "Approaching world-class" : "Improvement needed"}
                </span>
              </div>
            </div>

            {/* Three pillars */}
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: "Availability",  icon: Clock,   value: avail, status: aS, target: WORLD_CLASS.a, lossLabel: "Downtime Loss", loss: pt > 0 ? ((1 - avail/100) * pt).toFixed(0) + " min" : "—" },
                { label: "Performance",   icon: TrendingUp, value: perf, status: pS, target: WORLD_CLASS.p, lossLabel: "Speed Loss",     loss: ic > 0 ? ((1 - perf/100) * runTime / ic).toFixed(0) + " parts" : "—" },
                { label: "Quality",       icon: Package, value: qual,  status: qS, target: WORLD_CLASS.q, lossLabel: "Reject Count",   loss: rp.toFixed(0) + " parts" },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border rounded-xl p-4 text-center">
                  <k.icon className="w-5 h-5 mx-auto mb-2 text-muted-foreground" />
                  <p className={`text-3xl font-display font-black ${statusColor(k.status)}`}>{fmt(k.value)}</p>
                  <p className="text-xs font-bold text-foreground mt-0.5">{k.label}</p>
                  <p className="text-[13px] text-muted-foreground mt-1 font-mono">Target ≥ {k.target}%</p>
                  <div className="mt-2 pt-2 border-t border-border">
                    <p className="text-[13px] text-muted-foreground uppercase tracking-wider">{k.lossLabel}</p>
                    <p className="text-xs font-mono font-bold text-red-400 mt-0.5">{k.loss}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Trend chart */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-primary" />
                <h2 className="font-bold text-sm">10-Shift OEE Trend</h2>
                <span className="text-[13px] font-mono text-muted-foreground/50 bg-muted/30 px-2 py-0.5 rounded ml-2">Demo data</span>
              </div>
              <div className="p-6">
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={DEMO_TREND}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                    <XAxis dataKey="shift" tick={{ fill: "#b8b8b8", fontSize: 9 }} interval={1} />
                    <YAxis domain={[60, 100]} tick={{ fill: "#b8b8b8", fontSize: 10 }} unit="%" />
                    <Tooltip contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid #ffffff15", borderRadius: 8 }}
                      formatter={(v: any) => [`${v}%`, "OEE"]} />
                    <Bar dataKey="oee" radius={[4,4,0,0]}>
                      {DEMO_TREND.map((d, i) => <Cell key={i} fill={d.oee >= 85 ? "#16a34a" : d.oee >= 77 ? "#f59e0b" : "#dc2626"} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                <div className="flex items-center gap-4 mt-2 justify-end">
                  {[{ color:"bg-emerald-500", label:"≥85% world-class" }, { color:"bg-yellow-500", label:"77–84% average" }, { color:"bg-red-500", label:"<77% poor" }].map(l => (
                    <div key={l.label} className="flex items-center gap-1.5">
                      <div className={`w-2.5 h-2.5 rounded-sm ${l.color}`} />
                      <span className="text-[13px] text-muted-foreground">{l.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bridge */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5" /> Related Maintenance Tools
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Motor & Drive Assets → equipment register",        href: `${BASE}motor-drive-assets` },
              { label: "Loop Performance Log → PID loop checks",           href: `${BASE}loop-performance-log` },
              { label: "Unit Rate & Productivity → tons/hr, sq-ft/day",   href: `${BASE}unit-rate-calculator` },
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
