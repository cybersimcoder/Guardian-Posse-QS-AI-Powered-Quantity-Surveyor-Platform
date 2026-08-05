import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  Search, Filter, Clock, Zap, Brain, Shield, AlertTriangle,
  Download, ChevronDown, ChevronRight, Send, RefreshCw,
  Activity, GitBranch, FileText, Bell, BarChart3, Layers,
  Wrench, PauseCircle, XCircle, CheckCircle2,
} from "lucide-react";

// ── FAM-LAG: Log Aggregation, Search & Sift Suite — GP-#1854–#1883 ──────────

const API = () => getApiBase() + "/api-server";

const TIMEFRAME_PRESETS = [
  { label: "Last 1 h",  value: "1h",  ms: 3_600_000 },
  { label: "Last 6 h",  value: "6h",  ms: 21_600_000 },
  { label: "Last 24 h", value: "24h", ms: 86_400_000 },
  { label: "Last 7 d",  value: "7d",  ms: 604_800_000 },
  { label: "Last 30 d", value: "30d", ms: 2_592_000_000 },
  { label: "Custom",    value: "custom", ms: 0 },
];

const EFFECT_CHIPS = [
  { label: "Rejected Packets",   value: "rejected-packet",    color: "red" },
  { label: "Auth Failures",      value: "auth-failure",       color: "orange" },
  { label: "Anomalies",          value: "anomaly",            color: "amber" },
  { label: "Policy Violations",  value: "policy-violation",   color: "yellow" },
  { label: "Config Changes",     value: "config-change",      color: "sky" },
  { label: "Malware Detected",   value: "malware-detected",   color: "rose" },
  { label: "Data Exfiltration",  value: "data-exfiltration",  color: "purple" },
  { label: "Service Disruption", value: "service-disruption", color: "fuchsia" },
  { label: "OT Protocol",        value: "ot-protocol-violation", color: "teal" },
  { label: "Encryption Failure", value: "encryption-failure", color: "violet" },
];

const SEVERITY_COLORS: Record<string, string> = {
  info:     "text-sky-400 bg-sky-900/30 border-sky-700",
  warn:     "text-amber-400 bg-amber-900/30 border-amber-700",
  error:    "text-red-400 bg-red-900/30 border-red-700",
  critical: "text-rose-300 bg-rose-900/50 border-rose-600 animate-pulse",
};

