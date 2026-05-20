import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  TrendingUp, AlertTriangle, DollarSign, CalendarDays, Shield,
  RefreshCw, Loader2, ChevronDown, ChevronRight, CheckCircle2,
  XCircle, NotebookPen, Sparkles, FileText,
} from "lucide-react";

const API_BASE = getApiBase();

type SignalKind = "schedule_slip" | "cost_overrun" | "risk_crystallization";
type Severity   = "high" | "medium" | "low";
type Confidence = "high" | "medium" | "low";

interface PredictiveSignal {
  id:                  number;
  projectId:           number;
  kind:                SignalKind;
  agentName:           string;
  severity:            Severity;
  confidence:          Confidence;
  title:               string;
  signal:              string;
  rationale:           string;
  predictedImpact:     string;
  recommendedAction:   string;
  evidence:            Record<string, any>;
  dataSource:          string;
  status:              "active" | "promoted" | "dismissed";
  promotedIntelNoteId: number | null;
  sourceSnapshotId:    string | null;
  createdAt:           string;
  updatedAt:           string;
}

const KIND_META: Record<SignalKind, { label: string; icon: typeof TrendingUp; color: string; bg: string; border: string }> = {
  schedule_slip:         { label: "Schedule Slip",        icon: CalendarDays, color: "text-amber-400",  bg: "bg-amber-400/10",  border: "border-amber-400/30" },
  cost_overrun:          { label: "Cost / EVMS Forecast", icon: DollarSign,   color: "text-rose-400",   bg: "bg-rose-400/10",   border: "border-rose-400/30" },
  risk_crystallization:  { label: "Risk Crystallization", icon: Shield,       color: "text-purple-400", bg: "bg-purple-400/10", border: "border-purple-400/30" },
};

const SEVERITY_META: Record<Severity, { label: string; cls: string }> = {
  high:   { label: "HIGH",   cls: "bg-red-500/20 text-red-300 border border-red-500/40" },
  medium: { label: "MEDIUM", cls: "bg-amber-500/20 text-amber-300 border border-amber-500/40" },
  low:    { label: "LOW",    cls: "bg-slate-500/20 text-slate-300 border border-slate-500/40" },
};

const CONFIDENCE_META: Record<Confidence, { label: string; cls: string }> = {
  high:   { label: "high confidence",   cls: "text-emerald-300" },
  medium: { label: "medium confidence", cls: "text-sky-300" },
  low:    { label: "low confidence",    cls: "text-slate-400" },
};

