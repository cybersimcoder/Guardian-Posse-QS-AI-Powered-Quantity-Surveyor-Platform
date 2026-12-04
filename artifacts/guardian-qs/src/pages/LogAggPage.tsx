import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import { OperationalLogExplanation } from "@/components/OperationalLogExplanation";
import { NativeHubLogsPanel } from "@/components/NativeHubLogsPanel";
import { AurVerificationPanel } from "@/components/AurVerificationPanel";
import HubActivityPage from "@/pages/HubActivityPage";
import {
  Search, Filter, Clock, Zap, Brain, Shield, AlertTriangle,
  Download, ChevronDown, ChevronRight, Send, RefreshCw,
  Activity, GitBranch, FileText, Bell, BarChart3, Layers, Wrench,
  HardDrive, Archive, Cpu, Radio, Network, CheckCircle2, Copy, Check,
} from "lucide-react";

// ── FAM-LAG: Log Aggregation, Search & Sift Suite — GP-#1854–#1885 ──────────

// Receipt-type labels for drill-down filter
const RECEIPT_TYPES = [
  { value: "all",  label: "All",  icon: "Layers",  cls: "text-slate-300  bg-slate-800   border-slate-600" },
  { value: "pi",   label: "Pi",   icon: "Cpu",     cls: "text-amber-300  bg-amber-900/40 border-amber-700" },
  { value: "hub",  label: "Hub",  icon: "Network", cls: "text-sky-300    bg-sky-900/40   border-sky-700" },
  { value: "edge", label: "Edge", icon: "Radio",   cls: "text-violet-300 bg-violet-900/40 border-violet-700" },
] as const;
type ReceiptType = "all" | "pi" | "hub" | "edge";

const API = () => getApiBase();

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

interface IngestResponse {
  ok: true;
  inserted: number;
  duplicates: number;
  receipt: { batchCrta: string };
}

/**
 * Reject malformed or error responses before the UI tries to render a receipt.
 * This prevents a rejected ingest (for example, missing Pi auth) from taking
 * down the entire Gather Logs page.
 */
