/**
 * WatchdogPanel
 *
 * Cross-module Guardian AI watchdog — synthesizes data from ALL project modules
 * and surfaces patterns that individual page AI agents cannot see.
 * "Agents watching each other's backs."
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Brain, ChevronDown, ChevronUp, AlertTriangle, RefreshCw,
  CheckCircle2, XCircle, AlertCircle, Minus, Network, Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────────────
interface CrossAlert  { text: string; severity: "critical" | "high" | "medium"; modules: string[] }
interface DataGap     { module: string; gap: string; impact: string }
interface ModuleStatus{ module: string; status: "healthy" | "warn" | "sparse"; note: string; count: number }
interface TopItem     { text: string; module: string; action: string }

interface WatchdogReport {
  brief:        string;
  crossAlerts:  CrossAlert[];
  dataGaps:     DataGap[];
  moduleHealth: ModuleStatus[];
  topItems:     TopItem[];
  timestamp:    string;
  source:       "ai" | "fallback";
}

const SEV_COLORS: Record<string, string> = {
  critical: "border-l-red-500",
  high:     "border-l-orange-500",
  medium:   "border-l-yellow-500",
};
const SEV_BADGE: Record<string, string> = {
  critical: "bg-red-500/20 text-red-400 border-red-500/30",
  high:     "bg-orange-500/20 text-orange-400 border-orange-500/30",
  medium:   "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
};
const HEALTH_ICON: Record<string, React.ReactNode> = {
  healthy: <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />,
  warn:    <AlertCircle  className="w-3.5 h-3.5 text-yellow-400 shrink-0" />,
  sparse:  <XCircle      className="w-3.5 h-3.5 text-red-400/60 shrink-0" />,
};
const HEALTH_DOT: Record<string, string> = {
  healthy: "bg-primary",
  warn:    "bg-yellow-400",
  sparse:  "bg-red-400/50",
};

const API_BASE = getApiBase();

interface Props {
  projectId: string | number;
  defaultOpen?: boolean;
}

export default function WatchdogPanel({ projectId, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const [refetchKey, setRefetchKey] = useState(0);

  const { data, isLoading, isFetching } = useQuery<WatchdogReport>({
    queryKey: ["watchdog", projectId, refetchKey],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/watchdog`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    staleTime: 15 * 60 * 1000,
    enabled: open,
    retry: 1,
  });

  const loading = isLoading || isFetching;
  const criticals = data?.crossAlerts?.filter(a => a.severity === "critical").length ?? 0;
  const gaps = data?.dataGaps?.length ?? 0;
  const sparse = data?.moduleHealth?.filter(m => m.status === "sparse").length ?? 0;

  return (
    <div className="rounded-xl border border-primary/20 bg-[#060d14] overflow-hidden shadow-[0_0_20px_rgba(0,255,200,0.04)]">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-white/5 transition-colors"
      >
        <div className="relative shrink-0">
          <Brain className="h-5 w-5 text-primary" />
          {criticals > 0 && (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-400 animate-pulse" />
          )}
        </div>
        <div className="flex-1 text-left">
          <p className="text-sm font-semibold text-white">Guardian AI Watchdog</p>
          <p className="text-[11px] text-muted-foreground">Cross-module intelligence · agents watching each other's backs</p>
        </div>

        {!open && data && (
          <div className="flex gap-1.5">
            {criticals > 0 && (
              <Badge className={cn("text-[10px] px-1.5 py-0 h-4 border", SEV_BADGE.critical)}>
                {criticals} critical
              </Badge>
            )}
            {sparse > 0 && (
              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-white/10 text-white/50 border-white/20">
                {sparse} sparse
              </Badge>
            )}
            {data.source === "ai" && (
              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-primary/10 text-primary border-primary/20">GPT-4o</Badge>
            )}
          </div>
        )}

        {!open && !data && (
          <span className="text-[11px] text-muted-foreground">Click to run watchdog analysis</span>
        )}

        {open ? <ChevronUp className="h-4 w-4 text-white/30 shrink-0" /> : <ChevronDown className="h-4 w-4 text-white/30 shrink-0" />}
      </button>

      {/* ── Body ───────────────────────────────────────────────────────── */}
      {open && (
        <div className="border-t border-primary/10 p-4 space-y-5">

          {/* Brief + refresh */}
          <div className="flex items-start justify-between gap-3">
            {loading ? (
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-4 w-full bg-white/10" />
                <Skeleton className="h-4 w-3/4 bg-white/10" />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground leading-relaxed flex-1">{data?.brief}</p>
            )}
            <button
              onClick={() => setRefetchKey(k => k + 1)}
              disabled={loading}
              className="shrink-0 p-1.5 rounded hover:bg-white/10 text-white/30 hover:text-primary transition-colors disabled:opacity-40"
              title="Re-run watchdog analysis"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </button>
          </div>

          {/* Top 3 priority items */}
          {!loading && data?.topItems?.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary/60 flex items-center gap-1.5">
                <Zap className="h-3 w-3" /> Top Priority Items
              </p>
              {data.topItems.map((item, i) => (
                <div key={i} className="flex gap-3 p-3 rounded-lg bg-primary/5 border border-primary/10">
                  <span className="text-primary font-bold text-sm shrink-0">{i + 1}</span>
                  <div className="flex-1">
                    <p className="text-sm text-white/85 font-medium leading-snug">{item.text}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.action}</p>
                    <Badge className="mt-1.5 text-[10px] px-1.5 py-0 h-4 bg-white/10 text-white/50 border-white/10">{item.module}</Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : loading ? (
            <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-14 w-full bg-white/10" />)}</div>
          ) : null}

          {/* Cross-module alerts */}
          {!loading && data?.crossAlerts?.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/30 flex items-center gap-1.5">
                <Network className="h-3 w-3" /> Cross-Module Alerts
              </p>
              {data.crossAlerts.map((alert, i) => (
                <div key={i} className={cn("flex gap-2.5 p-2.5 rounded-lg bg-white/5 border-l-2", SEV_COLORS[alert.severity] ?? "border-l-white/20")}>
                  <AlertTriangle className={cn("h-3.5 w-3.5 shrink-0 mt-0.5", alert.severity === "critical" ? "text-red-400" : alert.severity === "high" ? "text-orange-400" : "text-yellow-400")} />
                  <div className="flex-1">
                    <p className="text-sm text-white/80 leading-snug">{alert.text}</p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {alert.modules.map(m => (
                        <span key={m} className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/50">{m}</span>
                      ))}
                    </div>
                  </div>
                  <Badge className={cn("text-[10px] px-1.5 py-0 h-4 border shrink-0 self-start", SEV_BADGE[alert.severity] ?? "")}>
                    {alert.severity}
                  </Badge>
                </div>
              ))}
            </div>
          ) : null}

          {/* Module health grid */}
          {!loading && data?.moduleHealth?.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/30 flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3" /> Module Health
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                {data.moduleHealth.map(m => (
                  <div key={m.module} className="flex items-start gap-2 p-2 rounded-lg bg-white/5 border border-white/5">
                    {HEALTH_ICON[m.status]}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-white/80 truncate">{m.module}</p>
                      <p className="text-[11px] text-muted-foreground leading-snug mt-0.5 truncate">{m.note}</p>
                    </div>
                    <div className={cn("w-1.5 h-1.5 rounded-full mt-1 shrink-0", HEALTH_DOT[m.status])} />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Data gaps */}
          {!loading && data?.dataGaps?.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/30 flex items-center gap-1.5">
                <Minus className="h-3 w-3" /> Intelligence Gaps
              </p>
              {data.dataGaps.map((gap, i) => (
                <div key={i} className="flex gap-2 p-2.5 rounded-lg bg-yellow-500/5 border border-yellow-500/10">
                  <span className="text-[10px] font-semibold text-yellow-400 shrink-0 mt-0.5 w-24 truncate">{gap.module}</span>
                  <div>
                    <p className="text-xs text-white/70">{gap.gap}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{gap.impact}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Footer */}
          {!loading && data && (
            <div className="flex justify-between items-center text-[10px] text-white/20 pt-1">
              <span>Last analyzed: {data.timestamp ? new Date(data.timestamp).toLocaleTimeString() : "—"}</span>
              <span>{data.source === "ai" ? "GPT-4o · Guardian AI Watchdog" : "Static mode · Add AI key for live analysis"}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