export default function PredictiveSignalsPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const [signals, setSignals]     = useState<PredictiveSignal[]>([]);
  const [loading, setLoading]     = useState(true);
  const [running, setRunning]     = useState(false);
  const [err, setErr]             = useState<string | null>(null);
  const [expanded, setExpanded]   = useState<Record<number, boolean>>({});
  const [busyIds, setBusyIds]     = useState<Set<number>>(new Set());
  const [filter, setFilter]       = useState<"all" | SignalKind>("all");
  const [statusView, setStatusView] = useState<"active" | "all">("active");
  const [toast, setToast]         = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  async function load() {
    if (!projectId) return;
    setLoading(true); setErr(null);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/predictions?status=${statusView}`, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSignals(data.signals ?? []);
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load signals");
    } finally {
      setLoading(false);
    }
  }

  async function runEngine() {
    if (!projectId) return;
    setRunning(true); setErr(null);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/predictions/run`, {
        method: "POST", headers: apiHeaders(),
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`Engine run failed: HTTP ${res.status} ${t.slice(0, 120)}`);
      }
      const data = await res.json();
      setSignals(data.signals ?? []);
      setToast({ kind: "ok", msg: `Engine produced ${data.count ?? 0} signal(s).` });
      setTimeout(() => setToast(null), 4000);
    } catch (e: any) {
      setErr(e?.message ?? "Engine run failed");
    } finally {
      setRunning(false);
    }
  }

  async function promote(s: PredictiveSignal) {
    setBusyIds(prev => new Set(prev).add(s.id));
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/predictions/${s.id}/promote`, {
        method: "POST", headers: apiHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSignals(prev => prev.map(x => x.id === s.id ? { ...x, status: "promoted", promotedIntelNoteId: data.intelNoteId } : x));
      setToast({ kind: "ok", msg: `Promoted to Intel Note #${data.intelNoteId}.` });
      setTimeout(() => setToast(null), 4000);
    } catch (e: any) {
      setToast({ kind: "err", msg: e?.message ?? "Promote failed" });
      setTimeout(() => setToast(null), 5000);
    } finally {
      setBusyIds(prev => { const n = new Set(prev); n.delete(s.id); return n; });
    }
  }

  async function dismiss(s: PredictiveSignal) {
    setBusyIds(prev => new Set(prev).add(s.id));
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/predictions/${s.id}/dismiss`, {
        method: "POST", headers: apiHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (statusView === "active") {
        setSignals(prev => prev.filter(x => x.id !== s.id));
      } else {
        setSignals(prev => prev.map(x => x.id === s.id ? { ...x, status: "dismissed" } : x));
      }
    } catch (e: any) {
      setToast({ kind: "err", msg: e?.message ?? "Dismiss failed" });
      setTimeout(() => setToast(null), 5000);
    } finally {
      setBusyIds(prev => { const n = new Set(prev); n.delete(s.id); return n; });
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [projectId, statusView]);

  const filtered = signals.filter(s => filter === "all" ? true : s.kind === filter);

  // Severity-rank sort: high > medium > low, then most-recent.
  const rank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
  const sorted = [...filtered].sort((a, b) => {
    const r = rank[a.severity] - rank[b.severity];
    return r !== 0 ? r : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const counts = {
    total:    signals.length,
    schedule: signals.filter(s => s.kind === "schedule_slip").length,
    cost:     signals.filter(s => s.kind === "cost_overrun").length,
    risk:     signals.filter(s => s.kind === "risk_crystallization").length,
    high:     signals.filter(s => s.severity === "high").length,
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <TrendingUp className="w-6 h-6 text-sky-400" />
              Predictive Signals
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Forward-looking signals from three agents — schedule slip, cost / EVMS forecast,
              and risk crystallization. Auto-generated on every schedule upload; promote to
              Intel Notes for the project record.
            </p>
          </div>
          <button
            onClick={runEngine}
            disabled={running}
            className="px-4 py-2 rounded-md bg-sky-600 hover:bg-sky-500 disabled:bg-sky-900 disabled:text-slate-400 text-white font-medium flex items-center gap-2 transition"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {running ? "Running engine…" : "Re-run predictions"}
          </button>
        </div>

        {/* Counts */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="Total"       value={counts.total}    color="text-slate-100" />
          <Stat label="Schedule"    value={counts.schedule} color="text-amber-300" />
          <Stat label="Cost / EVMS" value={counts.cost}     color="text-rose-300" />
          <Stat label="Risk"        value={counts.risk}     color="text-purple-300" />
          <Stat label="High sev"    value={counts.high}     color="text-red-300" />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <FilterPill active={filter === "all"}                  onClick={() => setFilter("all")}                 label="All" />
          <FilterPill active={filter === "schedule_slip"}        onClick={() => setFilter("schedule_slip")}       label="Schedule" />
          <FilterPill active={filter === "cost_overrun"}         onClick={() => setFilter("cost_overrun")}        label="Cost" />
          <FilterPill active={filter === "risk_crystallization"} onClick={() => setFilter("risk_crystallization")} label="Risk" />
          <span className="mx-2 text-slate-700">|</span>
          <FilterPill active={statusView === "active"} onClick={() => setStatusView("active")} label="Active only" />
          <FilterPill active={statusView === "all"}    onClick={() => setStatusView("all")}    label="Include promoted + dismissed" />
        </div>

        {/* Toast */}
        {toast && (
          <div className={`px-4 py-2 rounded-md text-sm flex items-center gap-2 ${toast.kind === "ok" ? "bg-emerald-500/15 text-emerald-200 border border-emerald-500/30" : "bg-red-500/15 text-red-200 border border-red-500/30"}`}>
            {toast.kind === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            {toast.msg}
          </div>
        )}

        {/* Error */}
        {err && (
          <div className="px-4 py-3 rounded-md bg-red-500/15 text-red-200 border border-red-500/30 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> {err}
          </div>
        )}

        {/* List */}
        {loading ? (
          <div className="text-slate-400 flex items-center gap-2 py-12 justify-center">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading signals…
          </div>
        ) : sorted.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-slate-800 rounded-lg">
            <Sparkles className="w-10 h-10 mx-auto text-slate-700" />
            <p className="text-slate-400 mt-3">No signals yet. Click "Re-run predictions" to generate them.</p>
            <p className="text-slate-600 text-xs mt-1">Signals are also auto-generated whenever you upload an XER or Excel schedule.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sorted.map(s => {
              const meta = KIND_META[s.kind];
              const Icon = meta.icon;
              const sev  = SEVERITY_META[s.severity];
              const conf = CONFIDENCE_META[s.confidence];
              const isOpen = expanded[s.id] ?? false;
              const busy   = busyIds.has(s.id);
              return (
                <div key={s.id} className={`rounded-lg border ${meta.border} ${meta.bg} p-4`}>
                  <div className="flex items-start gap-3">
                    <Icon className={`w-5 h-5 mt-0.5 flex-shrink-0 ${meta.color}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold tracking-wide ${sev.cls}`}>{sev.label}</span>
                        <span className={`text-xs ${conf.cls}`}>{conf.label}</span>
                        <span className="text-xs text-slate-500">· {meta.label}</span>
                        {s.status === "promoted" && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Promoted #{s.promotedIntelNoteId}
                          </span>
                        )}
                        {s.status === "dismissed" && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-500/15 text-slate-400 border border-slate-500/30">Dismissed</span>
                        )}
                      </div>
                      <h3 className="font-semibold text-slate-100">{s.title}</h3>
                      <p className="text-sm text-slate-300 mt-1">{s.signal}</p>

                      <button
                        onClick={() => setExpanded(p => ({ ...p, [s.id]: !isOpen }))}
                        className="mt-2 text-xs text-sky-300 hover:text-sky-200 flex items-center gap-1"
                      >
                        {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        {isOpen ? "Hide reasoning" : "How the agent reached this conclusion"}
                      </button>

                      {isOpen && (
                        <div className="mt-3 space-y-3 text-sm">
                          <Section title="Rationale"         body={s.rationale} />
                          <Section title="Predicted impact"  body={s.predictedImpact} />
                          {s.recommendedAction && <Section title="Recommended action" body={s.recommendedAction} />}
                          <div className="text-xs text-slate-500 flex items-center gap-2">
                            <FileText className="w-3 h-3" /> Source: {s.dataSource}
                          </div>
                          {s.evidence && Object.keys(s.evidence).length > 0 && (
                            <details className="text-xs text-slate-400">
                              <summary className="cursor-pointer hover:text-slate-200">Evidence (raw)</summary>
                              <pre className="mt-2 p-2 bg-slate-900/60 rounded overflow-x-auto text-[10px] text-slate-300">{JSON.stringify(s.evidence, null, 2)}</pre>
                            </details>
                          )}
                        </div>
                      )}

                      {s.status === "active" && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            onClick={() => promote(s)}
                            disabled={busy}
                            className="px-3 py-1.5 rounded text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900 disabled:text-slate-400 text-white flex items-center gap-1.5"
                          >
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <NotebookPen className="w-3 h-3" />}
                            Promote to Intel Note
                          </button>
                          <button
                            onClick={() => dismiss(s)}
                            disabled={busy}
                            className="px-3 py-1.5 rounded text-xs font-medium bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 flex items-center gap-1.5"
                          >
                            <XCircle className="w-3 h-3" /> Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-md border border-slate-800 bg-slate-900/50 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-xl font-bold ${color}`}>{value}</div>
    </div>
  );
}

function FilterPill({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1 rounded-full text-xs font-medium transition ${active ? "bg-sky-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
    >
      {label}
    </button>
  );
}

function Section({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">{title}</div>
      <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">{body}</p>
    </div>
  );
}
