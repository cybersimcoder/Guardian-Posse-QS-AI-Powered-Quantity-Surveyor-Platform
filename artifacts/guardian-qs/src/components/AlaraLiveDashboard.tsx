/**
 * ALARA Live Dose Accumulation Dashboard — Gap 4
 *
 * Real-time per-worker dose accumulation panel pulled from
 * GET /api/projects/:projectId/dose-accumulation every 30 s.
 *
 * AL-1 (Investigation Level A) = 100 mrem/quarter (~400/yr)
 * AL-2 (Investigation Level B) = 250 mrem/quarter (~1000/yr)
 * Regulatory ceiling (10 CFR 20.1201) = 5000 mrem/year
 *
 * These defaults follow NRC RG 8.29 / NUREG-1556. Facilities
 * may configure lower levels — the component accepts overrides.
 */
import { useState, useEffect } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { AlertTriangle, Activity, Zap, RefreshCw, ExternalLink } from "lucide-react";
import { resolveHubUrl } from "@/lib/hubUrl";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

const API_BASE = getApiBase();

interface WorkerDose {
  workerName: string;
  workerId: string | null;
  totalEffectiveDoseMrem: number;
  recordCount: number;
  lastEntry: string | null;
  activities: string;
  avgDoseRateMremHr: number;
  totalTimeMinutes: number;
  pctOfAnnualLimit: number;
  alaraStatus: "ok" | "warning" | "critical";
  annualLimitMrem: number;
}

interface DoseSummary {
  workers: WorkerDose[];
  projectId: number;
  collectiveDoseMrem: number;
  workerCount: number;
  annualLimitMrem: number;
  alaraWarningMrem: number;
}

interface Props {
  projectId: number;
  /** Investigation Level A threshold in mrem (default 100/quarter) */
  al1Mrem?: number;
  /** Investigation Level B threshold in mrem (default 250/quarter) */
  al2Mrem?: number;
  compact?: boolean;
}