export function validateIngestResponse(payload: unknown, httpOk: boolean): IngestResponse {
  const data = payload as Partial<IngestResponse> & { error?: unknown };
  if (
    !httpOk ||
    data?.ok !== true ||
    typeof data.inserted !== "number" ||
    typeof data.receipt?.batchCrta !== "string"
  ) {
    throw new Error(
      typeof data?.error === "string"
        ? data.error
        : "Log ingest failed before a receipt could be created.",
    );
  }
  return data as IngestResponse;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function LogAggPage() {
  const view = new URLSearchParams(window.location.search).get("view");
  if (view === "aur") return <AurVerificationPanel />;
  if (view === "native") return <NativeHubLogsPanel />;
  if (view === "advanced") return <AggregatedLogPage />;
  return <HubActivityPage />;
}

function AggregatedLogPage() {
  const [tab, setTab] = useState<"search" | "ai" | "compliance" | "anomalies" | "alerts" | "stats" | "capacity">("search");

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
  // Receipt-type drill-down — LGCO-CR GP-#1884
  const [receiptType, setReceiptType] = useState<ReceiptType>("all");

  // AI chat state (GP-#1866–#1868 LGAI/LGCA/LGIM)
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatMode, setChatMode] = useState<"qa" | "causal" | "impact">("qa");
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Alert creation state (GP-#1878 LGAL)
  const [alertForm, setAlertForm] = useState({ name: "", eventType: "", severity: "", threshold: "5", windowMin: "15", action: "log", webhookUrl: "" });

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
  const [ingestInputError, setIngestInputError] = useState<string | null>(null);

  const qc = useQueryClient();
  const fromIso = timePreset === "custom" ? customFrom : toIso(timePreset);
  const toIso2  = timePreset === "custom" ? customTo   : new Date().toISOString();

  // ── Search query (GP-#1859–#1865 + LGCO receipt-type drill-down) ────────────
  const { data: searchData, isFetching: searching, refetch: runSearch } = useQuery({
    queryKey: ["log-agg-search", fromIso, toIso2, selectedEffects, nodeFilter, severityFilter, searchQ, receiptType],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (fromIso) p.set("from", fromIso);
      if (toIso2)  p.set("to", toIso2);
      if (selectedEffects.length === 1) p.set("effect", selectedEffects[0]);
      if (nodeFilter)    p.set("nodeId", nodeFilter);
      if (severityFilter) p.set("severity", severityFilter);
      if (searchQ)       p.set("q", searchQ);
      if (receiptType !== "all") p.set("receiptType", receiptType);
      p.set("limit", "200");
      const r = await fetch(`${API()}/api/log-agg/search?${p}`, { headers: apiHeaders() });
      return r.json() as Promise<{ ok: boolean; events: LogEvent[]; total: number; receipt: Record<string, unknown> }>;
    },
    staleTime: 30_000,
  });

  // ── Capacity query (GP-#1884 LGCO-CR) ────────────────────────────────────
  const { data: capacityData, refetch: refetchCapacity } = useQuery({
    queryKey: ["log-agg-capacity"],
    queryFn: async () => {
      const r = await fetch(`${API()}/api/log-agg/capacity`, { headers: apiHeaders() });
      return r.json() as Promise<{
        ok: boolean;
        totalEvents: number; tableSizeMb: number; eventsPerDay: number;
        configuredCap: number; pctFull: number; remainingCapacity: number;
        daysToFull: number; humanTimeToFull: string;
        byNode: { nodeId: string; source: string; count: number; lastEventAt: string; receiptType: string }[];
        byReceiptType: { receiptType: string; count: number; pct: number }[];
        archiveSnapshots: number;
        receipt: Record<string, unknown>;
      }>;
    },
    staleTime: 120_000,
    enabled: tab === "capacity" || tab === "stats",
  });

  // ── Compliance archive list query (GP-#1885 LGWA-CR) ─────────────────────
  const { data: archiveData, refetch: refetchArchive } = useQuery({
    queryKey: ["log-agg-archive"],
    queryFn: async () => {
      const r = await fetch(`${API()}/api/log-agg/compliance-archive`, { headers: apiHeaders() });
      return r.json() as Promise<{
        ok: boolean;
        snapshots: {
          id: number; snapshot_id: string; from_ts: string; to_ts: string;
          event_count: number; receipt_type: string; crta_hash: string;
          auto_snapshot: boolean; created_by: string; created_at: string;
        }[];
        total: number;
      }>;
    },
    staleTime: 60_000,
    enabled: tab === "compliance" || tab === "capacity",
  });

  // ── Snapshot mutation (GP-#1885 LGWA-CR) ─────────────────────────────────
  const snapshotMutation = useMutation({
    mutationFn: async (body: { from?: string; to?: string; receiptType?: string }) => {
      const r = await fetch(`${API()}/api/log-agg/compliance-archive/snapshot`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ from: fromIso, to: toIso2, ...body }),
      });
      return r.json() as Promise<{ ok: boolean; snapshotId: string; eventCount: number; receipt: Record<string, unknown> }>;
    },
    onSuccess: () => { void refetchArchive(); void refetchCapacity(); },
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
      const payload = await r.json().catch(() => null);
      return validateIngestResponse(payload, r.ok);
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
              <h1 className="text-lg font-bold text-white tracking-tight">Gather Logs</h1>
              <a href="?view=aur" className="text-xs text-sky-300 underline">Verify AUR receipts</a>
              <span className="text-[9px] font-bold px-1.5 py-0.5 bg-amber-700/80 text-amber-200 rounded uppercase tracking-wide">Log Intelligence</span>
            </div>
            <p className="text-slate-400 text-xs">All logs from your Pi fleet land here automatically once devices are connected. Search for a specific event, ask the AI what went wrong, check your compliance posture, or spot anomalies — all in one place.</p>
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

          {/* Receipt-type drill-down — LGCO-CR GP-#1884 */}
          <div className="flex items-center gap-2 flex-wrap">
            <HardDrive className="w-4 h-4 text-sky-400 flex-shrink-0" />
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wide mr-1">Receipt</span>
            {RECEIPT_TYPES.map(rt => {
              const Icon = rt.value === "pi" ? Cpu : rt.value === "hub" ? Network : rt.value === "edge" ? Radio : Layers;
              const active = receiptType === rt.value;
              return (
                <button key={rt.value}
                  onClick={() => { setReceiptType(rt.value); runSearch(); }}
                  className={`flex items-center gap-1.5 text-xs px-3 py-1 rounded border transition-colors ${active ? rt.cls + " font-bold" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500"}`}>
                  <Icon className="w-3 h-3" />{rt.label}
                  {capacityData?.byReceiptType?.find(r => r.receiptType === rt.value) && (
                    <span className="text-[10px] opacity-70 ml-0.5">
                      {capacityData.byReceiptType.find(r => r.receiptType === rt.value)!.count.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
            {receiptType !== "all" && (
              <button onClick={() => { setReceiptType("all"); runSearch(); }} className="text-xs text-slate-500 hover:text-slate-300 ml-1">clear</button>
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
            ["search",      <Search className="w-3.5 h-3.5" />,      "Search Logs"],
            ["ai",          <Brain className="w-3.5 h-3.5" />,       "Ask AI"],
            ["compliance",  <Shield className="w-3.5 h-3.5" />,      "Compliance Report"],
            ["anomalies",   <Activity className="w-3.5 h-3.5" />,    "Anomaly Alerts"],
            ["alerts",      <Bell className="w-3.5 h-3.5" />,        "Alert Rules"],
            ["stats",       <BarChart3 className="w-3.5 h-3.5" />,   "Log Stats"],
            ["capacity",    <HardDrive className="w-3.5 h-3.5" />,   "Storage"],
          ] as const).map(([id, icon, label]) => (
            <button key={id} onClick={() => setTab(id as typeof tab)}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-medium border-b-2 transition-colors ${tab === id ? "border-amber-500 text-amber-300" : "border-transparent text-slate-500 hover:text-slate-300"}
                ${id === "capacity" && capacityData && capacityData.pctFull > 75 ? "text-red-400" : ""}`}>
              {icon}{label}
              {id === "capacity" && capacityData && capacityData.pctFull > 75 && (
                <span className="text-[9px] bg-red-800 text-red-200 px-1 rounded ml-0.5">{capacityData.pctFull}%</span>
              )}
            </button>
          ))}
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
              <div className="text-center py-16 text-slate-500 text-sm space-y-2">
                <p className="font-medium text-slate-400">No logs found in this time window.</p>
                <p className="text-xs text-slate-600 max-w-sm mx-auto">Your Pi devices send logs here automatically once connected. To test the connection, use the <span className="text-amber-400 font-medium">Send Test Log</span> panel below — or try a different time range above.</p>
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
                      <OperationalLogExplanation eventId={ev.id} eventVersion={`${ev.ts}:${ev.message}`} />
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
              <div className="flex items-center gap-2 mb-1">
                <Download className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-slate-200">Send a Test Log</span>
                <span className="text-[9px] font-mono text-amber-500">LGSR-CR GP-#1854</span>
              </div>
              <p className="text-xs text-slate-500 mb-3">Use this to verify your Pi is sending logs correctly, or to send a sample event. Paste a JSON log array below and click Send — it will appear in the search results immediately.</p>
              <textarea
                value={ingestJson}
                onChange={e => setIngestJson(e.target.value)}
                rows={8}
                className="w-full font-mono text-[11px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-300 focus:outline-none focus:border-amber-700"
              />
              <div className="flex items-center gap-3 mt-2">
                <button
                  onClick={() => {
                    try {
                      setIngestInputError(null);
                      ingestMutation.mutate(JSON.parse(ingestJson));
                    } catch {
                      setIngestInputError("The test log must be valid JSON. Correct the entry and try again.");
                    }
                  }}
                  disabled={ingestMutation.isPending}
                  className="text-xs px-4 py-1.5 rounded bg-amber-700 hover:bg-amber-600 text-white font-bold disabled:opacity-50">
                  {ingestMutation.isPending ? "Ingesting…" : "Ingest Events"}
                </button>
                {ingestMutation.isSuccess && (
                  <span className="text-xs text-emerald-400">✓ Inserted {ingestMutation.data.inserted} event(s) · {crtaChip(ingestMutation.data.receipt.batchCrta)}</span>
                )}
                {ingestMutation.isError && <span className="text-xs text-red-400">Error: {(ingestMutation.error as Error).message}</span>}
                {ingestInputError && <span className="text-xs text-red-400">Error: {ingestInputError}</span>}
              </div>
              {/* Pi ingest command — surfaced as a copyable code block */}
              <div className="mt-3 rounded-lg border border-slate-700/60 bg-slate-900/60 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
                    From a Pi (curl)
                  </span>
                  <button
                    onClick={() => navigator.clipboard.writeText(`curl -X POST <API_BASE>/api/log-agg/ingest -H 'Content-Type: application/json' -d '[{...}]'`).catch(() => {})}
                    className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
                    title="Copy command"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                </div>
                <code className="text-[11px] font-mono text-slate-400 break-all leading-relaxed">
                  {`curl -X POST <API_BASE>/api/log-agg/ingest \\`}<br />
                  {`  -H 'Content-Type: application/json' \\`}<br />
                  {`  -d '[{...}]'`}
                </code>
              </div>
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
            <div className="flex gap-2 flex-wrap">
              <a href={`${API()}/api/log-agg/export/oscal?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso2)}&format=oscal`}
                download className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-700">
                <FileText className="w-3.5 h-3.5" /> Export OSCAL AU Evidence
              </a>
              <a href={`${API()}/api/log-agg/export/oscal?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso2)}&format=splunk`}
                download className="flex items-center gap-1.5 text-xs px-4 py-2 rounded bg-slate-800 hover:bg-slate-700 text-white border border-slate-700">
                <Download className="w-3.5 h-3.5" /> Export SIEM NDJSON
              </a>
            </div>

            {/* ── WORM Compliance Archive — LGWA-CR GP-#1885 ── */}
            <div className="bg-slate-900 border border-emerald-900/50 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Archive className="w-4 h-4 text-emerald-400" />
                <span className="text-sm font-bold text-slate-200">Compliance WORM Archive</span>
                <span className="text-[9px] font-mono text-emerald-500">LGWA-CR GP-#1885</span>
                <span className="ml-auto text-[10px] text-slate-500">{archiveData?.total ?? 0} snapshots stored</span>
              </div>
              <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                Sealed, write-once NDJSON bundles stored in a separate table protected by a PostgreSQL BEFORE UPDATE/DELETE trigger.
                Satisfies <strong className="text-emerald-400">NIST SP 800-92 §4.3</strong> (separate-location protection),
                <strong className="text-emerald-400"> AU-9(2)</strong> (write-protected repository),
                <strong className="text-emerald-400"> CMMC AU.L2-3.3.2</strong>, and
                <strong className="text-emerald-400"> FedRAMP AU-11</strong> (90-day online retention).
                Auto-snapshot runs every 24 h for Pi, Hub, Edge, and All.
              </p>

              {/* Create snapshot buttons */}
              <div className="flex flex-wrap gap-2 mb-4">
                {(["all","pi","hub","edge"] as const).map(rt => {
                  const Icon = rt === "pi" ? Cpu : rt === "hub" ? Network : rt === "edge" ? Radio : Archive;
                  const colors = {
                    all:  "bg-slate-700 hover:bg-slate-600 border-slate-600 text-slate-200",
                    pi:   "bg-amber-900/60 hover:bg-amber-800/80 border-amber-700 text-amber-200",
                    hub:  "bg-sky-900/60 hover:bg-sky-800/80 border-sky-700 text-sky-200",
                    edge: "bg-violet-900/60 hover:bg-violet-800/80 border-violet-700 text-violet-200",
                  }[rt];
                  return (
                    <button key={rt}
                      onClick={() => snapshotMutation.mutate({ receiptType: rt })}
                      disabled={snapshotMutation.isPending}
                      className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border ${colors} disabled:opacity-50`}>
                      <Icon className="w-3 h-3" />
                      Snapshot {rt === "all" ? "All" : rt.charAt(0).toUpperCase() + rt.slice(1)} receipts
                    </button>
                  );
                })}
                {snapshotMutation.isPending && <span className="text-xs text-emerald-400 animate-pulse self-center">Creating snapshot…</span>}
                {snapshotMutation.isSuccess && (
                  <span className="text-xs text-emerald-400 self-center">
                    ✓ {snapshotMutation.data?.eventCount} events sealed · {String(snapshotMutation.data?.receipt?.hash ?? "").slice(0, 8)}
                  </span>
                )}
              </div>

              {/* Archive list */}
              {archiveData?.snapshots && archiveData.snapshots.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {archiveData.snapshots.slice(0, 10).map(s => (
                    <div key={s.id} className="flex items-center gap-3 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2">
                      {s.receipt_type === "pi" ? <Cpu className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" /> :
                       s.receipt_type === "hub" ? <Network className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" /> :
                       s.receipt_type === "edge" ? <Radio className="w-3.5 h-3.5 text-violet-400 flex-shrink-0" /> :
                       <Archive className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                            s.receipt_type === "pi" ? "bg-amber-900/40 border-amber-700 text-amber-300" :
                            s.receipt_type === "hub" ? "bg-sky-900/40 border-sky-700 text-sky-300" :
                            s.receipt_type === "edge" ? "bg-violet-900/40 border-violet-700 text-violet-300" :
                            "bg-slate-800 border-slate-700 text-slate-300"}`}>
                            {s.receipt_type}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{s.from_ts.slice(0,10)} → {s.to_ts.slice(0,10)}</span>
                          <span className="text-[10px] text-slate-500">{s.event_count.toLocaleString()} events</span>
                          {s.auto_snapshot && <span className="text-[9px] px-1 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-500">auto</span>}
                          {crtaChip(s.crta_hash)}
                        </div>
                        <div className="text-[9px] text-slate-600 mt-0.5 font-mono">{s.snapshot_id}</div>
                      </div>
                      <a href={`${API()}/api/log-agg/compliance-archive/${s.snapshot_id}`}
                        download
                        className="flex items-center gap-1 text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 flex-shrink-0">
                        <Download className="w-3 h-3" /> NDJSON
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-slate-600 text-xs">
                  No snapshots yet. Auto-snapshot runs every 24 h, or create one manually above.
                </div>
              )}

              <div className="mt-3 p-2 bg-slate-950/50 rounded border border-slate-800 text-[10px] text-slate-600 leading-relaxed">
                <strong className="text-slate-500">Physical separation note:</strong> For maximum compliance posture,
                copy NDJSON bundles to an offline drive or S3-compatible object store after each snapshot.
                The CRTA hash chain allows auditors to verify bundle integrity independently.
              </div>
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

        {/* ── CAPACITY TAB (GP-#1884 LGCO-CR) ─────────────────────────────── */}
        {tab === "capacity" && (
          <div className="flex flex-col gap-4">
            {/* Top stats bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: "Total Events", value: capacityData?.totalEvents?.toLocaleString() ?? "—", sub: "in log_agg_events", color: "text-white" },
                { label: "Table Size", value: capacityData ? `${capacityData.tableSizeMb} MB` : "—", sub: "incl. indexes", color: "text-sky-300" },
                { label: "Insert Rate", value: capacityData ? `${capacityData.eventsPerDay.toLocaleString()}/day` : "—", sub: "7-day average", color: "text-amber-300" },
                { label: "Time to Full", value: capacityData?.humanTimeToFull ?? "—", sub: `cap: ${(capacityData?.configuredCap ?? 500000).toLocaleString()} events`, color: capacityData && capacityData.pctFull > 75 ? "text-red-400" : "text-emerald-400" },
              ].map(c => (
                <div key={c.label} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                  <div className={`text-xl font-bold ${c.color}`}>{c.value}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{c.sub}</div>
                  <div className="text-xs text-slate-400 mt-1">{c.label}</div>
                </div>
              ))}
            </div>

            {/* Capacity gauge */}
            {capacityData && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-amber-400" />
                    <span className="text-sm font-bold text-slate-200">Log Collection Capacity</span>
                    <span className="text-[9px] font-mono text-amber-500">LGCO-CR GP-#1884</span>
                  </div>
                  <span className={`text-sm font-bold ${capacityData.pctFull > 90 ? "text-red-400" : capacityData.pctFull > 75 ? "text-amber-400" : "text-emerald-400"}`}>
                    {capacityData.pctFull}% full
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-4 mb-2 relative overflow-hidden">
                  <div
                    className={`h-4 rounded-full transition-all ${capacityData.pctFull > 90 ? "bg-red-600" : capacityData.pctFull > 75 ? "bg-amber-600" : "bg-emerald-600"}`}
                    style={{ width: `${Math.max(1, capacityData.pctFull)}%` }}
                  />
                  {[25, 50, 75].map(pct => (
                    <div key={pct} className="absolute top-0 bottom-0 w-px bg-slate-600/60" style={{ left: `${pct}%` }} />
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>0</span>
                  <span>{Math.round(capacityData.configuredCap / 4).toLocaleString()}</span>
                  <span>{Math.round(capacityData.configuredCap / 2).toLocaleString()}</span>
                  <span>{Math.round(capacityData.configuredCap * 0.75).toLocaleString()}</span>
                  <span>{capacityData.configuredCap.toLocaleString()} (cap)</span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3 text-[11px]">
                  <div className="bg-slate-800/60 rounded-lg p-2">
                    <div className="text-slate-400 mb-0.5">Events remaining</div>
                    <div className="text-white font-bold">{capacityData.remainingCapacity.toLocaleString()}</div>
                  </div>
                  <div className="bg-slate-800/60 rounded-lg p-2">
                    <div className="text-slate-400 mb-0.5">Days to full</div>
                    <div className="text-white font-bold">{capacityData.daysToFull.toLocaleString()}</div>
                  </div>
                  <div className="bg-slate-800/60 rounded-lg p-2">
                    <div className="text-slate-400 mb-0.5">Archive snapshots</div>
                    <div className="text-white font-bold">{capacityData.archiveSnapshots}</div>
                  </div>
                </div>
                <p className="text-[10px] text-slate-600 mt-2">
                  Set <code className="text-slate-500">LOG_CAP</code> env var to change the cap threshold.
                  At current rate ({capacityData.eventsPerDay}/day), full at {capacityData.humanTimeToFull}.
                  Increase capacity via retention policy (delete cold logs after 1 year) or raise cap.
                </p>
              </div>
            )}

            {/* By receipt type breakdown */}
            {capacityData?.byReceiptType && capacityData.byReceiptType.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="text-xs font-bold text-slate-300 mb-3 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-amber-400" />By Receipt Type
                </div>
                {capacityData.byReceiptType.map(rt => (
                  <div key={rt.receiptType} className="flex items-center gap-3 mb-2">
                    <div className={`flex items-center gap-1.5 w-20 text-[11px] font-bold ${
                      rt.receiptType === "pi" ? "text-amber-400" :
                      rt.receiptType === "hub" ? "text-sky-400" :
                      rt.receiptType === "edge" ? "text-violet-400" : "text-slate-400"}`}>
                      {rt.receiptType === "pi" ? <Cpu className="w-3 h-3" /> :
                       rt.receiptType === "hub" ? <Network className="w-3 h-3" /> :
                       rt.receiptType === "edge" ? <Radio className="w-3 h-3" /> : <HardDrive className="w-3 h-3" />}
                      {rt.receiptType}
                    </div>
                    <div className="flex-1 bg-slate-800 rounded-full h-2">
                      <div className={`h-2 rounded-full ${
                        rt.receiptType === "pi" ? "bg-amber-600" :
                        rt.receiptType === "hub" ? "bg-sky-600" :
                        rt.receiptType === "edge" ? "bg-violet-600" : "bg-slate-600"}`}
                        style={{ width: `${Math.max(1, rt.pct)}%` }} />
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 w-28 text-right">
                      {rt.count.toLocaleString()} ({rt.pct}%)
                    </span>
                    <button
                      onClick={() => { setReceiptType(rt.receiptType as ReceiptType); setTab("search"); runSearch(); }}
                      className="text-[9px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400">
                      search
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Per-node capacity */}
            {capacityData?.byNode && capacityData.byNode.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="text-xs font-bold text-slate-300 mb-3 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-amber-400" />Per-Node Breakdown
                </div>
                <div className="flex flex-col gap-1.5">
                  {capacityData.byNode.slice(0, 15).map(n => (
                    <div key={`${n.nodeId}-${n.source}`} className="flex items-center gap-3 text-xs">
                      {n.receiptType === "pi" ? <Cpu className="w-3 h-3 text-amber-400 flex-shrink-0" /> :
                       n.receiptType === "hub" ? <Network className="w-3 h-3 text-sky-400 flex-shrink-0" /> :
                       n.receiptType === "edge" ? <Radio className="w-3 h-3 text-violet-400 flex-shrink-0" /> :
                       <HardDrive className="w-3 h-3 text-slate-400 flex-shrink-0" />}
                      <span className="font-mono text-amber-400 w-36 truncate">{n.nodeId}</span>
                      <span className="text-slate-500 w-28 truncate text-[10px]">{n.source}</span>
                      <div className="flex-1 bg-slate-800 rounded-full h-1.5">
                        <div className="h-1.5 rounded-full bg-amber-600"
                          style={{ width: `${Math.min(100, (n.count / (capacityData.byNode[0]?.count ?? 1)) * 100)}%` }} />
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 w-16 text-right">{n.count.toLocaleString()}</span>
                      <span className="text-[9px] text-slate-600 w-24 text-right truncate">{n.lastEventAt?.slice(0, 10)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* WORM archive quick summary */}
            <div className="bg-slate-900 border border-emerald-900/40 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Archive className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm font-bold text-slate-200">Compliance Archive</span>
                  <span className="text-[9px] font-mono text-emerald-500">LGWA-CR GP-#1885</span>
                </div>
                <button onClick={() => setTab("compliance")} className="text-[10px] text-emerald-400 hover:text-emerald-300">View all →</button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                {(["all","pi","hub","edge"] as const).map(rt => {
                  const count = archiveData?.snapshots?.filter(s => s.receipt_type === rt).length ?? 0;
                  const Icon = rt === "pi" ? Cpu : rt === "hub" ? Network : rt === "edge" ? Radio : Archive;
                  return (
                    <div key={rt} className="bg-slate-800/60 rounded-lg p-2 flex items-center gap-2">
                      <Icon className={`w-3.5 h-3.5 ${rt === "pi" ? "text-amber-400" : rt === "hub" ? "text-sky-400" : rt === "edge" ? "text-violet-400" : "text-emerald-400"}`} />
                      <div>
                        <div className="font-bold text-white">{count}</div>
                        <div className="text-[10px] text-slate-500">{rt} snapshots</div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[10px] text-emerald-500">
                <CheckCircle2 className="w-3 h-3" />
                WORM trigger active — UPDATE/DELETE rejected at database level (AU-9 / NIST SP 800-92 §4.3)
              </div>
            </div>

            <div className="flex items-center gap-2 mt-1">
              <button onClick={() => { void refetchCapacity(); void refetchArchive(); }}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300">
                <RefreshCw className="w-3 h-3" /> Refresh capacity
              </button>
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
          <div className="text-[10px] text-slate-600 mb-2 font-bold uppercase tracking-wide">FAM-LAG — 32 Inventions · GP-#1854–#1885</div>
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
              ["LGCO","#1884","Log Capacity Oracle"],["LGWA","#1885","Log WORM Archive"],
            ].map(([abbr, gp, name]) => (
              <span key={abbr} title={`${abbr}-CR · GP-${gp} — ${name}`}
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border text-slate-600 hover:text-slate-400 hover:border-slate-600 cursor-default transition-colors ${
                  abbr === "LGCO" || abbr === "LGWA" ? "border-emerald-900 text-emerald-700" : "border-slate-800"
                }`}>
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
