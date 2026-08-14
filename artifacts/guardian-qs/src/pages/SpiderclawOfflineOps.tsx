/**
 * SpiderClaw Offline Business Ops — Agentic Automation Hub
 *
 * Offline: local Ollama agent handles all tasks.
 * Online:  Zapier webhooks + GP MCP server extend capabilities.
 * Network security is passive-first — every remediation requires human approval.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";
import {
  Wifi, WifiOff, Zap, Bot, Shield, GitBranch,
  CheckCircle, XCircle, Clock, AlertTriangle,
  Play, ToggleLeft, ToggleRight, Plus, RefreshCw,
  Globe, Cpu, Lock, BarChart2, Users,
} from "lucide-react";
import { Link } from "wouter";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────
interface Status {
  online: boolean; mode: string;
  mcpAvailable: boolean; zapierAvailable: boolean;
  tasks: Record<string, number>;
  activeWorkflows: number; pendingFindings: number; activeZapierHooks: number;
}
interface Task {
  id: string; title: string; description: string | null; task_type: string;
  status: string; priority: string; requires_approval: boolean;
  source: string; created_at: string; approved_by: string | null;
  result: Record<string, unknown> | null;
}
interface Workflow {
  id: string; name: string; description: string | null;
  trigger_type: string; steps: WorkflowStep[];
  active: boolean; run_offline: boolean; run_online: boolean;
  last_run_at: string | null; run_count: number; created_at: string;
}
interface WorkflowStep {
  id: number; type: string; label: string;
  config: Record<string, unknown>; requires_approval: boolean;
}
interface Finding {
  id: string; device_ip: string; device_mac: string; finding_type: string;
  severity: string; description: string; recommendation: string;
  status: string; found_at: string;
}
interface ZapierHook {
  id: string; name: string; webhook_url: string;
  event_type: string; active: boolean; fire_count: number; last_fired: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const SEVERITY_COLORS: Record<string, string> = {
  critical: "text-red-300 bg-red-900/40 border-red-700/50",
  high:     "text-orange-300 bg-orange-900/40 border-orange-700/50",
  medium:   "text-amber-300 bg-amber-900/40 border-amber-700/50",
  low:      "text-blue-300 bg-blue-900/30 border-blue-700/40",
};
const TASK_STATUS_COLORS: Record<string, string> = {
  queued:             "text-blue-300 bg-blue-900/30 border-blue-700/40",
  pending_approval:   "text-amber-300 bg-amber-900/40 border-amber-700/50",
  queued_online_only: "text-zinc-400 bg-zinc-800 border-zinc-600",
  running:            "text-primary bg-primary/10 border-primary/40",
  done:               "text-emerald-300 bg-emerald-900/40 border-emerald-700/50",
  failed:             "text-red-300 bg-red-900/40 border-red-700/50",
  rejected:           "text-zinc-400 bg-zinc-800 border-zinc-600",
};
const STEP_TYPE_ICONS: Record<string, string> = {
  ai_local:          "🤖",
  zapier:            "⚡",
  mcp:               "🌐",
  approval_gate:     "👤",
  network_scan:      "🔍",
  network_change:    "🔒",
  connectivity_check:"📡",
  notification:      "📣",
};
const TRIGGER_LABELS: Record<string, string> = {
  manual:          "Manual",
  schedule:        "Schedule",
  online_restore:  "On Online",
  network_event:   "Network Event",
  zapier_inbound:  "Zapier Inbound",
  mcp_event:       "MCP Event",
};

function fmtTs(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function SpiderclawOfflineOps() {
  const [status, setStatus]       = useState<Status | null>(null);
  const [tasks, setTasks]         = useState<Task[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [findings, setFindings]   = useState<Finding[]>([]);
  const [hooks, setHooks]         = useState<ZapierHook[]>([]);
  const [tab, setTab]             = useState<"overview"|"workflows"|"network"|"approvals">("overview");
  const [scanning, setScanning]   = useState(false);
  const [runningWf, setRunningWf] = useState<string | null>(null);
  const [scanMsg, setScanMsg]     = useState("");

  // New task modal
  const [showTask, setShowTask]         = useState(false);
  const [taskTitle, setTaskTitle]       = useState("");
  const [taskType, setTaskType]         = useState("ai_local");
  const [taskPriority, setTaskPriority] = useState("normal");
  const [taskBusy, setTaskBusy]         = useState(false);

  // New Zapier hook modal
  const [showHook, setShowHook]         = useState(false);
  const [hookName, setHookName]         = useState("");
  const [hookUrl, setHookUrl]           = useState("");
  const [hookEvent, setHookEvent]       = useState("task_complete");
  const [hookBusy, setHookBusy]         = useState(false);

  const load = useCallback(async () => {
    try {
      const [sr, tr, wr, fr, hr] = await Promise.all([
        fetch(`${API}api/spiderclaw/offline-ops/status`,       { headers: apiHeaders() }),
        fetch(`${API}api/spiderclaw/offline-ops/tasks`,        { headers: apiHeaders() }),
        fetch(`${API}api/spiderclaw/offline-ops/workflows`,    { headers: apiHeaders() }),
        fetch(`${API}api/spiderclaw/offline-ops/network-scan`, { headers: apiHeaders() }),
        fetch(`${API}api/spiderclaw/offline-ops/zapier-hooks`, { headers: apiHeaders() }),
      ]);
      if (sr.ok) setStatus(await sr.json());
      if (tr.ok) setTasks((await tr.json()).tasks ?? []);
      if (wr.ok) setWorkflows((await wr.json()).workflows ?? []);
      if (fr.ok) setFindings((await fr.json()).findings ?? []);
      if (hr.ok) setHooks((await hr.json()).hooks ?? []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(load, 20_000);
    return () => clearInterval(id);
  }, [load]);

  async function runNetworkScan() {
    setScanning(true); setScanMsg("");
    try {
      const r = await fetch(`${API}api/spiderclaw/offline-ops/network-scan/run`, {
        method: "POST", credentials: "include",
      });
      const d = await r.json();
      setScanMsg(
        d.ok
          ? `Scanned ${d.devicesScanned} device(s) — ${d.newFindings} new finding(s). All queued for human review.`
          : d.error ?? "Scan failed."
      );
      await load();
    } finally { setScanning(false); }
  }

  async function runWorkflow(id: string) {
    setRunningWf(id);
    try {
      await fetch(`${API}api/spiderclaw/offline-ops/workflow/${id}/run`, {
        method: "POST", credentials: "include",
      });
      await load();
    } finally { setRunningWf(null); }
  }

  async function toggleWorkflow(id: string) {
    await fetch(`${API}api/spiderclaw/offline-ops/workflow/${id}/toggle`, {
      method: "PUT", credentials: "include",
    });
    await load();
  }

  async function approveTask(id: string) {
    await fetch(`${API}api/spiderclaw/offline-ops/task/${id}/approve`, {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approvedBy: "admin" }),
    });
    await load();
  }

  async function rejectTask(id: string) {
    await fetch(`${API}api/spiderclaw/offline-ops/task/${id}/reject`, {
      method: "PUT", credentials: "include",
    });
    await load();
  }

  async function approveFinding(id: string) {
    await fetch(`${API}api/spiderclaw/offline-ops/network-scan/${id}/approve`, {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approvedBy: "admin" }),
    });
    await load();
  }

  async function ignoreFinding(id: string) {
    await fetch(`${API}api/spiderclaw/offline-ops/network-scan/${id}/ignore`, {
      method: "PUT", credentials: "include",
    });
    await load();
  }

  async function submitTask() {
    setTaskBusy(true);
    try {
      await fetch(`${API}api/spiderclaw/offline-ops/task`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: taskTitle, task_type: taskType, priority: taskPriority }),
      });
      setShowTask(false); setTaskTitle(""); setTaskType("ai_local");
      await load();
    } finally { setTaskBusy(false); }
  }

  async function submitHook() {
    setHookBusy(true);
    try {
      await fetch(`${API}api/spiderclaw/offline-ops/zapier-hooks`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: hookName, webhook_url: hookUrl, event_type: hookEvent }),
      });
      setShowHook(false); setHookName(""); setHookUrl("");
      await load();
    } finally { setHookBusy(false); }
  }

  const pendingTasks    = tasks.filter(t => t.status === "pending_approval");
  const pendingFindings = findings.filter(f => f.status === "pending");
  const totalPending    = pendingTasks.length + pendingFindings.length;

  const online = status?.online ?? false;

  return (
    <div className="min-h-screen bg-[#030810] text-white">
      <ClusterAdminReport
        pageTitle="Offline Ops"
        getData={() => [
          { title: "Offline Ops Summary", rows: [
            { label: "Active Tasks", value: (tasks ?? []).length },
            { label: "Workflows", value: (workflows ?? []).length },
            { label: "Findings", value: (findings ?? []).length },
            { label: "Webhooks", value: (hooks ?? []).length },
            { label: "Active Tab", value: tab },
            { label: "Scanning", value: scanning },
            { label: "Last Scan Msg", value: scanMsg ?? "—" },
          ]},
        ]}
      />

      {/* ── Online / Offline Banner ─────────────────────────────────────────── */}
      <div className={`border-b px-6 py-3 flex items-center gap-3 ${
        online
          ? "border-emerald-900/50 bg-emerald-950/30"
          : "border-amber-900/50 bg-amber-950/20"
      }`}>
        <div className="max-w-7xl mx-auto w-full flex items-center gap-3 flex-wrap">
          {online
            ? <Wifi className="h-4 w-4 text-emerald-400 shrink-0" />
            : <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />}
          <span className={`text-xs font-mono font-bold uppercase tracking-widest ${online ? "text-emerald-400" : "text-amber-400"}`}>
            {online ? "ONLINE MODE" : "OFFLINE MODE"}
          </span>
          <span className="text-xs font-mono text-white/40 mx-1">·</span>
          {online ? (
            <span className="text-xs font-mono text-white/60">
              Zapier {status?.zapierAvailable ? "✓ connected" : "✗ no key"} ·
              GP MCP {status?.mcpAvailable ? "✓ connected" : "✗ no key"} ·
              {status?.activeZapierHooks ?? 0} active webhook(s)
            </span>
          ) : (
            <span className="text-xs font-mono text-white/60">
              Local Ollama agent active · Zapier + MCP queued until online · Passive network scan available
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            {online && (
              <span className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                gpcybersecurity.com
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="border-b border-white/10 bg-black/30 backdrop-blur-sm px-6 py-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-400">
                  SpiderClaw™ · Offline Business Ops · N8N-Style Automation
                </span>
              </div>
              <h1 className="text-3xl font-display font-bold tracking-tight text-white">
                Agentic Automation Hub
              </h1>
              <p className="text-sm text-slate-300 mt-1.5 max-w-2xl leading-relaxed">
                Plug a Pi into any network. Local AI handles tasks offline.
                When online, Zapier and the GP MCP server extend every workflow.
                Network security is passive — nothing changes without your approval.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={runNetworkScan}
                disabled={scanning}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-widest border border-cyan-700/50 text-cyan-300 bg-cyan-900/20 rounded hover:bg-cyan-900/40 transition disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${scanning ? "animate-spin" : ""}`} />
                {scanning ? "Scanning…" : "Network Scan"}
              </button>
              <button
                onClick={() => setShowTask(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-widest border border-emerald-700/50 text-emerald-300 bg-emerald-900/20 rounded hover:bg-emerald-900/40 transition"
              >
                <Plus className="h-3 w-3" />
                New Task
              </button>
            </div>
          </div>

          {scanMsg && (
            <div className="mt-3 px-3 py-2 rounded border border-cyan-700/30 bg-cyan-900/10 text-xs font-mono text-cyan-300">
              {scanMsg}
            </div>
          )}

          {/* Stats */}
          <div className="mt-4 flex flex-wrap gap-3">
            {[
              { label: "Queued Tasks",     value: (status?.tasks.queued ?? 0) + (status?.tasks.queued_online_only ?? 0), icon: <Clock className="h-3 w-3" />, color: "text-blue-400" },
              { label: "Pending Approval", value: totalPending,  icon: <AlertTriangle className="h-3 w-3" />, color: totalPending > 0 ? "text-amber-400" : "text-white/30" },
              { label: "Active Workflows", value: status?.activeWorkflows ?? 0, icon: <GitBranch className="h-3 w-3" />, color: "text-purple-400" },
              { label: "Net. Findings",    value: status?.pendingFindings ?? 0, icon: <Shield className="h-3 w-3" />, color: status?.pendingFindings ?? 0 > 0 ? "text-red-400" : "text-white/30" },
              { label: "Zapier Hooks",     value: status?.activeZapierHooks ?? 0, icon: <Zap className="h-3 w-3" />, color: online ? "text-yellow-400" : "text-white/30" },
            ].map(s => (
              <div key={s.label} className="bg-white/5 border border-white/10 rounded px-3 py-2 min-w-[110px]">
                <div className={`text-xl font-mono font-bold flex items-center gap-1.5 ${s.color}`}>
                  {s.icon}{s.value}
                </div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-slate-300">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div className="mt-4 flex gap-1 border-b border-white/10">
            {(["overview","workflows","network","approvals"] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition -mb-px capitalize ${
                  tab === t
                    ? "border-cyan-400 text-cyan-400"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {t === "approvals" && totalPending > 0
                  ? `Approvals (${totalPending})`
                  : t === "network" && (status?.pendingFindings ?? 0) > 0
                  ? `Network (${status?.pendingFindings})`
                  : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 py-6">

        {/* ── Overview Tab ─────────────────────────────────────────────────── */}
        {tab === "overview" && (
          <div className="space-y-4">
            {/* Mode cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className={`rounded-lg border p-4 ${online ? "border-emerald-700/30 bg-emerald-950/20" : "border-white/10 bg-white/5 opacity-60"}`}>
                <div className="flex items-center gap-2 mb-2">
                  <Bot className="h-4 w-4 text-emerald-400" />
                  <span className="text-sm font-mono font-bold text-emerald-300">Local AI (Always)</span>
                </div>
                <p className="text-xs text-slate-300">Ollama on the Pi handles tasks offline. No cloud dependency. Available on any network.</p>
              </div>
              <div className={`rounded-lg border p-4 transition ${online ? "border-yellow-700/40 bg-yellow-950/20" : "border-white/10 bg-white/5 opacity-40"}`}>
                <div className="flex items-center gap-2 mb-2">
                  <Zap className={`h-4 w-4 ${online ? "text-yellow-400" : "text-white/30"}`} />
                  <span className={`text-sm font-mono font-bold ${online ? "text-yellow-300" : "text-white/30"}`}>
                    Zapier {online ? "Active" : "Offline"}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  {online
                    ? "Webhooks fire when triggered. Queued offline tasks will flush now."
                    : "Zapier triggers are queued locally and will fire when connectivity restores."}
                </p>
              </div>
              <div className={`rounded-lg border p-4 transition ${online && status?.mcpAvailable ? "border-purple-700/40 bg-purple-950/20" : "border-white/10 bg-white/5 opacity-40"}`}>
                <div className="flex items-center gap-2 mb-2">
                  <Globe className={`h-4 w-4 ${online && status?.mcpAvailable ? "text-purple-400" : "text-white/30"}`} />
                  <span className={`text-sm font-mono font-bold ${online && status?.mcpAvailable ? "text-purple-300" : "text-white/30"}`}>
                    GP MCP {online && status?.mcpAvailable ? "Connected" : "Offline"}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  {online && status?.mcpAvailable
                    ? "MCP tools at gpcybersecurity.com available. Local AI fallback always running."
                    : "MCP calls queue locally. Local AI equivalent runs instead."}
                </p>
              </div>
            </div>

            {/* BFS Partner Tools shortcuts */}
            <div className="rounded-lg border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Users className="h-4 w-4 text-cyan-400" />
                <span className="text-sm font-mono font-bold">BFS Partner Tools</span>
                <span className="text-[11px] font-mono text-slate-400">Quick access · Project Controls &amp; Capstone</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Link href="/project-controls-hub">
                  <div className="group cursor-pointer rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 hover:border-cyan-700/40 transition p-4 flex items-start gap-3">
                    <div className="mt-0.5 p-1.5 rounded bg-cyan-900/30 border border-cyan-700/30">
                      <BarChart2 className="h-4 w-4 text-cyan-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-mono font-bold text-white group-hover:text-cyan-300 transition">PM &amp; Controls Hub</div>
                      <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        Schedule, EVM, Monte Carlo, spend forensics, and COTS integrations — all project controls disciplines in one place.
                      </div>
                    </div>
                    <Globe className="h-3.5 w-3.5 text-slate-500 group-hover:text-cyan-400 transition shrink-0 mt-0.5" />
                  </div>
                </Link>
                <Link href="/bfs-partner-capstone">
                  <div className="group cursor-pointer rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 hover:border-emerald-700/40 transition p-4 flex items-start gap-3">
                    <div className="mt-0.5 p-1.5 rounded bg-emerald-900/30 border border-emerald-700/30">
                      <Shield className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-mono font-bold text-white group-hover:text-emerald-300 transition">BFS Partner Capstone</div>
                      <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        Platform production brief, white-label capstone, and deployment tiers from home networks to nuclear DMZs.
                      </div>
                    </div>
                    <Globe className="h-3.5 w-3.5 text-slate-500 group-hover:text-emerald-400 transition shrink-0 mt-0.5" />
                  </div>
                </Link>
              </div>
            </div>

            {/* Zapier hooks management */}
            <div className="rounded-lg border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-yellow-400" />
                  <span className="text-sm font-mono font-bold">Zapier Webhook Registry</span>
                  <span className="text-[11px] font-mono text-slate-400">MARKETING_API_KEY · Bearer token</span>
                </div>
                <button
                  onClick={() => setShowHook(true)}
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono border border-yellow-700/40 text-yellow-300 bg-yellow-900/20 rounded hover:bg-yellow-900/40 transition"
                >
                  <Plus className="h-3 w-3" /> Register Hook
                </button>
              </div>
              {hooks.length === 0 ? (
                <p className="text-xs font-mono text-slate-400">
                  No Zapier webhooks registered yet. Register a hook to fire when tasks complete, security events occur, or workflows finish.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {hooks.map(h => (
                    <div key={h.id} className="flex items-center gap-3 px-3 py-2 rounded bg-black/30 border border-white/5">
                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${h.active ? "bg-yellow-400" : "bg-white/20"}`} />
                      <span className="text-xs font-mono flex-1 text-slate-200">{h.name}</span>
                      <span className="text-[11px] font-mono text-slate-300 bg-white/8 px-2 py-0.5 rounded border border-white/10">{h.event_type}</span>
                      <span className="text-[11px] font-mono text-slate-400">{h.fire_count} fired</span>
                      {h.last_fired && <span className="text-[11px] font-mono text-slate-500">{fmtTs(h.last_fired)}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent tasks */}
            <div className="rounded-lg border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Cpu className="h-4 w-4 text-cyan-400" />
                <span className="text-sm font-mono font-bold">Recent Tasks</span>
              </div>
              {tasks.length === 0 ? (
                <p className="text-xs font-mono text-slate-400">No tasks yet. Create one or run a workflow.</p>
              ) : (
                <div className="space-y-1.5">
                  {tasks.slice(0, 8).map(t => (
                    <div key={t.id} className="flex items-center gap-3 px-3 py-2 rounded bg-black/30 border border-white/5">
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase tracking-widest shrink-0 ${TASK_STATUS_COLORS[t.status] ?? "text-white/40"}`}>
                        {t.status.replace("_", " ")}
                      </span>
                      <span className="text-xs font-mono flex-1 truncate text-slate-200">{t.title}</span>
                      <span className="text-[11px] font-mono text-slate-300 bg-white/8 px-1.5 py-0.5 rounded border border-white/10 shrink-0">{t.task_type}</span>
                      <span className="text-[11px] font-mono text-slate-500 shrink-0">{fmtTs(t.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Workflows Tab ────────────────────────────────────────────────── */}
        {tab === "workflows" && (
          <div className="space-y-3">
            {workflows.map(wf => (
              <div key={wf.id} className={`rounded-lg border bg-white/5 overflow-hidden transition ${wf.active ? "border-white/15" : "border-white/5 opacity-60"}`}>
                <div className="px-4 py-3 flex items-start gap-3 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-mono font-semibold text-sm">{wf.name}</span>
                      <span className="text-[11px] font-mono text-slate-300 bg-white/8 px-1.5 py-0.5 rounded border border-white/10">
                        {TRIGGER_LABELS[wf.trigger_type] ?? wf.trigger_type}
                      </span>
                      <span className={`text-[11px] font-mono px-1.5 py-0.5 rounded border ${wf.run_offline ? "border-cyan-700/30 text-cyan-400" : "border-white/10 text-white/20"}`}>
                        {wf.run_offline ? "📡 Offline" : "Online only"}
                      </span>
                      {wf.run_online && (
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-yellow-700/30 text-yellow-400">
                          ⚡ Online
                        </span>
                      )}
                    </div>
                    {wf.description && (
                      <p className="text-xs text-slate-300 mt-0.5 mb-2">{wf.description}</p>
                    )}
                    {/* Steps pipeline */}
                    <div className="flex items-center gap-1 flex-wrap mt-1">
                      {(Array.isArray(wf.steps) ? wf.steps : []).map((step, i) => (
                        <div key={step.id ?? i} className="flex items-center gap-1">
                          {i > 0 && <span className="text-slate-500 text-xs">→</span>}
                          <span className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border ${
                            step.requires_approval
                              ? "border-amber-700/40 bg-amber-900/20 text-amber-300"
                              : step.type === "zapier"
                              ? "border-yellow-700/30 bg-yellow-900/10 text-yellow-300"
                              : step.type === "mcp"
                              ? "border-purple-700/30 bg-purple-900/10 text-purple-300"
                              : "border-white/10 bg-white/5 text-white/60"
                          }`}>
                            <span>{STEP_TYPE_ICONS[step.type] ?? "◦"}</span>
                            <span>{step.label}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-slate-400">{wf.run_count} run(s)</span>
                    {wf.last_run_at && (
                      <span className="text-[11px] font-mono text-slate-500">{fmtTs(wf.last_run_at)}</span>
                    )}
                    <button
                      onClick={() => toggleWorkflow(wf.id)}
                      className="text-white/40 hover:text-white/70 transition"
                      title={wf.active ? "Deactivate" : "Activate"}
                    >
                      {wf.active
                        ? <ToggleRight className="h-5 w-5 text-emerald-400" />
                        : <ToggleLeft className="h-5 w-5" />}
                    </button>
                    <button
                      onClick={() => runWorkflow(wf.id)}
                      disabled={!wf.active || runningWf === wf.id}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono border border-cyan-700/50 text-cyan-300 bg-cyan-900/20 rounded hover:bg-cyan-900/40 transition disabled:opacity-40"
                    >
                      <Play className="h-3 w-3" />
                      {runningWf === wf.id ? "Running…" : "Run"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── Network Security Tab ──────────────────────────────────────────── */}
        {tab === "network" && (
          <div className="space-y-3">
            <div className="flex items-start gap-3 px-4 py-3 rounded-lg border border-cyan-700/20 bg-cyan-950/20">
              <Lock className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-300">
                <span className="text-cyan-300 font-mono font-bold">Passive scan only.</span>{" "}
                The Pi reads the local ARP table and probes ports via TCP connect — no packets sent beyond a SYN.
                Nothing on your network changes without explicit human approval below.
                Every remediation action is logged with who approved it.
              </div>
            </div>

            {findings.length === 0 ? (
              <div className="border border-dashed border-white/10 rounded-lg p-12 text-center">
                <Shield className="h-8 w-8 text-white/20 mx-auto mb-3" />
                <div className="text-sm font-mono text-slate-400 mb-4">No findings yet. Run a network scan to discover devices and check for security issues.</div>
                <button
                  onClick={runNetworkScan}
                  disabled={scanning}
                  className="px-4 py-2 text-xs font-mono uppercase tracking-widest bg-cyan-900/30 border border-cyan-700/50 text-cyan-300 rounded hover:bg-cyan-900/50 transition disabled:opacity-50"
                >
                  {scanning ? "Scanning…" : "Run Passive Scan"}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {findings.map(f => (
                  <div key={f.id} className={`border rounded-lg bg-white/5 px-4 py-3 flex items-start gap-3 flex-wrap ${
                    f.status === "pending" ? "border-white/15" : "border-white/5 opacity-50"
                  }`}>
                    <span className={`px-2 py-0.5 rounded-full border text-[11px] font-mono uppercase tracking-widest mt-0.5 shrink-0 ${SEVERITY_COLORS[f.severity] ?? ""}`}>
                      {f.severity}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono font-semibold text-white">{f.device_ip}</span>
                        {f.device_mac && <span className="text-[11px] font-mono text-slate-400">{f.device_mac}</span>}
                        <span className="text-[11px] font-mono text-slate-300 bg-white/8 px-1.5 py-0.5 rounded border border-white/10">{f.finding_type}</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">{f.description}</p>
                      <p className="text-[11px] font-mono text-cyan-300 mt-1">
                        → {f.recommendation}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">{fmtTs(f.found_at)}</span>
                    {f.status === "pending" && (
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => approveFinding(f.id)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-emerald-900/30 border border-emerald-700/50 text-emerald-300 rounded hover:bg-emerald-900/50 transition"
                        >
                          <CheckCircle className="h-3 w-3" /> Approve Fix
                        </button>
                        <button
                          onClick={() => ignoreFinding(f.id)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-white/5 border border-white/10 text-white/40 rounded hover:bg-white/10 transition"
                        >
                          <XCircle className="h-3 w-3" /> Ignore
                        </button>
                      </div>
                    )}
                    {f.status !== "pending" && (
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded border shrink-0 ${
                        f.status === "approved_fix" ? "border-emerald-700/30 text-emerald-400" : "border-white/10 text-white/30"
                      }`}>
                        {f.status.replace("_", " ")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Approvals Tab ─────────────────────────────────────────────────── */}
        {tab === "approvals" && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 px-4 py-3 rounded-lg border border-amber-700/20 bg-amber-950/10">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-300">
                <span className="text-amber-300 font-mono font-bold">Human-in-the-loop gate.</span>{" "}
                Any task that touches the network, executes system changes, or is flagged high-risk waits here.
                Approve to queue for execution. Reject to cancel. Nothing runs until you approve.
              </div>
            </div>

            {/* Pending tasks */}
            {pendingTasks.length > 0 && (
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 mb-2">
                  Tasks Awaiting Approval ({pendingTasks.length})
                </div>
                <div className="space-y-2">
                  {pendingTasks.map(t => (
                    <div key={t.id} className="border border-amber-700/30 rounded-lg bg-amber-950/10 px-4 py-3 flex items-center gap-3 flex-wrap">
                      <span className="text-[11px] font-mono text-amber-300 bg-amber-900/30 px-1.5 py-0.5 rounded border border-amber-700/30 shrink-0">
                        {t.task_type}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-mono font-semibold">{t.title}</div>
                        {t.description && <div className="text-xs text-slate-300 mt-0.5">{t.description}</div>}
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          Source: {t.source} · Priority: {t.priority} · {fmtTs(t.created_at)}
                        </div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button onClick={() => approveTask(t.id)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-emerald-900/30 border border-emerald-700/50 text-emerald-300 rounded hover:bg-emerald-900/50 transition">
                          <CheckCircle className="h-3 w-3" /> Approve
                        </button>
                        <button onClick={() => rejectTask(t.id)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-red-900/20 border border-red-700/40 text-red-300 rounded hover:bg-red-900/40 transition">
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pending network findings */}
            {pendingFindings.length > 0 && (
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-red-400 mb-2">
                  Network Findings Awaiting Review ({pendingFindings.length})
                </div>
                <div className="space-y-2">
                  {pendingFindings.map(f => (
                    <div key={f.id} className="border border-white/15 rounded-lg bg-white/5 px-4 py-3 flex items-start gap-3 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-mono uppercase tracking-widest mt-0.5 shrink-0 ${SEVERITY_COLORS[f.severity] ?? ""}`}>
                        {f.severity}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-mono font-semibold text-white">{f.device_ip} · {f.finding_type}</div>
                        <p className="text-xs text-slate-300 mt-0.5">{f.description}</p>
                        <p className="text-[11px] font-mono text-cyan-300 mt-1">→ {f.recommendation}</p>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button onClick={() => approveFinding(f.id)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-emerald-900/30 border border-emerald-700/50 text-emerald-300 rounded hover:bg-emerald-900/50 transition">
                          <CheckCircle className="h-3 w-3" /> Approve Fix
                        </button>
                        <button onClick={() => ignoreFinding(f.id)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-white/5 border border-white/10 text-white/40 rounded hover:bg-white/10 transition">
                          <XCircle className="h-3 w-3" /> Ignore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {totalPending === 0 && (
              <div className="border border-dashed border-white/10 rounded-lg p-12 text-center">
                <CheckCircle className="h-8 w-8 text-emerald-400 mx-auto mb-3" />
                <div className="text-sm font-mono text-slate-300">No pending approvals. All clear.</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── New Task Modal ───────────────────────────────────────────────────── */}
      {showTask && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0d1117] border border-white/15 rounded-xl w-full max-w-md p-6 space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-400 mb-1">Agentic Task</div>
              <h2 className="text-lg font-display font-bold">Create Task</h2>
              <p className="text-xs text-slate-300 mt-1">
                Offline tasks run via local Ollama. Network-touching tasks go to the Approvals queue automatically.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-slate-300">Task Title *</label>
                <input
                  className="w-full mt-1 px-3 py-2 bg-black/50 border border-white/15 rounded text-sm font-mono focus:outline-none focus:border-cyan-500"
                  placeholder="e.g. Summarize compliance posture for Q3"
                  value={taskTitle}
                  onChange={e => setTaskTitle(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-mono uppercase tracking-widest text-slate-300">Type</label>
                  <select
                    className="w-full mt-1 px-3 py-2 bg-black/50 border border-white/15 rounded text-sm font-mono focus:outline-none focus:border-cyan-500"
                    value={taskType}
                    onChange={e => setTaskType(e.target.value)}
                  >
                    <option value="ai_local">Local AI (Offline)</option>
                    <option value="zapier">Zapier (Online)</option>
                    <option value="mcp">GP MCP (Online)</option>
                    <option value="network_scan">Network Scan</option>
                    <option value="compliance">Compliance Check</option>
                    <option value="general">General</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-mono uppercase tracking-widest text-slate-300">Priority</label>
                  <select
                    className="w-full mt-1 px-3 py-2 bg-black/50 border border-white/15 rounded text-sm font-mono focus:outline-none focus:border-cyan-500"
                    value={taskPriority}
                    onChange={e => setTaskPriority(e.target.value)}
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowTask(false)}
                className="px-4 py-2 text-sm border border-white/15 rounded hover:bg-white/5 transition">
                Cancel
              </button>
              <button onClick={submitTask} disabled={taskBusy || !taskTitle}
                className="px-4 py-2 text-sm bg-cyan-700 text-white rounded hover:bg-cyan-600 transition disabled:opacity-50 font-mono">
                {taskBusy ? "Creating…" : "Create Task"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── New Zapier Hook Modal ─────────────────────────────────────────────── */}
      {showHook && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0d1117] border border-white/15 rounded-xl w-full max-w-md p-6 space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-yellow-400 mb-1">Zapier Webhook</div>
              <h2 className="text-lg font-display font-bold">Register Webhook</h2>
              <p className="text-xs text-slate-300 mt-1">
                Webhooks fire via MARKETING_API_KEY (Bearer) when the selected event occurs. Queued offline.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-slate-300">Name *</label>
                <input className="w-full mt-1 px-3 py-2 bg-black/50 border border-white/15 rounded text-sm font-mono focus:outline-none focus:border-yellow-500"
                  placeholder="e.g. Security Alert → Slack" value={hookName} onChange={e => setHookName(e.target.value)} />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-slate-300">Zapier Webhook URL *</label>
                <input className="w-full mt-1 px-3 py-2 bg-black/50 border border-white/15 rounded text-sm font-mono focus:outline-none focus:border-yellow-500"
                  placeholder="https://hooks.zapier.com/hooks/catch/…" value={hookUrl} onChange={e => setHookUrl(e.target.value)} />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-slate-300">Event Type</label>
                <select className="w-full mt-1 px-3 py-2 bg-black/50 border border-white/15 rounded text-sm font-mono focus:outline-none focus:border-yellow-500"
                  value={hookEvent} onChange={e => setHookEvent(e.target.value)}>
                  {["task_complete","task_approved","task_rejected","security_scan_complete",
                    "new_device_found","high_severity_finding","workflow_run","daily_briefing",
                    "compliance_drift","mcp_result"].map(ev => (
                    <option key={ev} value={ev}>{ev}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowHook(false)}
                className="px-4 py-2 text-sm border border-white/15 rounded hover:bg-white/5 transition">Cancel</button>
              <button onClick={submitHook} disabled={hookBusy || !hookName || !hookUrl}
                className="px-4 py-2 text-sm bg-yellow-700 text-white rounded hover:bg-yellow-600 transition disabled:opacity-50 font-mono">
                {hookBusy ? "Registering…" : "Register Hook"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