export default function AlaraLiveDashboard({
  projectId,
  al1Mrem = 100,
  al2Mrem = 250,
  compact = false,
}: Props) {
  const [data, setData] = useState<DoseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<Date | null>(null);

  const fetch_ = async () => {
    try {
      const r = await fetch(
        `${API_BASE}/api/projects/${projectId}/dose-summary`,
        { headers: apiHeaders() },
      );
      if (!r.ok) throw new Error(`${r.status}`);
      setData(await r.json());
      setLastFetched(new Date());
      setError(null);
    } catch (e: any) {
      setError(e.message ?? "fetch failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch_();
    const iv = setInterval(fetch_, 30_000);
    return () => clearInterval(iv);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // ── Status badge helpers ───────────────────────────────────────────────────
  const workerStatus = (dose: number) =>
    dose >= al2Mrem ? "critical" : dose >= al1Mrem ? "warning" : "ok";

  const statusColors = {
    ok:       "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
    warning:  "text-yellow-400 border-yellow-500/30 bg-yellow-500/10",
    critical: "text-red-400 border-red-500/30 bg-red-500/10",
  };

  const barColors = {
    ok:       "bg-emerald-500",
    warning:  "bg-yellow-500",
    critical: "bg-red-500",
  };

  const pct = (dose: number, ceiling: number) =>
    Math.min(Math.round((dose / ceiling) * 100), 100);

  if (loading)
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground/50 font-mono animate-pulse">
        <RefreshCw className="w-3 h-3 animate-spin" />
        Loading ALARA accumulation…
      </div>
    );

  if (error)
    return (
      <div className="text-xs text-red-400 font-mono py-2">
        ALARA fetch error: {error}
      </div>
    );

  if (!data || data.workers.length === 0)
    return (
      <div className="text-xs text-muted-foreground/50 font-mono py-4 text-center">
        No dose records for this project yet.
        <br />
        <a href={resolveHubUrl("/kojie-tools/alara-dose-budget")}
          className="text-primary hover:underline inline-flex items-center gap-1 mt-1">
          Open ALARA Dose Budget <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    );

  const alarmed = data.workers.filter(w => workerStatus(w.totalEffectiveDoseMrem) !== "ok");

  return (
    <div className="space-y-3 font-mono text-[11px]">

      {/* ── Header row ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-3.5 h-3.5 text-primary" />
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground/60 font-bold">
            ALARA Dose Accumulation — Live
          </span>
          {alarmed.length > 0 && (
            <span className="flex items-center gap-1 text-[9px] font-bold text-yellow-400 border border-yellow-500/30 bg-yellow-500/10 px-1.5 py-0.5 rounded">
              <AlertTriangle className="w-3 h-3" /> {alarmed.length} worker{alarmed.length > 1 ? "s" : ""} at AL-1+
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[9px] text-muted-foreground/35">
          {lastFetched && <span>Updated {lastFetched.toLocaleTimeString()}</span>}
          <button onClick={fetch_} className="hover:text-primary transition-colors">
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* ── AL thresholds legend ────────────────────────────────────────── */}
      {!compact && (
        <div className="flex flex-wrap gap-3 text-[9px] text-muted-foreground/50 pb-1 border-b border-border/20">
          <span>AL-1 = {al1Mrem} mrem (NRC RG 8.29 investigation)</span>
          <span className="border-l border-border/30 pl-3">AL-2 = {al2Mrem} mrem (restriction level)</span>
          <span className="border-l border-border/30 pl-3">Reg. limit 5000 mrem/yr · 10 CFR 20.1201</span>
          <span className="border-l border-border/30 pl-3">Collective: {data.collectiveDoseMrem.toFixed(1)} mrem</span>
        </div>
      )}

      {/* ── Worker rows ─────────────────────────────────────────────────── */}
      <div className="space-y-2">
        {data.workers.map(w => {
          const status   = workerStatus(w.totalEffectiveDoseMrem);
          const al1Pct   = pct(w.totalEffectiveDoseMrem, al1Mrem);
          const al2Pct   = pct(w.totalEffectiveDoseMrem, al2Mrem);
          const limitPct = pct(w.totalEffectiveDoseMrem, data.annualLimitMrem);

          return (
            <div key={w.workerName}
              className={`rounded-lg border p-3 space-y-2 ${
                status === "critical" ? "border-red-500/30 bg-red-500/5" :
                status === "warning"  ? "border-yellow-500/30 bg-yellow-500/5" :
                                        "border-border bg-muted/5"
              }`}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-[11px] text-foreground">{w.workerName}</span>
                {w.workerId && (
                  <span className="text-[9px] text-muted-foreground/40">#{w.workerId}</span>
                )}
                <span className={`ml-auto text-[8px] font-bold px-1.5 py-0.5 rounded border ${statusColors[status]}`}>
                  {status === "critical" ? "AL-2+ ⚠" : status === "warning" ? "AL-1 ⚠" : "OK"}
                </span>
                <span className="text-[10px] font-bold text-foreground">
                  {w.totalEffectiveDoseMrem.toFixed(1)} mrem
                </span>
              </div>

              {/* Progress bars */}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`text-[8px] w-10 shrink-0 ${
                    al1Pct >= 100 ? "text-yellow-400 font-bold" : "text-muted-foreground/40"
                  }`}>AL-1</span>
                  <div className="flex-1 h-1.5 bg-border/30 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        al1Pct >= 100 ? barColors.warning : barColors.ok
                      }`}
                      style={{ width: `${Math.min(al1Pct, 100)}%` }}
                    />
                  </div>
                  <span className="text-[8px] text-muted-foreground/35 w-8 text-right">{al1Pct}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[8px] w-10 shrink-0 ${
                    al2Pct >= 100 ? "text-red-400 font-bold" : "text-muted-foreground/40"
                  }`}>AL-2</span>
                  <div className="flex-1 h-1.5 bg-border/30 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        al2Pct >= 100 ? barColors.critical :
                        al2Pct >= 75  ? barColors.warning  : barColors.ok
                      }`}
                      style={{ width: `${Math.min(al2Pct, 100)}%` }}
                    />
                  </div>
                  <span className="text-[8px] text-muted-foreground/35 w-8 text-right">{al2Pct}%</span>
                </div>
              </div>

              {!compact && (
                <div className="flex flex-wrap gap-3 text-[9px] text-muted-foreground/40 pt-1 border-t border-border/10">
                  <span>{w.recordCount} events</span>
                  <span>{w.totalTimeMinutes.toFixed(0)} min in area</span>
                  <span>{w.avgDoseRateMremHr.toFixed(1)} mrem/hr avg rate</span>
                  {w.lastEntry && (
                    <span>Last: {new Date(w.lastEntry).toLocaleDateString()}</span>
                  )}
                </div>
              )}

              {/* AL-2 alert */}
              {status === "critical" && (
                <div className="flex items-start gap-1.5 bg-red-500/10 border border-red-500/20 rounded px-2 py-1.5 text-[9px] text-red-400">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    Dose exceeds AL-2 ({al2Mrem} mrem). Per NRC RG 8.29: notify RP supervisor,
                    review task controls. Dose restriction per 10 CFR 20.1201 if annualised &gt; 5000 mrem.
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Collective dose footer ────────────────────────────────────────── */}
      {!compact && (
        <div className="pt-2 border-t border-border/20 flex flex-wrap gap-4 text-[9px] text-muted-foreground/40">
          <span>Collective dose: <span className="text-foreground font-bold">{data.collectiveDoseMrem.toFixed(1)} mrem</span></span>
          <span>{data.workerCount} worker{data.workerCount !== 1 ? "s" : ""}</span>
          <span>Refreshes every 30 s · 10 CFR 20.1101(b) ALARA programme</span>
        </div>
      )}
    </div>
  );
}
