/**
 * FAM-SOC — Sovereign Operations Center Dashboard
 * GP-#2445–#2454 · GP-NP-151
 *
 * Capstone SOC command view: unified alert queue from OTW+HNL+BBW+STC,
 * analyst workflow, SLA tracking, shift handoff, metrics, escalation.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────
interface Alert {
  id: number;
  alert_id: string;
  source: string;
  title: string;
  description: string | null;
  severity_score: number;
  severity_level: string;
  status: string;
  assigned_to: string | null;
  escalated_to: string | null;
  mttd_secs: number | null;
  mttr_secs: number | null;
  resolution_note: string | null;
  receipt_crta: string;
  created_at: string;
  closed_at: string | null;
}

interface Action {
  action_id: string;
  alert_id: string;
  analyst: string;
  action_type: string;
  detail: string | null;
  receipt_crta: string;
  created_at: string;
}

interface Metrics {
  by_status: Record<string, number>;
  by_source: Record<string, number>;
  by_severity: Record<string, number>;
  daily_volume: Array<{ day: string; count: number }>;
  false_positive_rate: number;
  total_alerts: number;
}

interface Sla {
  avg_mttd_secs: number;
  avg_mttr_secs: number;
  closed_count: number;
  sla_breached: number;
  by_severity: Record<string, { avg_mttr_secs: number; count: number }>;
  sla_targets_minutes: Record<string, number>;
}

interface Stats { total: number; open: number; critical: number; escalated: number; }

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmt(iso: string) {
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
function fmtDur(secs: number | null) {
  if (!secs) return "—";
  if (secs < 60) return `${secs}s`;
  if (secs < 3600) return `${Math.round(secs / 60)}m`;
  return `${Math.round(secs / 3600)}h`;
}

const SEV_STYLE: Record<string, string> = {
  critical: "bg-red-500/15 text-red-400 border-red-500/30",
  high:     "bg-orange-500/15 text-orange-400 border-orange-500/30",
  medium:   "bg-amber-500/15 text-amber-400 border-amber-500/30",
  low:      "bg-white/5 text-white/30 border-white/10",
};
const STATUS_STYLE: Record<string, string> = {
  open:          "text-red-400 bg-red-500/10 border-red-500/25",
  triaging:      "text-orange-400 bg-orange-500/10 border-orange-500/25",
  investigating: "text-amber-400 bg-amber-500/10 border-amber-500/25",
  remediating:   "text-sky-400 bg-sky-500/10 border-sky-500/25",
  closed:        "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
  false_positive:"text-white/30 bg-white/5 border-white/10",
};
const SRC_DOT: Record<string, string> = {
  otw: "bg-orange-400", hnl: "bg-purple-400", bbw: "bg-sky-400", stc: "bg-red-400", manual: "bg-white/30",
};

// ── Alert row ─────────────────────────────────────────────────────────────────
function AlertRow({ alert, onAction }: {
  alert: Alert;
  onAction: (alertId: string, action: string, note?: string) => Promise<void>;
}) {
  const [acting, setActing] = useState(false);
  const [note, setNote] = useState("");
  const [expanded, setExpanded] = useState(false);

  const actions: Array<{ label: string; action: string; color: string }> = [
    { label: "Triage", action: "triage", color: "text-orange-400 border-orange-500/30 hover:bg-orange-500/15" },
    { label: "Investigate", action: "investigate", color: "text-amber-400 border-amber-500/30 hover:bg-amber-500/15" },
    { label: "Remediate", action: "remediate", color: "text-sky-400 border-sky-500/30 hover:bg-sky-500/15" },
    { label: "Close", action: "close", color: "text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/15" },
    { label: "FP", action: "fp", color: "text-white/30 border-white/10 hover:bg-white/5" },
  ].filter(a => {
    if (alert.status === "closed" || alert.status === "false_positive") return false;
    return true;
  });

  async function act(action: string) {
    setActing(true);
    try {
      if (action === "fp") {
        await onAction(alert.alert_id, "fp", note || "dismissed");
      } else {
        await onAction(alert.alert_id, action, note || undefined);
      }
    } finally { setActing(false); setNote(""); }
  }

  return (
    <div className={`border rounded-xl transition-all ${
      alert.severity_level === "critical" ? "border-red-500/30" :
      alert.severity_level === "high" ? "border-orange-500/20" : "border-white/8"
    }`}>
      <div
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex flex-wrap items-center gap-2 mb-1.5">
          <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${SRC_DOT[alert.source] ?? "bg-white/20"}`} />
          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[alert.severity_level] ?? "text-white/20 border-white/8"}`}>
            {alert.severity_level.toUpperCase()} {alert.severity_score}
          </span>
          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${STATUS_STYLE[alert.status] ?? "text-white/20 border-white/8"}`}>
            {alert.status.replace("_", " ")}
          </span>
          {alert.escalated_to && (
            <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded">
              ↑ {alert.escalated_to}
            </span>
          )}
          <span className="text-[10px] font-mono text-white/20 ml-auto">{fmt(alert.created_at)}</span>
        </div>
        <p className="text-sm text-white/80 leading-snug">{alert.title}</p>
        <div className="flex items-center gap-3 mt-1 text-[10px] font-mono text-white/25">
          <span>{alert.source.toUpperCase()}</span>
          {alert.mttd_secs !== null && <span>MTTD {fmtDur(alert.mttd_secs)}</span>}
          {alert.mttr_secs !== null && <span>MTTR {fmtDur(alert.mttr_secs)}</span>}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-white/8 p-4 space-y-3">
          {alert.description && (
            <p className="text-xs text-white/40 font-mono">{alert.description}</p>
          )}
          <input
            type="text" value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Analyst note (optional)"
            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-white/25"
          />
          <div className="flex flex-wrap gap-1.5">
            {actions.map(a => (
              <button key={a.action} onClick={() => act(a.action)} disabled={acting}
                className={`text-[10px] font-mono border px-2.5 py-1 rounded-lg transition-all disabled:opacity-40 ${a.color}`}>
                {acting ? "…" : a.label}
              </button>
            ))}
            <a href={`${BASE}/soc/evidence/${alert.alert_id}`} target="_blank" rel="noreferrer"
              className="text-[10px] font-mono border border-white/10 text-white/25 px-2.5 py-1 rounded-lg hover:text-white/40 transition-colors ml-auto">
              Evidence
            </a>
          </div>
          <div className="text-[8px] font-mono text-white/15 truncate">{alert.receipt_crta}</div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function SovereignOperationsCenter() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [sla, setSla] = useState<Sla | null>(null);
  const [actions, setActions] = useState<Action[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"queue" | "metrics" | "sla" | "actions" | "report">("queue");
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [aggregating, setAggregating] = useState(false);
  const [handoff, setHandoff] = useState<object | null>(null);
  const [loadingHandoff, setLoadingHandoff] = useState(false);
  const [report, setReport] = useState<object | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (statusFilter) params.set("status", statusFilter);
      if (sourceFilter) params.set("source", sourceFilter);

      const [sd, ad, md, slad, actd] = await Promise.all([
        fetch(`${BASE}/soc/stats`).then(r => r.json()),
        fetch(`${BASE}/soc/alerts?${params}`).then(r => r.json()),
        fetch(`${BASE}/soc/metrics`).then(r => r.json()),
        fetch(`${BASE}/soc/sla`).then(r => r.json()),
        fetch(`${BASE}/soc/actions?limit=20`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setAlerts((ad.alerts ?? []) as Alert[]);
      setMetrics(md as Metrics);
      setSla(slad as Sla);
      setActions((actd.actions ?? []) as Action[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, [statusFilter, sourceFilter]);

  useEffect(() => { load(); }, [load]);

  async function handleAction(alertId: string, action: string, note?: string) {
    if (action === "fp") {
      await fetch(`${BASE}/soc/alerts/${alertId}/fp`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: note }),
      });
    } else {
      await fetch(`${BASE}/soc/alerts/${alertId}/workflow`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
    }
    await load();
  }

  async function aggregate() {
    setAggregating(true);
    try {
      await fetch(`${BASE}/soc/aggregate`, { method: "POST" });
      await load();
    } finally { setAggregating(false); }
  }

  async function loadHandoff() {
    setLoadingHandoff(true);
    try {
      const r = await fetch(`${BASE}/soc/handoff`).then(d => d.json());
      setHandoff(r);
    } finally { setLoadingHandoff(false); }
  }

  async function loadReport() {
    setLoadingReport(true);
    try {
      const r = await fetch(`${BASE}/soc/report`).then(d => d.json());
      setReport(r);
    } finally { setLoadingReport(false); }
  }

  const TABS = ["queue", "metrics", "sla", "actions", "report"] as const;

  return (
    <>
      <SiteMeta title="Sovereign Operations Center · GP" description="FAM-SOC — Unified SOC command view: alert queue, analyst workflow, SLA tracking, escalation chain." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-SOC · GP-#2445–#2454 · GP-NP-151</p>
            <h1 className="text-2xl font-bold">Sovereign Operations Center</h1>
            <p className="text-white/40 text-sm mt-1">Unified alert queue · Analyst workflow · MTTD/MTTR · Escalation · CRTA evidence</p>
          </div>
          <button onClick={aggregate} disabled={aggregating}
            className="shrink-0 flex items-center gap-2 px-4 py-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm rounded-lg hover:bg-emerald-500/25 transition-all disabled:opacity-50">
            {aggregating ? "…" : "⟳"} {aggregating ? "Aggregating…" : "Aggregate Sources"}
          </button>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-emerald-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading SOC command view…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {[
                  { label: "Total Alerts", value: stats.total, color: "text-white/60" },
                  { label: "Open", value: stats.open, color: stats.open > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Critical Open", value: stats.critical, color: stats.critical > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Escalated", value: stats.escalated, color: stats.escalated > 0 ? "text-amber-400" : "text-white/30" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-emerald-400 text-emerald-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>
                  {t}
                  {t === "queue" && stats && stats.open > 0 ? ` (${stats.open})` : ""}
                </button>
              ))}
            </div>

            {/* Alert Queue */}
            {tab === "queue" && (
              <div>
                <div className="flex flex-wrap gap-2 mb-4">
                  {["", "open", "triaging", "investigating", "remediating", "closed"].map(s => (
                    <button key={s} onClick={() => setStatusFilter(s)}
                      className={`text-xs font-mono border px-2.5 py-1 rounded-lg transition-all ${
                        statusFilter === s ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400" : "border-white/10 text-white/30 hover:border-white/20"
                      }`}>{s || "all"}</button>
                  ))}
                  <div className="w-px h-6 bg-white/8 self-center" />
                  {["", "otw", "hnl", "bbw", "stc", "manual"].map(s => (
                    <button key={s} onClick={() => setSourceFilter(s)}
                      className={`text-xs font-mono border px-2.5 py-1 rounded-lg transition-all ${
                        sourceFilter === s ? "border-sky-500/40 bg-sky-500/15 text-sky-400" : "border-white/10 text-white/30 hover:border-white/20"
                      }`}>{s || "all sources"}</button>
                  ))}
                </div>
                {alerts.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">
                    No alerts in this view — click "Aggregate Sources" to pull from OTW/HNL/BBW/STC.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {alerts.map(a => (
                      <AlertRow key={a.alert_id} alert={a} onAction={handleAction} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Metrics */}
            {tab === "metrics" && metrics && (
              <div className="space-y-5">
                <div className="grid sm:grid-cols-3 gap-5">
                  {/* By Status */}
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">By Status</p>
                    <div className="space-y-2">
                      {Object.entries(metrics.by_status).map(([status, cnt]) => (
                        <div key={status} className="flex items-center gap-2">
                          <span className="text-xs text-white/50 w-24 capitalize shrink-0">{status.replace("_", " ")}</span>
                          <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-emerald-500/50" style={{ width: `${(cnt / metrics.total_alerts) * 100}%` }} />
                          </div>
                          <span className="text-xs font-mono text-white/40 w-6 text-right">{cnt}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* By Source */}
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">By Source</p>
                    <div className="space-y-2">
                      {Object.entries(metrics.by_source).map(([src, cnt]) => (
                        <div key={src} className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full shrink-0 ${SRC_DOT[src] ?? "bg-white/20"}`} />
                          <span className="text-xs text-white/50 w-12 uppercase font-mono shrink-0">{src}</span>
                          <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${SRC_DOT[src] ?? "bg-white/20"}`}
                              style={{ width: `${(cnt / metrics.total_alerts) * 100}%`, opacity: 0.6 }} />
                          </div>
                          <span className="text-xs font-mono text-white/40 w-6 text-right">{cnt}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* FP Rate + Daily Vol */}
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">Signal Quality</p>
                    <div className="mb-4">
                      <p className="text-[10px] text-white/30 mb-1">False Positive Rate</p>
                      <p className={`text-2xl font-bold font-mono ${metrics.false_positive_rate > 30 ? "text-red-400" : metrics.false_positive_rate > 15 ? "text-amber-400" : "text-emerald-400"}`}>
                        {metrics.false_positive_rate}%
                      </p>
                    </div>
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-2">7-day Volume</p>
                    <div className="flex items-end gap-0.5 h-10">
                      {metrics.daily_volume.map((d, i) => {
                        const max = Math.max(...metrics.daily_volume.map(x => x.count), 1);
                        return (
                          <div key={i} className="flex-1 bg-emerald-500/30 rounded-sm"
                            style={{ height: `${(d.count / max) * 100}%` }}
                            title={`${d.day}: ${d.count}`} />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SLA */}
            {tab === "sla" && sla && (
              <div className="space-y-5">
                <div className="grid sm:grid-cols-3 gap-3 mb-5">
                  {[
                    { label: "Avg MTTD", value: fmtDur(sla.avg_mttd_secs), desc: "Mean Time to Detect", color: "text-sky-400" },
                    { label: "Avg MTTR", value: fmtDur(sla.avg_mttr_secs), desc: "Mean Time to Respond", color: "text-emerald-400" },
                    { label: "SLA Breached", value: sla.sla_breached, desc: "Alerts past SLA target", color: sla.sla_breached > 0 ? "text-red-400" : "text-emerald-400" },
                  ].map(s => (
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-5">
                      <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-1">{s.label}</p>
                      <p className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</p>
                      <p className="text-[10px] text-white/25 mt-1">{s.desc}</p>
                    </div>
                  ))}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-4">SLA Targets vs Actual (SOCC)</p>
                  <div className="space-y-3">
                    {["critical","high","medium","low"].map(sev => {
                      const actual = sla.by_severity[sev]?.avg_mttr_secs ?? null;
                      const targetSecs = (sla.sla_targets_minutes[sev] ?? 480) * 60;
                      const breached = actual !== null && actual > targetSecs;
                      return (
                        <div key={sev}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs capitalize text-white/50">{sev}</span>
                            <div className="flex items-center gap-3 text-xs font-mono">
                              <span className="text-white/25">Target: {sla.sla_targets_minutes[sev]}m</span>
                              <span className={breached ? "text-red-400" : "text-emerald-400"}>
                                Actual: {actual !== null ? fmtDur(actual) : "n/a"}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                            {actual !== null && (
                              <div className={`h-full rounded-full ${breached ? "bg-red-500/50" : "bg-emerald-500/50"}`}
                                style={{ width: `${Math.min(100, (actual / targetSecs) * 100)}%` }} />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Actions */}
            {tab === "actions" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SOCI · Immutable Analyst Action Log — CRTA-sealed</p>
                {actions.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No actions yet.</div>
                ) : (
                  <div className="border border-white/8 rounded-xl overflow-hidden">
                    {actions.map(a => (
                      <div key={a.action_id} className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-white/5 last:border-0 text-xs">
                        <span className={`font-mono border px-1.5 py-0.5 rounded text-[9px] ${
                          a.action_type === "close" ? "text-emerald-400 border-emerald-500/30" :
                          a.action_type === "escalate" ? "text-red-400 border-red-500/30" :
                          a.action_type === "fp" ? "text-white/25 border-white/10" :
                          "text-sky-400 border-sky-500/30"
                        }`}>{a.action_type}</span>
                        <span className="font-mono text-white/30 text-[10px]">{a.analyst}</span>
                        <span className="text-white/50 text-[10px] font-mono">{a.alert_id.slice(0, 20)}…</span>
                        {a.detail && <span className="text-white/30 text-[10px]">"{a.detail.slice(0, 40)}"</span>}
                        <span className="text-white/15 font-mono text-[9px] ml-auto">{fmt(a.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Report */}
            {tab === "report" && (
              <div className="space-y-4">
                <div className="flex gap-3">
                  <button onClick={loadHandoff} disabled={loadingHandoff}
                    className="px-4 py-2 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-sm rounded-lg hover:bg-sky-500/25 transition-all disabled:opacity-50">
                    {loadingHandoff ? "…" : "Generate Shift Handoff (SOCD)"}
                  </button>
                  <button onClick={loadReport} disabled={loadingReport}
                    className="px-4 py-2 bg-purple-500/15 border border-purple-500/30 text-purple-400 text-sm rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50">
                    {loadingReport ? "…" : "Daily Compliance Report (SOCJ)"}
                  </button>
                </div>

                {handoff && (
                  <div className="border border-sky-500/20 bg-sky-500/5 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-sky-400/60 uppercase tracking-widest mb-3">SOCD · Shift Handoff Report</p>
                    <pre className="text-xs text-white/60 font-mono whitespace-pre-wrap overflow-auto max-h-96">
                      {JSON.stringify(handoff, null, 2)}
                    </pre>
                  </div>
                )}

                {report && (
                  <div className="border border-purple-500/20 bg-purple-500/5 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-purple-400/60 uppercase tracking-widest mb-3">SOCJ · Daily Compliance Report</p>
                    <pre className="text-xs text-white/60 font-mono whitespace-pre-wrap overflow-auto max-h-96">
                      {JSON.stringify(report, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-SOC Invention Manifest · GP-NP-151</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["SOCA","GP-#2445","Unified Alert Queue — aggregates OTW+HNL+BBW+STC into one feed"],
                  ["SOCB","GP-#2446","Analyst Workflow Engine — triage→investigate→remediate→close"],
                  ["SOCC","GP-#2447","SLA Tracker — MTTD/MTTR per severity level + breach detection"],
                  ["SOCD","GP-#2448","Shift Handoff Report — automated end-of-shift analyst briefing"],
                  ["SOCE","GP-#2449","False Positive Tuner — dismissal→signal accuracy feedback loop"],
                  ["SOCF","GP-#2450","SOC Metrics Dashboard — volume, FP rate, source breakdown"],
                  ["SOCG","GP-#2451","Escalation Chain Manager — auto-escalate + trail"],
                  ["SOCH","GP-#2452","SOC Evidence Assembler — per-alert CRTA evidence bundle"],
                  ["SOCI","GP-#2453","Analyst Action Log — immutable CRTA-sealed analyst actions"],
                  ["SOCJ","GP-#2454","SOC Report Generator — daily compliance report with regulatory refs"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-emerald-400/60 w-10 shrink-0">{id}</span>
                    <span className="text-white/20 font-mono w-16 shrink-0">{gp}</span>
                    <span className="text-white/40">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
