import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  TrendingUp, TrendingDown, Minus, BarChart3, AlertTriangle,
  CheckCircle2, AlertCircle, DollarSign, Loader2, ExternalLink,
  Radiation, ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

const fmt$ = (v: number | null | undefined) =>
  v == null ? "—" : "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
const fmtIdx = (v: number | null | undefined) =>
  v == null ? "—" : v.toFixed(3);

function health(spi: number | null, cpi: number | null) {
  if (spi == null && cpi == null) return "no-data";
  const min = Math.min(spi ?? 1, cpi ?? 1);
  if (min >= 1.0) return "green";
  if (min >= 0.85) return "yellow";
  return "red";
}
const HEALTH_META = {
  "no-data": { label: "No EVM Data",  cls: "bg-muted/10 text-muted-foreground border-muted/20",      icon: Minus },
  green:     { label: "On Track",     cls: "bg-green-500/10 text-green-400 border-green-500/20",     icon: CheckCircle2 },
  yellow:    { label: "Watch",        cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",  icon: AlertCircle },
  red:       { label: "At Risk",      cls: "bg-red-500/10 text-red-400 border-red-500/20",           icon: AlertTriangle },
};

type ProjectSummary = {
  projectId: number;
  projectName: string;
  status: string;
  overallCompletion: number;
  bac: number | null;
  ev: number | null;
  pv: number | null;
  ac: number | null;
  spi: number | null;
  cpi: number | null;
  eac: number | null;
  vac: number | null;
  latestPeriod: string | null;
  latestDate: string | null;
  pendingChanges: number;
  fssTotal: number;
  fssPassing: number;
  fssFailing: number;
  fssSurveys: number;
  openRisks: number;
};

function IndexPill({ value }: { value: number | null }) {
  const color = value == null ? "text-muted-foreground"
    : value >= 1.0 ? "text-green-400"
    : value >= 0.85 ? "text-yellow-400"
    : "text-red-400";
  return <span className={cn("font-mono font-bold text-sm", color)}>{fmtIdx(value)}</span>;
}

export default function ProgramDashboard() {
  const summaryQ = useQuery<ProjectSummary[]>({
    queryKey: ["program-evm"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/program/evm-summary`, { headers: apiHeaders() });
      return r.json();
    },
    refetchInterval: 60_000,
  });

  const summaries = summaryQ.data ?? [];

  const stats = useMemo(() => {
    const withData = summaries.filter(s => s.spi != null || s.cpi != null);
    return {
      total: summaries.length,
      onTrack: withData.filter(s => health(s.spi, s.cpi) === "green").length,
      watch:   withData.filter(s => health(s.spi, s.cpi) === "yellow").length,
      atRisk:  withData.filter(s => health(s.spi, s.cpi) === "red").length,
      noData:  summaries.filter(s => s.spi == null && s.cpi == null).length,
      totalBac: summaries.reduce((s, p) => s + (p.bac ?? 0), 0),
      totalEv:  summaries.reduce((s, p) => s + (p.ev ?? 0), 0),
      totalAc:  summaries.reduce((s, p) => s + (p.ac ?? 0), 0),
      pendingChanges: summaries.reduce((s, p) => s + p.pendingChanges, 0),
      fssTotalUnits:   summaries.reduce((s, p) => s + (p.fssTotal ?? 0), 0),
      fssPassingUnits: summaries.reduce((s, p) => s + (p.fssPassing ?? 0), 0),
      openRisksTotal:  summaries.reduce((s, p) => s + (p.openRisks ?? 0), 0),
    };
  }, [summaries]);

  return (
    <div className="p-6 space-y-6 max-w-7xl">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-display font-black tracking-wide">
          Program <span className="text-primary">Dashboard</span>
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Portfolio-level EVM health across all active projects
        </p>
      </div>

      {/* Portfolio KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 className="w-4 h-4 text-green-400" />
            <span className="text-xs font-mono text-green-400 uppercase tracking-wider">On Track</span>
          </div>
          <div className="text-3xl font-bold text-green-400">{stats.onTrack}</div>
          <div className="text-xs text-muted-foreground">SPI & CPI ≥ 1.0</div>
        </div>
        <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <AlertCircle className="w-4 h-4 text-yellow-400" />
            <span className="text-xs font-mono text-yellow-400 uppercase tracking-wider">Watch</span>
          </div>
          <div className="text-3xl font-bold text-yellow-400">{stats.watch}</div>
          <div className="text-xs text-muted-foreground">SPI or CPI 0.85–1.0</div>
        </div>
        <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span className="text-xs font-mono text-red-400 uppercase tracking-wider">At Risk</span>
          </div>
          <div className="text-3xl font-bold text-red-400">{stats.atRisk}</div>
          <div className="text-xs text-muted-foreground">SPI or CPI &lt; 0.85</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <AlertCircle className="w-4 h-4 text-yellow-400" />
            <span className="text-xs font-mono text-yellow-400 uppercase tracking-wider">Pending Δ</span>
          </div>
          <div className="text-3xl font-bold text-yellow-400">{stats.pendingChanges}</div>
          <div className="text-xs text-muted-foreground">Change orders</div>
        </div>
        <div className={cn("border rounded-xl p-4", stats.fssPassingUnits > 0 && stats.fssPassingUnits === stats.fssTotalUnits ? "bg-primary/5 border-primary/20" : "bg-card border-border")}>
          <div className="flex items-center gap-2 mb-1">
            <Radiation className="w-4 h-4 text-primary" />
            <span className="text-xs font-mono text-primary uppercase tracking-wider">FSS Units</span>
          </div>
          <div className="text-3xl font-bold text-primary">
            {stats.fssPassingUnits}<span className="text-base text-muted-foreground">/{stats.fssTotalUnits}</span>
          </div>
          <div className="text-xs text-muted-foreground">Survey units passing</div>
        </div>
        <div className={cn("border rounded-xl p-4", stats.openRisksTotal > 0 ? "bg-red-500/5 border-red-500/20" : "bg-green-500/5 border-green-500/20")}>
          <div className="flex items-center gap-2 mb-1">
            <ShieldAlert className={cn("w-4 h-4", stats.openRisksTotal > 0 ? "text-red-400" : "text-green-400")} />
            <span className={cn("text-xs font-mono uppercase tracking-wider", stats.openRisksTotal > 0 ? "text-red-400" : "text-green-400")}>Open Risks</span>
          </div>
          <div className={cn("text-3xl font-bold", stats.openRisksTotal > 0 ? "text-red-400" : "text-green-400")}>{stats.openRisksTotal}</div>
          <div className="text-xs text-muted-foreground">Across portfolio</div>
        </div>
      </div>

      {/* Portfolio financials */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Portfolio BAC", value: stats.totalBac, icon: DollarSign, cls: "text-primary" },
          { label: "Cumulative EV",  value: stats.totalEv,  icon: TrendingUp, cls: "text-teal-400" },
          { label: "Cumulative AC",  value: stats.totalAc,  icon: DollarSign, cls: "text-violet-400" },
        ].map(k => (
          <div key={k.label} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
            <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center bg-primary/5 shrink-0")}>
              <k.icon className={cn("w-5 h-5", k.cls)} />
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-mono uppercase tracking-wider">{k.label}</div>
              <div className="text-xl font-bold font-mono mt-0.5">{fmt$(k.value || null)}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Project table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-semibold flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> Project Portfolio
            <span className="text-xs font-mono text-muted-foreground">({stats.total} projects)</span>
          </h2>
          {summaryQ.isFetching && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
        </div>

        {summaryQ.isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : summaries.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground text-sm">
            No projects yet. Create a project to start tracking EVM.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground font-mono uppercase bg-muted/5">
                  <th className="text-left px-5 py-3">Project</th>
                  <th className="text-center px-3 py-3">Health</th>
                  <th className="text-right px-3 py-3">% Done</th>
                  <th className="text-right px-3 py-3">BAC</th>
                  <th className="text-right px-3 py-3">EV</th>
                  <th className="text-right px-3 py-3">AC</th>
                  <th className="text-right px-3 py-3">SPI</th>
                  <th className="text-right px-3 py-3">CPI</th>
                  <th className="text-right px-3 py-3">EAC</th>
                  <th className="text-right px-3 py-3">VAC</th>
                  <th className="text-right px-3 py-3">Latest Period</th>
                  <th className="text-right px-3 py-3">Pending Δ</th>
                  <th className="text-right px-3 py-3">FSS Progress</th>
                  <th className="text-right px-3 py-3">Open Risks</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {summaries.map(p => {
                  const h = health(p.spi, p.cpi);
                  const hm = HEALTH_META[h];
                  const HIcon = hm.icon;
                  return (
                    <tr key={p.projectId} className="hover:bg-muted/10 transition-colors">
                      <td className="px-5 py-3">
                        <Link
                          href={`/projects/${p.projectId}`}
                          className="font-medium hover:text-primary transition-colors"
                        >
                          {p.projectName}
                        </Link>
                        <div className="text-[10px] text-muted-foreground capitalize">{p.status}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold", hm.cls)}>
                          <HIcon className="w-3 h-3" />
                          {hm.label}
                        </div>
                      </td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{p.overallCompletion}%</td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.bac)}</td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.ev)}</td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.ac)}</td>
                      <td className="text-right px-3 py-3"><IndexPill value={p.spi} /></td>
                      <td className="text-right px-3 py-3"><IndexPill value={p.cpi} /></td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.eac)}</td>
                      <td className={cn("text-right px-3 py-3 font-mono text-xs font-bold",
                        p.vac == null ? "text-muted-foreground"
                        : p.vac >= 0 ? "text-green-400"
                        : "text-red-400",
                      )}>
                        {p.vac == null ? "—" : (p.vac >= 0 ? "+" : "") + fmt$(p.vac)}
                      </td>
                      <td className="text-right px-3 py-3 text-xs text-muted-foreground">
                        {p.latestPeriod ? (
                          <span>{p.latestPeriod}<br /><span className="text-[10px]">{p.latestDate}</span></span>
                        ) : "No snapshots"}
                      </td>
                      <td className="text-right px-3 py-3">
                        {p.pendingChanges > 0 ? (
                          <span className="bg-yellow-500/15 text-yellow-400 text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-yellow-500/20">
                            {p.pendingChanges}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="text-right px-3 py-3">
                        {p.fssTotal > 0 ? (
                          <span className={cn(
                            "text-[10px] font-mono px-1.5 py-0.5 rounded-full border",
                            p.fssFailing > 0
                              ? "bg-red-500/10 text-red-400 border-red-500/20"
                              : p.fssPassing === p.fssTotal
                              ? "bg-primary/10 text-primary border-primary/20"
                              : "bg-muted/10 text-muted-foreground border-muted/20"
                          )}>
                            {p.fssPassing}/{p.fssTotal} pass
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">no surveys</span>
                        )}
                      </td>
                      <td className="text-right px-3 py-3">
                        {p.openRisks > 0 ? (
                          <span className="bg-red-500/10 text-red-400 text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-red-500/20">
                            {p.openRisks}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          href={`/projects/${p.projectId}/controls`}
                          className="text-muted-foreground hover:text-primary transition-colors"
                          title="Open Project Controls"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> SPI & CPI ≥ 1.0 — On Schedule & Budget</div>
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Either index 0.85–1.0 — Watch & Monitor</div>
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Either index &lt; 0.85 — Corrective Action Required</div>
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-muted inline-block" /> No EVM period snapshots entered yet</div>
      </div>
    </div>
  );
}