function severityBadge(s: string) {
  return <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${SEVERITY_COLORS[s] ?? "text-slate-400 bg-slate-800 border-slate-600"} uppercase tracking-wide`}>{s}</span>;
}

function crtaChip(hash: string) {
  return <span className="font-mono text-[9px] text-emerald-400 bg-emerald-900/20 px-1.5 py-0.5 rounded border border-emerald-800" title={hash}>CRTA·{hash.slice(0, 8)}</span>;
}

function toIso(preset: string): string {
  const p = TIMEFRAME_PRESETS.find(t => t.value === preset);
  if (!p || !p.ms) return new Date(Date.now() - 86_400_000).toISOString();
  return new Date(Date.now() - p.ms).toISOString();
}

interface LogEvent {
  id: number; ts: string; node_id: string; source: string;
  event_type: string; severity: string; effect: string[];
  message: string; crta_hash: string; metadata: unknown;
}

interface ChatMessage { role: "user" | "ai"; content: string; mode?: string }

interface MaintenanceWindow {
  id: number;
  node_id: string;
  maintenance_until: string;
  note: string;
  opened_by: string;
  created_at: string;
  is_active: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function LogAggPage() {
  const [tab, setTab] = useState<"search" | "ai" | "compliance" | "anomalies" | "alerts" | "stats" | "maintenance">("search");

  // Search state (GP-#1859–#1865 LGTF/LGEF/LGPF/LGFS/LGVS/LGCX/LGSH)
  const [timePreset, setTimePreset] = useState("24h");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo,   setCustomTo]   = useState("");
  const [selectedEffects, setSelectedEffects] = useState<string[]>([]);
  const [nodeFilter, setNodeFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // AI chat state (GP-#1866–#1868 LGAI/LGCA/LGIM)
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatMode, setChatMode] = useState<"qa" | "causal" | "impact">("qa");
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Alert creation state (GP-#1878 LGAL)
  const [alertForm, setAlertForm] = useState({ name: "", eventType: "", severity: "", threshold: "5", windowMin: "15", action: "log", webhookUrl: "" });

  // Maintenance window state (GP-#1884 LGMW-CR)
  const [maintForm, setMaintForm] = useState({ nodeId: "", durationMin: "60", note: "" });

  // Ingest demo state (GP-#1854 LGSR)
  const [ingestJson, setIngestJson] = useState(`[
  {
    "nodeId": "pi-node-001",
    "source": "pi-fleet",
    "eventType": "rejected-packet",
    "severity": "warn",
    "effect": ["network"],
    "message": "Packet rejected from 192.168.1.200:4444 → port 22 (SSH brute-force pattern)",
    "ts": "${new Date().toISOString()}"
  }
]`);

  const qc = useQueryClient();
  const fromIso = timePreset === "custom" ? customFrom : toIso(timePreset);
  const toIso2  = timePreset === "custom" ? customTo   : new Date().toISOString();

  // ── Search query (GP-#1859–#1865) ──────────────────────────────────────────
  const { data: searchData, isFetching: searching, refetch: runSearch } = useQuery({
    queryKey: ["log-agg-search", fromIso, toIso2, selectedEffects, nodeFilter, severityFilter, searchQ],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (fromIso) p.set("from", fromIso);
      if (toIso2)  p.set("to", toIso2);
      if (selectedEffects.length === 1) p.set("eventType", selectedEffects[0]);
      if (nodeFilter)    p.set("nodeId", nodeFilter);
      if (severityFilter) p.set("severity", severityFilter);
      if (searchQ)       p.set("q", searchQ);
      p.set("limit", "200");
      const r = await fetch(`${API()}/api/log-agg/search?${p}`, { headers: apiHeaders() });
      return r.json() as Promise<{ ok: boolean; events: LogEvent[]; total: number; receipt: Record<string, unknown> }>;
    },
    staleTime: 30_000,
  });

  // ── Stats query (GP-#1883 LGDV) ──────────────────────────────────────────
  const { data: statsData } = useQuery({
    queryKey: ["log-agg-stats", fromIso, toIso2],
    queryFn: async () => {
      const p = new URLSearchParams({ from: fromIso, to: toIso2 });
      const r = await fetch(`${API()}/api/log-agg/stats?${p}`, { headers: apiHeaders() });
      return r.json() as Promise<{ ok: boolean; total: number; bySeverity: { severity: string; count: number }[]; byType: { eventType: string; count: number }[]; byNode: { nodeId: string; count: number }[]; retention: { tier: string; count: number }[] }>;
    },
    staleTime: 60_000,
  });

  // ── Anomaly query (GP-#1869 LGML) ──────────────────────────────────────────
  const { data: anomalyData, isFetching: loadingAnomalies } = useQuery({
    queryKey: ["log-agg-anomalies", fromIso, toIso2, nodeFilter],
    queryFn: async () => {
      const p = new URLSearchParams({ from: fromIso, to: toIso2 });
      if (nodeFilter) p.set("nodeId", nodeFilter);
      const r = await fetch(`${API()}/api/log-agg/anomalies?${p}`, { headers: apiHeaders() });
      return r.json() as Promise<{ ok: boolean; anomalies: { nodeId: string; eventType: string; hour: string; count: number; z: number; baseline: { mean: number; stddev: number } }[]; count: number }>;
    },
    staleTime: 60_000,
    enabled: tab === "anomalies",
  });

  // ── Compliance query (GP-#1872–#1877) ──────────────────────────────────────
  const { data: compData, isFetching: loadingComp } = useQuery({
    queryKey: ["log-agg-compliance", fromIso, toIso2],
    queryFn: async () => {
      const p = new URLSearchParams({ from: fromIso, to: toIso2 });
      const r = await fetch(`${API()}/api/log-agg/compliance?${p}`, { headers: apiHeaders() });
      return r.json() as Promise<{
        ok: boolean;
        mappings: { eventType: string; count: number; citations: { reg: string; citation: string; domain: string }[] }[];
        regulationSummary: Record<string, number>;
        maintenanceExcluded: { eventType: string; count: number; nodeIds: string }[];
      }>;
    },
    staleTime: 60_000,
    enabled: tab === "compliance",
  });

  // ── Alerts query (GP-#1878 LGAL) ──────────────────────────────────────────
  const { data: alertsData } = useQuery({
    queryKey: ["log-agg-alerts"],
    queryFn: async () => {
      const r = await fetch(`${API()}/api/log-agg/alerts`, { headers: apiHeaders() });
      return r.json() as Promise<{ ok: boolean; alerts: Record<string, unknown>[] }>;
    },
    staleTime: 60_000,
    enabled: tab === "alerts",
  });

  // ── AI Q&A mutation (GP-#1866–#1868) ──────────────────────────────────────
  const aiMutation = useMutation({
    mutationFn: async ({ q, mode }: { q: string; mode: string }) => {
      const r = await fetch(`${API()}/api/log-agg/query`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ question: q, from: fromIso, to: toIso2, nodeId: nodeFilter || undefined, mode }),
      });
      return r.json() as Promise<{ ok: boolean; answer: string; eventsAnalyzed: number; receipt: Record<string, unknown> }>;
    },
    onSuccess: (data) => {
      setChat(c => [...c, { role: "ai", content: data.answer, mode: chatMode }]);
    },
  });

  // ── Ingest mutation (GP-#1854–#1857) ──────────────────────────────────────
  const ingestMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const r = await fetch(`${API()}/api/log-agg/ingest`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify(body),
      });
      return r.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["log-agg-search"] }); qc.invalidateQueries({ queryKey: ["log-agg-stats"] }); },
  });

  // ── Alert creation mutation (GP-#1878) ────────────────────────────────────
  const alertMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const r = await fetch(`${API()}/api/log-agg/alerts`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify(body),
      });
      return r.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["log-agg-alerts"] }),
  });

  // ── Maintenance window queries + mutations (GP-#1884 LGMW-CR) ─────────────
  const { data: maintData, isFetching: loadingMaint } = useQuery({
    queryKey: ["log-agg-maintenance"],
    queryFn: async () => {
      const r = await fetch(`${API()}/api/log-agg/maintenance`, { headers: apiHeaders() });
      return r.json() as Promise<{ ok: boolean; windows: MaintenanceWindow[] }>;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const openMaintMutation = useMutation({
    mutationFn: async (body: { nodeId: string; durationMin: number; note: string }) => {
      const r = await fetch(`${API()}/api/log-agg/maintenance/${encodeURIComponent(body.nodeId)}`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ durationMin: body.durationMin, note: body.note }),
      });
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["log-agg-maintenance"] });
      setMaintForm({ nodeId: "", durationMin: "60", note: "" });
    },
  });

  const closeMaintMutation = useMutation({
    mutationFn: async (nodeId: string) => {
      const r = await fetch(`${API()}/api/log-agg/maintenance/${encodeURIComponent(nodeId)}`, {
        method: "DELETE",
        headers: apiHeaders(),
      });
      return r.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["log-agg-maintenance"] }),
  });

  // Scroll AI chat
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chat]);

  function sendChat() {
    if (!chatInput.trim()) return;
    setChat(c => [...c, { role: "user", content: chatInput }]);
    aiMutation.mutate({ q: chatInput, mode: chatMode });
    setChatInput("");
  }

  const events = searchData?.events ?? [];
  const total  = searchData?.total ?? 0;

  // ─── RENDER ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="border-b border-slate-800 bg-slate-900/60 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Layers className="w-5 h-5 text-amber-400" />
              <h1 className="text-lg font-bold text-white tracking-tight">Log Aggregation &amp; Intelligence</h1>
              <span className="text-[9px] font-bold px-1.5 py-0.5 bg-amber-700/80 text-amber-200 rounded uppercase tracking-wide">FAM-LAG</span>
            </div>
            <p className="text-slate-400 text-xs">GP-#1854–#1883 · 30 inventions · Search by timeframe or effect · AI Q&amp;A · Compliance mapping · Anomaly detection</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {statsData?.total != null && (
              <span className="text-xs text-slate-400 font-mono">
                {statsData.total.toLocaleString()} events in window
              </span>
            )}
            <button onClick={() => { qc.invalidateQueries({ queryKey: ["log-agg-search"] }); qc.invalidateQueries({ queryKey: ["log-agg-stats"] }); }}
              className="flex items-center gap-1 text-xs px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700">
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col gap-5">
        {/* ── Timeframe + Effect Filters ──────────────────────────────────── */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          {/* Timeframe row — LGTF-CR GP-#1859 */}
          <div className="flex items-center gap-2 flex-wrap">
            <Clock className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wide mr-1">Timeframe</span>
            {TIMEFRAME_PRESETS.map(t => (
              <button key={t.value}
                onClick={() => setTimePreset(t.value)}
                className={`text-xs px-3 py-1 rounded border transition-colors ${timePreset === t.value ? "bg-amber-700/60 border-amber-600 text-amber-200" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500"}`}>
                {t.label}
              </button>
            ))}
            {timePreset === "custom" && (
              <div className="flex items-center gap-2 ml-2">
                <input type="datetime-local" value={customFrom} onChange={e => setCustomFrom(e.target.value)}
                  className="text-xs bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200" />
                <span className="text-slate-500 text-xs">to</span>
                <input type="datetime-local" value={customTo} onChange={e => setCustomTo(e.target.value)}
                  className="text-xs bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200" />
              </div>
            )}
          </div>

          {/* Effect chips — LGEF-CR GP-#1860 */}
          <div className="flex items-center gap-2 flex-wrap">
            <Zap className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wide mr-1">Effect</span>
            {EFFECT_CHIPS.map(c => {
              const active = selectedEffects.includes(c.value);
              return (
                <button key={c.value}
                  onClick={() => setSelectedEffects(prev => prev.includes(c.value) ? prev.filter(x => x !== c.value) : [...prev, c.value])}
                  className={`text-xs px-2.5 py-1 rounded border transition-colors ${active ? "bg-amber-700/60 border-amber-600 text-amber-100" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500"}`}>
                  {c.label}
                </button>
              );
            })}
            {selectedEffects.length > 0 && (
              <button onClick={() => setSelectedEffects([])} className="text-xs text-slate-500 hover:text-slate-300 ml-1">clear</button>
            )}
          </div>

          {/* Search + node + severity — LGFS-CR GP-#1862 + LGSH-CR GP-#1865 */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex-1 min-w-[220px] relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <input
                value={searchDraft}
                onChange={e => setSearchDraft(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") { setSearchQ(searchDraft); runSearch(); } }}
                placeholder="Search log messages… (Enter to search)"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-700"
              />
            </div>
            <input value={nodeFilter} onChange={e => setNodeFilter(e.target.value)}
              placeholder="Node ID filter"
              className="text-xs bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-slate-200 placeholder-slate-500 w-40 focus:outline-none focus:border-amber-700" />
            <select value={severityFilter} onChange={e => setSeverityFilter(e.target.value)}
              className="text-xs bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-slate-400">
              <option value="">All severities</option>
              {["info","warn","error","critical"].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <button onClick={() => { setSearchQ(searchDraft); runSearch(); }}
              className="flex items-center gap-1 text-xs px-4 py-1.5 rounded bg-amber-700 hover:bg-amber-600 text-white font-bold">
              <Search className="w-3 h-3" /> Search
            </button>
          </div>
        </div>

        {/* ── Tab nav ─────────────────────────────────────────────────────── */}
        <div className="flex gap-1 border-b border-slate-800 flex-wrap">
          {([
            ["search",      <Search className="w-3.5 h-3.5" />,      "Search"],
            ["ai",          <Brain className="w-3.5 h-3.5" />,       "AI Query"],
            ["compliance",  <Shield className="w-3.5 h-3.5" />,      "Compliance"],
            ["anomalies",   <Activity className="w-3.5 h-3.5" />,    "Anomalies"],
            ["alerts",      <Bell className="w-3.5 h-3.5" />,        "Alerts"],
            ["stats",       <BarChart3 className="w-3.5 h-3.5" />,   "Stats"],
            ["maintenance", <Wrench className="w-3.5 h-3.5" />,      "Maintenance"],
          ] as const).map(([id, icon, label]) => {
            const activeWindows = (maintData?.windows ?? []).filter(w => w.is_active).length;
            return (
              <button key={id} onClick={() => setTab(id as typeof tab)}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-medium border-b-2 transition-colors ${tab === id ? "border-amber-500 text-amber-300" : "border-transparent text-slate-500 hover:text-slate-300"}`}>
                {icon}{label}
                {id === "maintenance" && activeWindows > 0 && (
                  <span className="ml-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-teal-700/80 text-teal-200 border border-teal-600">{activeWindows}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* ── SEARCH TAB ──────────────────────────────────────────────────── */}
        {tab === "search" && (
          <div className="flex flex-col gap-3">
            {searching && <div className="text-xs text-slate-500 animate-pulse">Searching {total > 0 ? total : "…"} events…</div>}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">{total.toLocaleString()} events matched</span>
              {searchData?.receipt && (
                <span className="text-[9px] font-mono text-emerald-500">LGTF-CR·{String(searchData.receipt.hash).slice(0, 8)}</span>
              )}
            </div>
            {events.length === 0 && !searching && (
              <div className="text-center py-16 text-slate-600 text-sm">
                No events in the selected window. Use the ingest demo below or send events via POST /api/log-agg/ingest.
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              {events.map(ev => (
                <div key={ev.id} className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
                  <div
                    className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-800/60"
                    onClick={() => setExpandedId(expandedId === ev.id ? null : ev.id)}>
                    <span className="font-mono text-[10px] text-slate-500 w-40 flex-shrink-0">{ev.ts.slice(0, 19).replace("T", " ")}</span>
                    {severityBadge(ev.severity)}
                    <span className="text-xs text-amber-400 font-mono w-28 flex-shrink-0 truncate">{ev.node_id}</span>
                    <span className="text-xs text-slate-300 font-medium w-36 flex-shrink-0">{ev.event_type}</span>
                    <span className="text-xs text-slate-400 flex-1 truncate">{ev.message}</span>
                    {(ev.metadata as Record<string, unknown>)?.planned_maintenance === true && (
                      <span className="flex-shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded border bg-teal-900/40 border-teal-700 text-teal-300 flex items-center gap-1">
                        <Wrench className="w-2.5 h-2.5" />MAINT
                      </span>
                    )}
                    {ev.crta_hash && crtaChip(ev.crta_hash)}
                    {expandedId === ev.id ? <ChevronDown className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />}
                  </div>
                  {expandedId === ev.id && (
                    <div className="border-t border-slate-800 px-4 py-3 bg-slate-900/50 text-xs">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                        <div><span className="text-slate-500">Node</span><div className="text-amber-400 font-mono">{ev.node_id}</div></div>
                        <div><span className="text-slate-500">Source</span><div className="text-slate-300">{ev.source}</div></div>
                        <div><span className="text-slate-500">Effects</span><div className="text-sky-400">{ev.effect?.join(", ") || "—"}</div></div>
                        <div><span className="text-slate-500">Compliance</span><div className="text-emerald-400">{getComplianceMappings(ev.event_type).slice(0, 1).map(c => c.reg).join(", ")}</div></div>
                      </div>
                      <div className="font-mono text-slate-300 text-[11px] bg-slate-950 px-3 py-2 rounded border border-slate-800 mb-2">{ev.message}</div>
                      {!!ev.metadata && Object.keys(ev.metadata as object).length > 0 && (
                        <pre className="text-[10px] text-slate-500 bg-slate-950 px-3 py-2 rounded border border-slate-800 overflow-x-auto">{JSON.stringify(ev.metadata, null, 2)}</pre>
                      )}
                      <div className="flex gap-2 mt-2">
                        <button
                          onClick={() => { setTab("ai"); setChatInput(`What caused event #${ev.id}: "${ev.message}" on ${ev.node_id} at ${ev.ts}?`); setChatMode("causal"); }}
                          className="text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-400 border border-slate-700">
                          <GitBranch className="w-3 h-3 inline mr-1" />Causal chain
                        </button>
                        <button
                          onClick={() => { setTab("ai"); setChatInput(`What impact did event #${ev.id}: "${ev.message}" on ${ev.node_id} have?`); setChatMode("impact"); }}
                          className="text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700">
                          <Zap className="w-3 h-3 inline mr-1" />Impact analysis
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* ── Ingest demo panel (LGSR-CR GP-#1854) ── */}
            <div className="mt-4 border border-slate-800 rounded-xl bg-slate-900 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Download className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-slate-200">Ingest Events</span>
                <span className="text-[9px] font-mono text-amber-500">LGSR-CR GP-#1854</span>
                <span className="text-xs text-slate-500 ml-2">POST /api/log-agg/ingest · accepts array of events</span>
              </div>
              <textarea
                value={ingestJson}
                onChange={e => setIngestJson(e.target.value)}
                rows={8}
                className="w-full font-mono text-[11px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-300 focus:outline-none focus:border-amber-700"
              />
              <div className="flex items-center gap-3 mt-2">
                <button
                  onClick={() => {
                    try { ingestMutation.mutate(JSON.parse(ingestJson)); } catch { alert("Invalid JSON"); }
                  }}
                  disabled={ingestMutation.isPending}
                  className="text-xs px-4 py-1.5 rounded bg-amber-700 hover:bg-amber-600 text-white font-bold disabled:opacity-50">
                  {ingestMutation.isPending ? "Ingesting…" : "Ingest Events"}
                </button>
                {ingestMutation.isSuccess && (
                  <span className="text-xs text-emerald-400">✓ Inserted {(ingestMutation.data as { inserted: number }).inserted} event(s) · {crtaChip((ingestMutation.data as { receipt: { batchCrta: string } }).receipt.batchCrta ?? "")}</span>
                )}
                {ingestMutation.isError && <span className="text-xs text-red-400">Error: {(ingestMutation.error as Error).message}</span>}
              </div>
              <p className="text-[10px] text-slate-600 mt-2">
                {`Or from a Pi: curl -X POST <API_BASE>/api/log-agg/ingest -H 'Content-Type: application/json' -d '[{...}]'`}
              </p>
            </div>
          </div>
        )}

        {/* ── AI Q&A TAB (GP-#1866–#1868 LGAI/LGCA/LGIM) ─────────────────── */}
        {tab === "ai" && (
          <div className="flex flex-col gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Brain className="w-4 h-4 text-violet-400" />
                <span className="text-sm font-bold text-slate-200">AI Log Intelligence</span>
                <div className="flex gap-1 ml-auto">
                  {([
                    ["qa",     "Q&A",          "LGAI-CR GP-#1866"],
                    ["causal", "Causal Chain", "LGCA-CR GP-#1867"],
                    ["impact", "Impact Map",   "LGIM-CR GP-#1868"],
                  ] as const).map(([m, label, gp]) => (
                    <button key={m} onClick={() => setChatMode(m)}
                      className={`text-xs px-3 py-1 rounded border transition-colors ${chatMode === m ? "bg-violet-800/60 border-violet-600 text-violet-200" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"}`}
                      title={gp}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {chat.length === 0 && (
                <div className="text-slate-600 text-xs text-center py-8">
                  Ask anything about your logs. Examples:<br />
                  <span className="text-slate-500">"What problems did the rejected packets cause?" · "Which node had the most auth failures?" · "What caused the anomaly at 14:00?"</span>
                </div>
              )}

              <div className="flex flex-col gap-3 mb-4 max-h-96 overflow-y-auto">
                {chat.map((m, i) => (
                  <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] rounded-xl px-4 py-2.5 text-xs leading-relaxed ${m.role === "user" ? "bg-amber-800/40 border border-amber-700 text-amber-100" : "bg-slate-800 border border-slate-700 text-slate-200"}`}>
                      {m.role === "ai" && m.mode && (
                        <div className="text-[9px] font-mono text-violet-400 mb-1">
                          {m.mode === "causal" ? "LGCA-CR GP-#1867" : m.mode === "impact" ? "LGIM-CR GP-#1868" : "LGAI-CR GP-#1866"}
                        </div>
                      )}
                      <pre className="whitespace-pre-wrap font-sans">{m.content}</pre>
                    </div>
                  </div>
                ))}
                {aiMutation.isPending && (
                  <div className="flex justify-start">
                    <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-violet-400 animate-pulse">Analyzing {timePreset} of logs…</div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div className="flex gap-2">
                <input
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); } }}
                  placeholder={`Ask about your logs… (${chatMode === "causal" ? "causal analysis" : chatMode === "impact" ? "impact analysis" : "general Q&A"})`}
                  className="flex-1 text-xs bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-violet-600"
                />
                <button onClick={sendChat} disabled={aiMutation.isPending || !chatInput.trim()}
                  className="p-2 rounded-lg bg-violet-700 hover:bg-violet-600 text-white disabled:opacity-50">
                  <Send className="w-4 h-4" />
                </button>
              </div>
              {chat.length > 0 && <button onClick={() => setChat([])} className="mt-2 text-[10px] text-slate-600 hover:text-slate-400">Clear conversation</button>}
            </div>
          </div>
        )}

        {/* ── COMPLIANCE TAB (GP-#1872–#1877) ──────────────────────────────── */}
        {tab === "compliance" && (
          <div className="flex flex-col gap-4">
            {loadingComp && <div className="text-xs text-slate-500 animate-pulse">Mapping log events to regulatory citations…</div>}
            {compData?.regulationSummary && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {Object.entries(compData.regulationSummary).sort((a, b) => b[1] - a[1]).map(([reg, count]) => (
                  <div key={reg} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                    <div className="text-xs font-bold text-emerald-400">{reg}</div>
                    <div className="text-2xl font-bold text-white mt-1">{count.toLocaleString()}</div>
                    <div className="text-[10px] text-slate-500">events mapped</div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-3">
              {(compData?.mappings ?? []).map(m => (
                <div key={m.eventType} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-slate-200">{m.eventType}</span>
                    <span className="text-xs text-slate-500">{m.count.toLocaleString()} events</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    {m.citations.map((c, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-900/40 border border-emerald-800 text-emerald-400 w-24 flex-shrink-0 text-center">{c.reg}</span>
                        <span className="text-slate-300">{c.citation}</span>
                        <span className={`text-[9px] ml-auto px-1.5 py-0.5 rounded ${
                          c.domain === "nuclear" ? "bg-red-900/40 text-red-400 border border-red-800" :
                          c.domain === "cmmc"    ? "bg-blue-900/40 text-blue-400 border border-blue-800" :
                          c.domain === "ot"      ? "bg-teal-900/40 text-teal-400 border border-teal-800" :
                          "bg-slate-800 text-slate-400 border border-slate-700"
                        }`}>{c.domain}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {!loadingComp && !compData?.mappings?.length && (
                <div className="text-center py-12 text-slate-600 text-sm">No events in window. Ingest some events first.</div>
              )}
            </div>
            {/* LGMW-CR: maintenance-excluded events (separate from gap analysis) */}
            {(compData?.maintenanceExcluded ?? []).length > 0 && (
              <div className="bg-teal-950/30 border border-teal-800/50 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Wrench className="w-4 h-4 text-teal-400" />
                  <span className="text-sm font-bold text-teal-200">Planned Maintenance — Excluded from Gap Analysis</span>
                  <span className="text-[9px] font-mono text-teal-600 ml-1">LGMW-CR GP-#1884</span>
                  <span className="ml-auto text-xs text-teal-400">
                    {(compData?.maintenanceExcluded ?? []).reduce((a, e) => a + e.count, 0)} events suppressed
                  </span>
                </div>
                <p className="text-xs text-teal-300/60 mb-3">
                  These events occurred during a declared maintenance window and are not counted in the compliance
                  regulation summary above. They are logged in full for audit purposes.
                </p>
                <div className="flex flex-col gap-1.5">
                  {(compData?.maintenanceExcluded ?? []).map((m, i) => (
                    <div key={i} className="flex items-center gap-3 text-xs">
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-900/50 border border-teal-700 text-teal-300 w-24 text-center flex-shrink-0">
                        {m.eventType}
                      </span>
                      <span className="text-teal-300/70">{m.count} event{m.count !== 1 ? "s" : ""}</span>
                      {m.nodeIds && <span className="text-slate-500 font-mono text-[10px]">nodes: {m.nodeIds}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <a href={`${API()}/api/log-agg/export/oscal?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso2)}&format=oscal`}
                download className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-700">
                <FileText className="w-3.5 h-3.5" /> Export OSCAL AU Evidence
              </a>
              <a href={`${API()}/api/log-agg/export/oscal?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso2)}&format=splunk`}
                download className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-slate-800 hover:bg-slate-700 text-white border border-slate-700">
                <Download className="w-3.5 h-3.5" /> Export SIEM NDJSON
              </a>
            </div>
          </div>
        )}

        {/* ── MAINTENANCE TAB (GP-#1884 LGMW-CR) ──────────────────────────── */}
        {tab === "maintenance" && (
          <div className="flex flex-col gap-4">
            {/* Header explanation */}
            <div className="bg-teal-950/40 border border-teal-800/60 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <Wrench className="w-5 h-5 text-teal-400 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-bold text-teal-200">Planned Maintenance Windows</span>
                    <span className="text-[9px] font-mono text-teal-500">LGMW-CR GP-#1884</span>
                  </div>
                  <p className="text-xs text-teal-300/70 leading-relaxed">
                    During a Pi hot-swap, the hub logs node-offline and heartbeat-lapse events which the CMMC-Pi
                    would otherwise flag as compliance gaps. Mark a maintenance window before unplugging the Pi —
                    events of those types are tagged <code className="font-mono text-teal-300">planned_maintenance: true</code> and
                    skipped by the CMMC gap analysis so no false POAM items are created.
                    Close the window once the replacement Pi is online.
                  </p>
                </div>
              </div>
            </div>

            {/* Open a maintenance window form */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <PauseCircle className="w-4 h-4 text-teal-400" />
                <span className="text-sm font-bold text-slate-200">Mark Maintenance Window</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                <div>
                  <label className="text-[10px] text-slate-500 block mb-1">Node ID</label>
                  <input
                    value={maintForm.nodeId}
                    onChange={e => setMaintForm(f => ({ ...f, nodeId: e.target.value }))}
                    placeholder="e.g. pi-node-042"
                    className="w-full text-xs bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 block mb-1">Duration (minutes)</label>
                  <input
                    type="number" min={1} max={1440}
                    value={maintForm.durationMin}
                    onChange={e => setMaintForm(f => ({ ...f, durationMin: e.target.value }))}
                    className="w-full text-xs bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 block mb-1">Note (optional)</label>
                  <input
                    value={maintForm.note}
                    onChange={e => setMaintForm(f => ({ ...f, note: e.target.value }))}
                    placeholder="e.g. Hot-swap PenTest-Pi → PostQuantum-Pi"
                    className="w-full text-xs bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>
              <button
                onClick={() => openMaintMutation.mutate({ nodeId: maintForm.nodeId, durationMin: parseInt(maintForm.durationMin, 10) || 60, note: maintForm.note })}
                disabled={openMaintMutation.isPending || !maintForm.nodeId.trim()}
                className="flex items-center gap-2 text-xs px-4 py-1.5 rounded bg-teal-700 hover:bg-teal-600 text-white font-bold disabled:opacity-50">
                <PauseCircle className="w-3.5 h-3.5" />
                {openMaintMutation.isPending ? "Opening…" : "Open Maintenance Window"}
              </button>
              {openMaintMutation.isSuccess && (
                <span className="ml-3 text-xs text-teal-400">
                  ✓ Window open until {new Date((openMaintMutation.data as { maintenanceUntil: string }).maintenanceUntil).toLocaleTimeString()}
                </span>
              )}
              {openMaintMutation.isError && (
                <span className="ml-3 text-xs text-red-400">Error: {(openMaintMutation.error as Error).message}</span>
              )}
            </div>

            {/* Active + recent windows */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wide">Maintenance Windows</span>
                {loadingMaint && <span className="text-[10px] text-slate-600 animate-pulse">Loading…</span>}
              </div>

              {(maintData?.windows ?? []).length === 0 && !loadingMaint && (
                <div className="text-center py-10 text-slate-600 text-sm">
                  No maintenance windows on record. Mark one above before unplugging a Pi.
                </div>
              )}

              {(maintData?.windows ?? []).map(w => (
                <div key={w.id} className={`rounded-xl border px-4 py-3 flex items-center gap-4 ${w.is_active ? "bg-teal-950/30 border-teal-800/60" : "bg-slate-900 border-slate-800 opacity-60"}`}>
                  <div className="flex-shrink-0">
                    {w.is_active
                      ? <PauseCircle className="w-5 h-5 text-teal-400" />
                      : <CheckCircle2 className="w-5 h-5 text-slate-500" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs font-bold font-mono text-amber-400">{w.node_id}</span>
                      {w.is_active
                        ? <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-800/60 border border-teal-700 text-teal-300">ACTIVE</span>
                        : <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-500">CLOSED</span>
                      }
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Until <span className="text-teal-300">{new Date(w.maintenance_until).toLocaleString()}</span>
                      {w.note && <> · <span className="text-slate-300 italic">{w.note}</span></>}
                    </div>
                    <div className="text-[9px] text-slate-600 mt-0.5">
                      Opened by {w.opened_by} · {new Date(w.created_at).toLocaleString()}
                    </div>
                  </div>
                  {w.is_active && (
                    <button
                      onClick={() => closeMaintMutation.mutate(w.node_id)}
                      disabled={closeMaintMutation.isPending}
                      className="flex items-center gap-1.5 text-[10px] px-3 py-1.5 rounded bg-slate-800 hover:bg-red-900/40 hover:border-red-700 text-slate-400 hover:text-red-300 border border-slate-700 transition-colors disabled:opacity-50"
                      title="Close maintenance window — new node is online">
                      <XCircle className="w-3 h-3" />Close Window
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* How it works */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-500 leading-relaxed">
              <div className="font-bold text-slate-400 mb-2 text-[11px] uppercase tracking-wide">How maintenance tagging works</div>
              <ol className="list-decimal list-inside space-y-1">
                <li>Open a window for the node being unplugged (before pulling the cable).</li>
                <li><code className="font-mono text-slate-400">node-offline</code>, <code className="font-mono text-slate-400">heartbeat-lapse</code>, and related event types ingested during the window are tagged <code className="font-mono text-teal-400">planned_maintenance: true</code> in the audit log metadata.</li>
                <li>The CMMC compliance view skips <code className="font-mono text-slate-400">planned_maintenance: true</code> events — they appear in a separate "Maintenance-Excluded" section instead of the gap analysis.</li>
                <li>Once the replacement Pi joins under its new node ID and is healthy, close the old node's window here.</li>
                <li>Non-maintenance event types (auth failures, policy violations, etc.) are <strong className="text-slate-300">never</strong> suppressed, even when the node is in a window.</li>
              </ol>
            </div>
          </div>
        )}

        {/* ── ANOMALIES TAB (GP-#1869–#1870 LGML/LGSP) ───────────────────── */}
        {tab === "anomalies" && (
          <div className="flex flex-col gap-4">
            {loadingAnomalies && <div className="text-xs text-slate-500 animate-pulse">Running Z-score anomaly detection (LGML-CR GP-#1869)…</div>}
            {anomalyData && (
              <>
                <div className="flex items-center gap-3">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col items-center w-32">
                    <div className="text-2xl font-bold text-amber-400">{anomalyData.count}</div>
                    <div className="text-[10px] text-slate-500">anomalies detected</div>
                  </div>
                  <p className="text-xs text-slate-400 flex-1">
                    Z-score deviation from per-node per-event-type baseline. Events with Z ≥ 2.5 are flagged.
                    Requires ≥ 3 hourly samples per node+eventType to compute a baseline.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {anomalyData.anomalies.map((a, i) => (
                    <div key={i} className="bg-slate-900 border border-amber-900/50 rounded-xl px-4 py-3 flex items-center gap-4">
                      <div className="w-14 text-center">
                        <div className={`text-xl font-bold ${a.z > 4 ? "text-red-400" : a.z > 3 ? "text-orange-400" : "text-amber-400"}`}>{a.z.toFixed(1)}σ</div>
                        <div className="text-[9px] text-slate-500">Z-score</div>
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-xs font-bold text-slate-200">{a.eventType}</span>
                          <span className="text-[10px] font-mono text-amber-400">{a.nodeId}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">{a.hour.slice(0, 16)} · {a.count} events (baseline: {a.baseline.mean.toFixed(1)} ± {a.baseline.stddev.toFixed(1)} / hr)</div>
                      </div>
                      <AlertTriangle className={`w-4 h-4 flex-shrink-0 ${a.z > 4 ? "text-red-400" : "text-amber-400"}`} />
                    </div>
                  ))}
                  {anomalyData.anomalies.length === 0 && <div className="text-center py-12 text-slate-600 text-sm">No anomalies detected in this window. More events needed for baseline computation.</div>}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── ALERTS TAB (GP-#1878–#1879 LGAL/LGWH) ──────────────────────── */}
        {tab === "alerts" && (
          <div className="flex flex-col gap-4">
            {/* Create alert form */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Bell className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-slate-200">Create Alert Rule</span>
                <span className="text-[9px] font-mono text-amber-500">LGAL-CR GP-#1878</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-3">
                {[
                  ["Name", "name", "text", "Alert name…"],
                  ["Event Type", "eventType", "text", "rejected-packet…"],
                  ["Severity", "severity", "text", "warn / error / critical"],
                  ["Threshold", "threshold", "number", "5"],
                  ["Window (min)", "windowMin", "number", "15"],
                  ["Webhook URL", "webhookUrl", "text", "https://hooks.slack.com/…"],
                ].map(([label, field, type, ph]) => (
                  <div key={field}>
                    <label className="text-[10px] text-slate-500 block mb-1">{label}</label>
                    <input type={type} placeholder={ph}
                      value={alertForm[field as keyof typeof alertForm]}
                      onChange={e => setAlertForm(f => ({ ...f, [field]: e.target.value }))}
                      className="w-full text-xs bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-700" />
                  </div>
                ))}
              </div>
              <button
                onClick={() => alertMutation.mutate(alertForm)}
                disabled={alertMutation.isPending || !alertForm.name.trim()}
                className="text-xs px-4 py-1.5 rounded bg-amber-700 hover:bg-amber-600 text-white font-bold disabled:opacity-50">
                {alertMutation.isPending ? "Creating…" : "Create Alert Rule"}
              </button>
              {alertMutation.isSuccess && <span className="ml-3 text-xs text-emerald-400">✓ Alert rule created</span>}
            </div>

            {/* Alert list */}
            <div className="flex flex-col gap-2">
              {(alertsData?.alerts ?? []).map((a, i) => (
                <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex items-center gap-4">
                  <Bell className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <div className="flex-1">
                    <div className="text-xs font-bold text-slate-200">{String(a.name)}</div>
                    <div className="text-[10px] text-slate-500">
                      {a.event_type ? `type: ${a.event_type}` : "any type"} · {a.severity ? `severity: ${a.severity}` : "any severity"} · threshold: {String(a.threshold)} in {String(a.window_min)}min
                    </div>
                  </div>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded border ${a.action === "webhook" ? "bg-sky-900/40 border-sky-800 text-sky-400" : "bg-slate-800 border-slate-700 text-slate-400"}`}>{String(a.action)}</span>
                </div>
              ))}
              {!alertsData?.alerts?.length && <div className="text-center py-8 text-slate-600 text-sm">No alert rules configured.</div>}
            </div>
          </div>
        )}

        {/* ── STATS TAB (GP-#1883 LGDV + GP-#1882 LGRT) ──────────────────── */}
        {tab === "stats" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* By severity */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-xs font-bold text-slate-300 mb-3 flex items-center gap-1.5"><Filter className="w-3.5 h-3.5 text-amber-400" />By Severity</div>
              {(statsData?.bySeverity ?? []).map(s => (
                <div key={s.severity} className="flex items-center gap-2 mb-2">
                  <span className="w-16 text-[11px]">{severityBadge(s.severity)}</span>
                  <div className="flex-1 bg-slate-800 rounded-full h-2">
                    <div className="h-2 rounded-full bg-amber-600" style={{ width: `${Math.min(100, (s.count / (statsData?.total ?? 1)) * 100)}%` }} />
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 w-12 text-right">{s.count.toLocaleString()}</span>
                </div>
              ))}
            </div>

            {/* By event type */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-xs font-bold text-slate-300 mb-3 flex items-center gap-1.5"><Zap className="w-3.5 h-3.5 text-amber-400" />Top Event Types</div>
              {(statsData?.byType ?? []).slice(0, 8).map(t => (
                <div key={t.eventType} className="flex items-center gap-2 mb-1.5">
                  <span className="text-[11px] text-slate-400 w-40 truncate">{t.eventType}</span>
                  <div className="flex-1 bg-slate-800 rounded-full h-1.5">
                    <div className="h-1.5 rounded-full bg-sky-600" style={{ width: `${Math.min(100, (t.count / ((statsData?.byType?.[0]?.count ?? 1)))*100)}%` }} />
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 w-10 text-right">{t.count}</span>
                </div>
              ))}
            </div>

            {/* By node */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-xs font-bold text-slate-300 mb-3 flex items-center gap-1.5"><Activity className="w-3.5 h-3.5 text-amber-400" />By Node (LGSH-CR GP-#1865)</div>
              {(statsData?.byNode ?? []).slice(0, 8).map(n => (
                <div key={n.nodeId} className="flex items-center gap-2 mb-1.5">
                  <span className="text-[11px] font-mono text-amber-400 w-40 truncate">{n.nodeId}</span>
                  <div className="flex-1 bg-slate-800 rounded-full h-1.5">
                    <div className="h-1.5 rounded-full bg-amber-600" style={{ width: `${Math.min(100, (n.count / ((statsData?.byNode?.[0]?.count ?? 1)))*100)}%` }} />
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 w-10 text-right">{n.count}</span>
                </div>
              ))}
            </div>

            {/* Retention tiers — LGRT-CR GP-#1882 */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-xs font-bold text-slate-300 mb-3 flex items-center gap-1.5"><Layers className="w-3.5 h-3.5 text-amber-400" />Retention Tiers (LGRT-CR GP-#1882)</div>
              {(statsData?.retention ?? []).map(r => (
                <div key={r.tier} className="flex items-center gap-3 mb-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded w-12 text-center ${r.tier === "hot" ? "bg-red-900/40 text-red-400 border border-red-800" : r.tier === "warm" ? "bg-amber-900/40 text-amber-400 border border-amber-800" : "bg-slate-800 text-slate-400 border border-slate-700"}`}>{r.tier}</span>
                  <span className="text-xs text-slate-300">{r.count.toLocaleString()} events</span>
                  <span className="text-[10px] text-slate-500">{r.tier === "hot" ? "< 24h" : r.tier === "warm" ? "24h–30d" : "> 30d"}</span>
                </div>
              ))}
              <div className="mt-3 text-[10px] text-slate-600">
                LGRT-CR receipt bound at export time · LGDV-CR GP-#1883 analytics oracle
              </div>
            </div>

            {/* Hourly trend */}
            {(statsData as { byHour?: { hour: string; count: number }[] } | undefined)?.byHour && (
              <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="text-xs font-bold text-slate-300 mb-3">Hourly Event Rate (last 48 h)</div>
                <div className="flex items-end gap-0.5 h-20">
                  {((statsData as { byHour?: { hour: string; count: number }[] }).byHour ?? []).map((h, i) => {
                    const max = Math.max(...(((statsData as { byHour?: { hour: string; count: number }[] }).byHour ?? [])).map(x => x.count), 1);
                    const pct = (h.count / max) * 100;
                    return <div key={i} className="flex-1 bg-amber-600/70 hover:bg-amber-500 rounded-t transition-all cursor-default" style={{ height: `${pct}%` }} title={`${h.hour.slice(0, 13)}: ${h.count}`} />;
                  })}
                </div>
                <div className="text-[9px] text-slate-600 mt-1">Each column = 1 hour · LGDV-CR GP-#1883</div>
              </div>
            )}
          </div>
        )}

        {/* ── Invention grid footer ──────────────────────────────────────────── */}
        <div className="border-t border-slate-800 pt-4 mt-2">
          <div className="text-[10px] text-slate-600 mb-2 font-bold uppercase tracking-wide">FAM-LAG — 30 Inventions · GP-#1854–#1883</div>
          <div className="flex flex-wrap gap-1">
            {[
              ["LGSR","#1854","Log Stream Router"],["LGES","#1855","Log Event Schema"],["LGBD","#1856","Log Batch Deduplicator"],
              ["LGMR","#1857","Log Merkle Root"],["LGSB","#1858","Log Sovereignty Bundle"],["LGTF","#1859","Log Timeframe Filter"],
              ["LGEF","#1860","Log Effect Filter"],["LGPF","#1861","Log Pattern Filter"],["LGFS","#1862","Log Full-Text Search"],
              ["LGVS","#1863","Log Vector Search"],["LGCX","#1864","Log Cross-Correlation"],["LGSH","#1865","Log Shard Handler"],
              ["LGAI","#1866","Log AI Query"],["LGCA","#1867","Log Causal Analyzer"],["LGIM","#1868","Log Impact Mapper"],
              ["LGML","#1869","Log ML Anomaly"],["LGSP","#1870","Log Signature Profile"],["LGRE","#1871","Log Replay Engine"],
              ["LGCM","#1872","Log Compliance Mapper"],["LGNE","#1873","Log NERC CIP Evidence"],["LGNR","#1874","Log NRC Evidence"],
              ["LGCL","#1875","Log CMMC Evidence"],["LGFR","#1876","Log FedRAMP Evidence"],["LGOT","#1877","Log OT Protocol"],
              ["LGAL","#1878","Log Alert Engine"],["LGWH","#1879","Log Webhook Bridge"],["LGSC","#1880","Log SIEM Connector"],
              ["LGEX","#1881","Log OSCAL Export"],["LGRT","#1882","Log Retention Tier"],["LGDV","#1883","Log Dashboard Oracle"],
            ].map(([abbr, gp, name]) => (
              <span key={abbr} title={`${abbr}-CR · GP-${gp} — ${name}`}
                className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-600 hover:text-slate-400 hover:border-slate-600 cursor-default transition-colors">
                {abbr}-CR·{gp}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Local compliance mapping for the expand panel (mirrors server-side)
function getComplianceMappings(eventType: string): { reg: string; citation: string; domain: string }[] {
  const map: Record<string, { reg: string; citation: string; domain: string }[]> = {
    "rejected-packet": [{ reg: "NERC CIP", citation: "CIP-007-6 R1", domain: "network" },{ reg: "FedRAMP", citation: "AU-2", domain: "federal" }],
    "auth-failure":    [{ reg: "CMMC L2", citation: "AU.L2-3.3.1", domain: "cmmc" },{ reg: "NRC", citation: "10 CFR 73.54(c)(2)", domain: "nuclear" }],
    "anomaly":         [{ reg: "CMMC L2", citation: "AU.L2-3.3.5", domain: "cmmc" },{ reg: "IEC 62443", citation: "SR 6.2", domain: "ot" }],
    "config-change":   [{ reg: "NERC CIP", citation: "CIP-010-4 R1", domain: "network" },{ reg: "CMMC L2", citation: "CM.L2-3.4.3", domain: "cmmc" }],
    "malware-detected":[{ reg: "CMMC L2", citation: "SI.L2-3.14.2", domain: "cmmc" },{ reg: "NRC", citation: "10 CFR 73.54(c)(4)", domain: "nuclear" }],
  };
  return map[eventType] ?? [{ reg: "NIST SP 800-92", citation: "§3.1 Log Management Policy", domain: "federal" }];
}
