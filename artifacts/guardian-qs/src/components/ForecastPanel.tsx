/**
 * ForecastPanel — Completion Forecast Card
 *
 * Uses current CPI / SPI derived from the latest EVM snapshot + BOQ BAC
 * to project estimated final cost (EAC), estimate to complete (ETC),
 * variance at completion (VAC), and TCPI.
 *
 * Also renders a plain-English interpretation of the forecast and
 * a mini progress bar showing actual vs planned completion.
 *
 * Data: same EVM snapshot + BOQ data as SCurvePanel (react-query cached).
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, TrendingDown, Minus, Target, DollarSign, Clock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

interface Snapshot { id: number; periodLabel: string; periodDate: string; plannedPct: number; earnedPct: number; actualCost: number; }
interface BOQItem  { plannedQuantity: number; unitRate: number | null; }

function fmt$(n: number, signed = false) {
  const abs = Math.abs(n);
  const s   = signed ? (n < 0 ? "−$" : "+$") : "$";
  if (abs >= 1_000_000) return `${s}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1_000)     return `${s}${(abs / 1e3).toFixed(1)}K`;
  return `${s}${abs.toFixed(0)}`;
}

function interpretation(cpi: number, spi: number): { text: string; level: "good" | "warn" | "bad" } {
  if (cpi >= 1.0 && spi >= 1.0) return { level: "good",  text: "Project is both under budget and ahead of schedule. Maintain current performance through completion." };
  if (cpi >= 0.95 && spi >= 0.95) return { level: "good", text: "Performance is near target. Minor variances — monitor closely and maintain current controls." };
  if (cpi < 0.85 && spi < 0.85) return { level: "bad",  text: "Cost and schedule are both significantly off target. Immediate corrective action and re-baseline assessment required." };
  if (cpi < 0.90) return { level: "warn", text: "Cost performance index below threshold — actual costs are outpacing earned value. Investigate root cause and implement cost controls." };
  if (spi < 0.90) return { level: "warn", text: "Schedule performance index below threshold — earned value is lagging the plan. Review critical path and resource allocation." };
  return { level: "warn", text: "Performance is below plan. Review progress status and apply corrective actions to recover." };
}

interface Props { projectId: string; className?: string; }

export default function ForecastPanel({ projectId, className }: Props) {

  const { data: rawSnaps = [] } = useQuery<Snapshot[]>({
    queryKey: ["evm-snaps", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/evm-snapshots`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!projectId,
  });

  const { data: boqItems = [] } = useQuery<BOQItem[]>({
    queryKey: ["boq", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/boq`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!projectId,
  });

  const bac = useMemo(() =>
    boqItems.reduce((s, b) => s + b.plannedQuantity * (b.unitRate ?? 0), 0),
    [boqItems]
  );

  const sorted = useMemo(() =>
    [...rawSnaps].sort((a, b) => a.periodDate.localeCompare(b.periodDate)),
    [rawSnaps]
  );

  const last = sorted[sorted.length - 1] ?? null;

  const ev   = last && bac > 0 ? (last.earnedPct  / 100) * bac : null;
  const pv   = last && bac > 0 ? (last.plannedPct / 100) * bac : null;
  const ac   = last?.actualCost ?? null;
  const spi  = ev != null && pv  != null && pv  > 0 ? ev / pv  : null;
  const cpi  = ev != null && ac  != null && ac  > 0 ? ev / ac  : null;
  const eac  = cpi != null && cpi > 0 && bac > 0 ? bac / cpi : null;
  const etc  = eac != null && ac  != null ? eac - ac  : null;
  const vac  = eac != null ? bac - eac : null;
  const tcpi = ev  != null && ac  != null && bac > 0 ? (bac - ev) / (bac - ac) : null;

  if (!last || bac === 0) {
    return (
      <div className={cn("rounded-2xl border border-border bg-card/60 p-5", className)}>
        <div className="flex items-center gap-2 mb-2">
          <Target className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-foreground">Completion Forecast</span>
        </div>
        <p className="text-xs text-muted-foreground">Log EVM periods and configure BOQ to generate a forecast.</p>
      </div>
    );
  }

  const interp = cpi != null && spi != null ? interpretation(cpi, spi) : null;
  const schedPct = spi != null && spi < 1 ? ((1 - spi) * 100).toFixed(1) : null;
  const costPct  = cpi != null && cpi < 1 ? ((1 / cpi - 1) * 100).toFixed(1) : null;

  const InterpIcon = interp?.level === "good" ? CheckCircle2 : interp?.level === "bad" ? AlertTriangle : Minus;
  const interpColor = interp?.level === "good" ? "text-emerald-400" : interp?.level === "bad" ? "text-red-400" : "text-yellow-400";
  const interpBg    = interp?.level === "good" ? "bg-emerald-500/5 border-emerald-500/20" : interp?.level === "bad" ? "bg-red-500/5 border-red-500/20" : "bg-yellow-500/5 border-yellow-500/20";

  const metrics = [
    {
      label: "EAC",
      value: eac != null ? fmt$(eac) : "—",
      sub: "Estimate at Completion (CPI-based)",
      icon: DollarSign,
      color: eac != null && eac > bac ? "text-red-400" : "text-emerald-400",
    },
    {
      label: "ETC",
      value: etc != null ? fmt$(etc) : "—",
      sub: "Cost remaining to completion",
      icon: Clock,
      color: "text-foreground",
    },
    {
      label: "VAC",
      value: vac != null ? fmt$(Math.abs(vac), false) : "—",
      sub: vac != null ? (vac >= 0 ? "Under budget at completion" : "Over budget at completion") : "Variance at Completion",
      icon: vac != null && vac >= 0 ? TrendingUp : TrendingDown,
      color: vac != null ? (vac >= 0 ? "text-emerald-400" : "text-red-400") : "text-muted-foreground",
    },
    {
      label: "TCPI",
      value: tcpi != null ? tcpi.toFixed(2) : "—",
      sub: tcpi != null ? (tcpi > 1.1 ? "Unrealistically tight target" : tcpi > 1.0 ? "Needs improvement to finish on budget" : "On track to finish on budget") : "To-Complete Performance Index",
      icon: Target,
      color: tcpi != null ? (tcpi <= 1.05 ? "text-emerald-400" : tcpi <= 1.2 ? "text-yellow-400" : "text-red-400") : "text-muted-foreground",
    },
  ];

  return (
    <div className={cn("rounded-2xl border border-border bg-card/60 p-5 space-y-4", className)}>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-foreground">Completion Forecast</span>
          <span className="text-[10px] font-mono text-muted-foreground">as of {last.periodLabel}</span>
        </div>
      </div>

      {/* Progress bar — Planned vs Earned */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
          <span>Earned: {last.earnedPct.toFixed(1)}%</span>
          <span>Planned: {last.plannedPct.toFixed(1)}%</span>
        </div>
        <div className="relative h-3 rounded-full bg-border/40 overflow-hidden">
          {/* Planned line */}
          <div
            className="absolute top-0 bottom-0 bg-blue-500/30"
            style={{ width: `${Math.min(last.plannedPct, 100)}%` }}
          />
          {/* Earned bar */}
          <div
            className={cn(
              "absolute top-0 bottom-0 rounded-full",
              last.earnedPct >= last.plannedPct ? "bg-emerald-500" : "bg-yellow-500"
            )}
            style={{ width: `${Math.min(last.earnedPct, 100)}%`, opacity: 0.8 }}
          />
        </div>
        <div className="flex justify-between text-[9px] text-muted-foreground">
          <span className={cn("font-mono", last.earnedPct >= last.plannedPct ? "text-emerald-400" : "text-yellow-400")}>
            {last.earnedPct >= last.plannedPct ? `▲ ${(last.earnedPct - last.plannedPct).toFixed(1)}% ahead` : `▼ ${(last.plannedPct - last.earnedPct).toFixed(1)}% behind plan`}
          </span>
          <span>{fmt$(bac)} BAC</span>
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {metrics.map(m => {
          const MIcon = m.icon;
          return (
            <div key={m.label} className="rounded-xl border border-border/60 bg-background/40 p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <MIcon className={cn("w-3 h-3", m.color)} />
                <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">{m.label}</span>
              </div>
              <p className={cn("text-base font-mono font-bold leading-none mb-1", m.color)}>{m.value}</p>
              <p className="text-[9px] text-muted-foreground leading-tight">{m.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Plain-English interpretation */}
      {interp && (
        <div className={cn("flex items-start gap-2.5 rounded-xl border p-3", interpBg)}>
          <InterpIcon className={cn("w-3.5 h-3.5 shrink-0 mt-0.5", interpColor)} />
          <div>
            <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-0.5", interpColor)}>
              Forecast Assessment
              {cpi != null && ` · CPI ${cpi.toFixed(2)}`}
              {spi != null && ` · SPI ${spi.toFixed(2)}`}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">{interp.text}</p>
            {(costPct || schedPct) && (
              <p className="text-[10px] font-mono text-muted-foreground mt-1">
                {costPct && `Cost overrun trajectory: +${costPct}% · `}
                {schedPct && `Schedule slip: ${schedPct}%`}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
