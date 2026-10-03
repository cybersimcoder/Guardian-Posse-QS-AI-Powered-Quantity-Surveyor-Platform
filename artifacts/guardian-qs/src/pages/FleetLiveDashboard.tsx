/**
 * FAM-HCC — Fleet Live Dashboard  (GP-#2946 · HCCB)
 * MacBook Pro Hub sovereign cluster control — real-time Pi fleet visibility
 */

import { useEffect, useRef, useState } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { LocalHubFleetView } from "@/components/LocalHubFleetView";
import { EdgePresencePanel } from "@/components/EdgePresencePanel";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type Health = "online" | "stale" | "dead";

interface FleetNode {
  node_id: string;
  wl_id: string | null;
  current_version: string | null;
  target_version: string | null;
  last_check_at: string | null;
  last_ack_at: string | null;
  ack_status: string | null;
  ip_addr: string | null;
  hostname: string | null;
  arc_enrolled: boolean;
  health: Health;
  health_score: number;
  pending_cmds: number;
  open_alerts: number;
}

interface FleetAlert {
  id: string;
  node_id: string;
  severity: string;
  source: string | null;
  message: string;
  ts: string;
  acked_at: string | null;
}

type CommandType = "ping" | "status" | "recertify" | "update" | "restart";
type Filter = "all" | Health;

// ── Helpers ───────────────────────────────────────────────────────────────────

function relativeTime(iso: string | null): string {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 5)  return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const HEALTH_COLOR: Record<Health, { dot: string; badge: string; text: string; row: string }> = {
  online: {
    dot:   "bg-green-400 shadow-[0_0_8px_2px_rgba(74,222,128,0.5)]",
    badge: "bg-green-500/15 text-green-400 border-green-500/30",
    text:  "text-green-400",
    row:   "border-green-500/10",
  },
  stale: {
    dot:   "bg-yellow-400 shadow-[0_0_8px_2px_rgba(250,204,21,0.4)]",
    badge: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    text:  "text-yellow-400",
    row:   "border-yellow-500/10",
  },
  dead: {
    dot:   "bg-red-500",
    badge: "bg-red-500/15 text-red-400 border-red-500/30",
    text:  "text-red-400",
    row:   "border-red-500/10",
  },
};

const CMD_LABELS: Record<CommandType, { label: string; icon: string; color: string }> = {
  ping:      { label: "Ping",       icon: "📡", color: "hover:bg-blue-500/20   text-blue-400   border-blue-500/30" },
  status:    { label: "Status",     icon: "📊", color: "hover:bg-cyan-500/20   text-cyan-400   border-cyan-500/30" },
  recertify: { label: "Recertify",  icon: "🔏", color: "hover:bg-indigo-500/20 text-indigo-400 border-indigo-500/30" },
  update:    { label: "Update",     icon: "⬆",  color: "hover:bg-teal-500/20   text-teal-400   border-teal-500/30" },
  restart:   { label: "Restart",    icon: "🔄", color: "hover:bg-orange-500/20 text-orange-400 border-orange-500/30" },
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function FleetLiveDashboard() {
  const { authSource } = useAuth();
  return authSource === "platform" ? <LocalHubFleetView /> : <CloudFleetLiveDashboard />;
}

function CloudFleetLiveDashboard() {
  const { isSignedIn, userId } = useAuth();
  const [workspace, setWorkspace] = useState(() => new URLSearchParams(window.location.search).get("wlId")?.trim().slice(0, 128) ?? "");
  const [workspaceDraft, setWorkspaceDraft] = useState(workspace);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [nodes,       setNodes]       = useState<FleetNode[]>([]);
  const [alerts,      setAlerts]      = useState<FleetAlert[]>([]);
  const [fleetScore,  setFleetScore]  = useState(0);
  const [total,       setTotal]       = useState(0);
  const [online,      setOnline]      = useState(0);
  const [stale,       setStale]       = useState(0);
  const [dead,        setDead]        = useState(0);
  const [connected,   setConnected]   = useState(false);
  const [filter,      setFilter]      = useState<Filter>("all");
  const [selected,    setSelected]    = useState<FleetNode | null>(null);
  const [cmdLoading,  setCmdLoading]  = useState<Record<string, boolean>>({});
  const [cmdFeedback, setCmdFeedback] = useState<Record<string, string>>({});
  const [search,      setSearch]      = useState("");
  const [lastUpdate,  setLastUpdate]  = useState<Date | null>(null);

  const esRef = useRef<EventSource | null>(null);
  const scopeRef = useRef("");
  scopeRef.current = `${userId ?? ""}:${workspace}:${isSignedIn}`;

  // ── SSE connection (HCCA) ──────────────────────────────────────────────────
  useEffect(() => {
    setNodes([]); setAlerts([]); setSelected(null); setLastUpdate(null);
    setConnected(false); setTotal(0); setOnline(0); setStale(0); setDead(0); setFleetScore(0);
    setStreamError(null); setCmdLoading({}); setCmdFeedback({});
    if (!isSignedIn || !workspace) return;
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    function connect() {
      if (!active) return;
      const es = new EventSource(`${API}/api/hcc/fleet/stream?wlId=${encodeURIComponent(workspace)}`, { withCredentials: true });
      esRef.current = es;

      es.onopen = () => { if (active) setStreamError(null); };

      es.onmessage = (e) => {
        if (!active) return;
        try {
          const msg = JSON.parse(e.data as string) as {
            type: string; nodes?: FleetNode[]; total?: number;
            online?: number; stale?: number; dead?: number; fleetScore?: number;
          };
          if (msg.type === "fleet" && Array.isArray(msg.nodes) && msg.nodes.every(node =>
            node && typeof node.node_id === "string" && ["online", "stale", "dead"].includes(node.health))) {
            if (!active) return;
            setConnected(true);
            setStreamError(null);
            setNodes(msg.nodes);
            setTotal(msg.total ?? 0);
            setOnline(msg.online ?? 0);
            setStale(msg.stale ?? 0);
            setDead(msg.dead ?? 0);
            setFleetScore(msg.fleetScore ?? 0);
            setLastUpdate(new Date());
          } else if (msg.type === "error") {
            setConnected(false); setNodes([]); setLastUpdate(null);
            setStreamError("Workspace fleet query failed. Current telemetry is unknown.");
          }
        } catch { /* ignore parse errors */ }
      };

      es.onerror = () => {
        if (!active) return;
        setConnected(false);
        setNodes([]); setLastUpdate(null);
        setStreamError("Fleet stream unavailable. Check sign-in, workspace membership and the API.");
        es.close();
        reconnectTimer = setTimeout(connect, 5_000);
      };
    }
    connect();
    return () => { active = false; if (reconnectTimer) clearTimeout(reconnectTimer); esRef.current?.close(); };
  }, [workspace, userId, isSignedIn]);

  useEffect(() => {
    if (!lastUpdate) return;
    const timer = setInterval(() => {
      if (Date.now() - lastUpdate.getTime() > 15_000) {
        setConnected(false); setNodes([]);
        setStreamError("Fleet snapshot is stale. Current reporting is unknown.");
      }
    }, 5_000);
    return () => clearInterval(timer);
  }, [lastUpdate]);

  // ── Load alerts ───────────────────────────────────────────────────────────
  const loadAlerts = async () => {
    if (!isSignedIn || !workspace || !lastUpdate) return;
    const scope = scopeRef.current;
    const res = await fetch(`${API}/api/hcc/alerts?limit=20&unacked=true&wlId=${encodeURIComponent(workspace)}`, {
      headers: apiHeaders(),
      credentials: "include",
    }).catch(() => null);
    if (res?.ok && scope === scopeRef.current) {
      const d = await res.json() as { alerts?: FleetAlert[] };
      if (scope === scopeRef.current) setAlerts(d.alerts ?? []);
    }
  };

  useEffect(() => { void loadAlerts(); }, [lastUpdate, workspace, isSignedIn]);

  // ── Issue command (HCCC) ──────────────────────────────────────────────────
  const issueCommand = async (nodeId: string, type: CommandType) => {
    if (!isSignedIn || !workspace || !connected) return;
    const key = `${nodeId}:${type}`;
    setCmdLoading((p) => ({ ...p, [key]: true }));
    setCmdFeedback((p) => ({ ...p, [key]: "" }));
    try {
      const res = await fetch(`${API}/api/hcc/command`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify({ nodeId, wlId: workspace, commandType: type }),
      });
      const d = await res.json() as { ok?: boolean; error?: string };
      setCmdFeedback((p) => ({
        ...p, [key]: d.ok ? "✓ queued" : (d.error ?? "error"),
      }));
      setTimeout(() => setCmdFeedback((p) => ({ ...p, [key]: "" })), 3_000);
    } catch {
      setCmdFeedback((p) => ({ ...p, [key]: "network error" }));
    } finally {
      setCmdLoading((p) => ({ ...p, [key]: false }));
    }
  };

  // ── Ack alert ─────────────────────────────────────────────────────────────
  const ackAlert = async (alertId: string) => {
    if (!isSignedIn || !workspace || !connected) return;
    await fetch(`${API}/api/hcc/alerts/${alertId}/ack?wlId=${encodeURIComponent(workspace)}`, {
      method: "POST",
      headers: apiHeaders(),
      credentials: "include",
    }).catch(() => {});
    void loadAlerts();
  };

  // ── Filtered nodes ────────────────────────────────────────────────────────
  const filtered = nodes.filter((n) => {
    if (filter !== "all" && n.health !== filter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        n.node_id.toLowerCase().includes(q) ||
        (n.hostname ?? "").toLowerCase().includes(q) ||
        (n.ip_addr ?? "").includes(q)
      );
    }
    return true;
  });

  const scoreColor =
    fleetScore >= 85 ? "text-green-400" :
    fleetScore >= 60 ? "text-yellow-400" : "text-red-400";

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="border-b border-gray-800 bg-gray-900/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold tracking-tight text-white">Fleet Live</span>
            <span className="text-xs text-gray-500 font-mono">Hub Cluster Command · FAM-HCC · GP-#2945–#2954</span>
          </div>
          <div className="flex items-center gap-4">
            {lastUpdate && (
              <span className="text-xs text-gray-500">
                Updated {relativeTime(lastUpdate.toISOString())}
              </span>
            )}
            <div className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-full border ${
              connected
                ? "bg-green-500/10 border-green-500/30 text-green-400"
                : "bg-red-500/10 border-red-500/30 text-red-400"
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-green-400 animate-pulse" : "bg-red-500"}`} />
              {connected ? "LIVE" : "RECONNECTING"}
            </div>
            <div className={`text-2xl font-black tabular-nums ${scoreColor}`}>
              {connected ? fleetScore : "—"}
              <span className="text-sm font-normal text-gray-500">/100</span>
            </div>
          </div>
        </div>

        {isSignedIn && <div className="mx-auto max-w-7xl px-4 pb-4">
          <p className="mb-2 text-xs text-gray-400">Paired Edge infrastructure is separate from managed-fleet command targets and fleet scores.</p>
          <EdgePresencePanel />
        </div>}
        <div className="mx-auto max-w-7xl px-4 pb-4 space-y-2">
          <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setWorkspace(workspaceDraft.trim()); }}>
            <label>Workspace ID <input className="rounded bg-gray-900 p-2" value={workspaceDraft} onChange={event => setWorkspaceDraft(event.target.value)} maxLength={128} required /></label>
            <button className="rounded border border-gray-600 px-3" type="submit">Read workspace fleet</button>
          </form>
          {!isSignedIn && <p role="status">Sign in to read your authorized workspace fleet.</p>}
          {!workspace && <p role="status">Select a workspace before requesting fleet data.</p>}
          {streamError && <p role="alert" className="text-red-300">{streamError}</p>}
          <p className="text-xs text-gray-400">Workspace-authorized legacy operational presence is not independently node-signed identity. A local platform account does not grant cloud workspace access.</p>
        </div>
        {/* Stats strip */}
        <div className="max-w-7xl mx-auto px-4 pb-3 flex items-center gap-6">
          {[
            { label: "Total",  val: total,  color: "text-gray-300" },
            { label: "Online", val: online, color: "text-green-400" },
            { label: "Stale",  val: stale,  color: "text-yellow-400" },
            { label: "Dead",   val: dead,   color: "text-red-400" },
          ].map(({ label, val, color }) => (
            <div key={label} className="flex items-baseline gap-1.5">
              <span className={`text-xl font-bold tabular-nums ${color}`}>{connected ? val : "—"}</span>
              <span className="text-xs text-gray-500">{label}</span>
            </div>
          ))}
          {alerts.length > 0 && (
            <div className="ml-auto flex items-center gap-1.5 text-xs text-amber-400 border border-amber-500/30 bg-amber-500/10 px-2 py-1 rounded-full">
              <span>⚠</span>
              <span>{alerts.length} open alert{alerts.length !== 1 ? "s" : ""}</span>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 flex gap-6">

        {/* ── Main fleet panel ────────────────────────────────────────────── */}
        <div className="flex-1 min-w-0">

          {/* Filter + search bar */}
          <div className="flex items-center gap-3 mb-4">
            <div className="flex rounded-lg border border-gray-800 overflow-hidden text-xs">
              {(["all", "online", "stale", "dead"] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1.5 capitalize transition-colors ${
                    filter === f
                      ? "bg-gray-700 text-white"
                      : "text-gray-400 hover:bg-gray-800"
                  }`}
                >
                  {f === "all" ? `All (${connected ? total : "—"})` :
                   f === "online" ? `Online (${connected ? online : "—"})` :
                   f === "stale"  ? `Stale (${connected ? stale : "—"})` :
                   `Dead (${connected ? dead : "—"})`}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              placeholder="Search nodes, hostnames, IPs…"
              className="flex-1 bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-gray-600"
            />
          </div>

          {/* Node list */}
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-gray-600">
              {!connected || total === 0 ? (
                <>
                  <div className="text-5xl mb-4">📡</div>
                  <p className="text-sm font-medium text-gray-500">{connected ? "No Pi nodes are visible in this workspace" : "Fleet telemetry unavailable"}</p>
                  <p className="text-xs mt-1">A missing stream is not proof that a Pi is offline.</p>
                </>
              ) : (
                <>
                  <div className="text-3xl mb-3">🔍</div>
                  <p className="text-sm text-gray-500">No nodes match your filter</p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((node) => {
                const hc = HEALTH_COLOR[node.health];
                const isSelected = selected?.node_id === node.node_id;
                return (
                  <div key={node.node_id}>
                    <div
                      className={`bg-gray-900 border rounded-xl px-4 py-3 cursor-pointer transition-all ${
                        isSelected
                          ? "border-indigo-500/50 bg-indigo-900/10"
                          : `${hc.row} hover:border-gray-700`
                      }`}
                      onClick={() => setSelected(isSelected ? null : node)}
                    >
                      <div className="flex items-center gap-3">
                        {/* Health dot */}
                        <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${hc.dot}`} />

                        {/* Node identity */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-sm font-semibold text-white truncate">
                              {node.hostname ?? node.node_id}
                            </span>
                            {node.hostname && node.hostname !== node.node_id && (
                              <span className="font-mono text-xs text-gray-500 truncate">
                                {node.node_id}
                              </span>
                            )}
                            <span className={`text-xs px-1.5 py-0.5 rounded-full border capitalize ${hc.badge}`}>
                              {node.health}
                            </span>
                            {node.arc_enrolled && (
                              <span className="text-xs px-1.5 py-0.5 rounded-full border bg-indigo-500/10 text-indigo-400 border-indigo-500/30">
                                ARCS
                              </span>
                            )}
                            {node.pending_cmds > 0 && (
                              <span className="text-xs px-1.5 py-0.5 rounded-full border bg-blue-500/10 text-blue-400 border-blue-500/30">
                                {node.pending_cmds} pending
                              </span>
                            )}
                            {node.open_alerts > 0 && (
                              <span className="text-xs px-1.5 py-0.5 rounded-full border bg-amber-500/10 text-amber-400 border-amber-500/30">
                                ⚠ {node.open_alerts}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-4 mt-1 text-xs text-gray-500">
                            {node.ip_addr && <span>{node.ip_addr}</span>}
                            {node.current_version && <span>v{node.current_version}</span>}
                            <span>Seen {relativeTime(node.last_check_at)}</span>
                            <span className={`font-semibold ${
                              node.health_score >= 85 ? "text-green-500" :
                              node.health_score >= 60 ? "text-yellow-500" : "text-red-500"
                            }`}>Score {node.health_score}</span>
                          </div>
                        </div>

                        {/* Quick commands */}
                        <div
                          className="flex items-center gap-1.5 flex-shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(["ping", "status", "recertify"] as CommandType[]).map((type) => {
                            const key = `${node.node_id}:${type}`;
                            const loading = cmdLoading[key];
                            const feedback = cmdFeedback[key];
                            const cmd = CMD_LABELS[type];
                            return (
                              <button
                                key={type}
                                onClick={() => void issueCommand(node.node_id, type)}
                                disabled={loading}
                                title={cmd.label}
                                 className={`text-xs px-2 py-1 rounded-lg border transition-colors ${cmd.color} border-current disabled:opacity-40`}
                              >
                                {feedback ? feedback : loading ? "…" : `${cmd.icon} ${cmd.label}`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Expanded node detail */}
                    {isSelected && (
                      <div className="mt-1 bg-gray-900/50 border border-indigo-500/20 rounded-xl p-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 text-xs">
                          {[
                            ["Node ID",       node.node_id],
                            ["Hostname",      node.hostname ?? "—"],
                            ["IP Address",    node.ip_addr ?? "—"],
                            ["WL ID",         node.wl_id ?? "—"],
                            ["Current Ver",   node.current_version ?? "—"],
                            ["Target Ver",    node.target_version ?? "—"],
                            ["Last Check",    relativeTime(node.last_check_at)],
                            ["Last Ack",      relativeTime(node.last_ack_at)],
                            ["Ack Status",    node.ack_status ?? "—"],
                            ["ARCS Enrolled", node.arc_enrolled ? "Yes" : "No"],
                            ["Health Score",  `${node.health_score}/100`],
                            ["Open Alerts",   String(node.open_alerts)],
                          ].map(([label, val]) => (
                            <div key={label}>
                              <div className="text-gray-600 mb-0.5">{label}</div>
                              <div className="text-gray-200 font-mono truncate">{val}</div>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-gray-500 mr-2">Issue command:</span>
                          {(Object.entries(CMD_LABELS) as [CommandType, typeof CMD_LABELS[CommandType]][]).map(([type, cmd]) => {
                            const key = `${node.node_id}:${type}`;
                            const loading = cmdLoading[key];
                            const feedback = cmdFeedback[key];
                            return (
                              <button
                                key={type}
                                onClick={() => void issueCommand(node.node_id, type)}
                                disabled={loading}
                                 className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${cmd.color} border-current disabled:opacity-40`}
                              >
                                {feedback ? feedback : loading ? "Sending…" : `${cmd.icon} ${cmd.label}`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Alert sidebar ───────────────────────────────────────────────── */}
        {alerts.length > 0 && (
          <div className="w-72 flex-shrink-0">
            <div className="sticky top-28">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Open Alerts
              </h3>
              <div className="space-y-2">
                {alerts.map((alert) => (
                  <div
                    key={alert.id}
                     className={`bg-gray-900 rounded-lg p-3 border text-xs ${
                      alert.severity === "critical"
                        ? "border-red-500/30"
                        : alert.severity === "warn"
                        ? "border-yellow-500/30"
                        : "border-gray-800"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className={`font-semibold uppercase text-[10px] ${
                        alert.severity === "critical" ? "text-red-400" :
                        alert.severity === "warn" ? "text-yellow-400" : "text-gray-400"
                      }`}>{alert.severity}</span>
                      <button
                        onClick={() => void ackAlert(alert.id)}
                         className="text-gray-600 hover:text-gray-400 text-[10px] flex-shrink-0"
                      >
                        ✕ ack
                      </button>
                    </div>
                    <p className="text-gray-300 leading-snug">{alert.message}</p>
                    <div className="mt-1.5 flex items-center justify-between text-gray-600">
                      <span className="font-mono truncate max-w-[120px]">{alert.node_id}</span>
                      <span>{relativeTime(alert.ts)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Inventory reference ─────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 pb-8">
        <div className="border-t border-gray-800 pt-6">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
            FAM-HCC Invention Register — GP-#2945–#2954
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            {[
              { gp: "GP-#2945", id: "HCCA", name: "Fleet Sentinel SSE" },
              { gp: "GP-#2946", id: "HCCB", name: "Fleet Live Dashboard" },
              { gp: "GP-#2947", id: "HCCC", name: "Command Dispatch Queue" },
              { gp: "GP-#2948", id: "HCCD", name: "Pi Command Poll" },
              { gp: "GP-#2949", id: "HCCE", name: "Command Ack Chain" },
              { gp: "GP-#2950", id: "HCCF", name: "Node Detail & Action" },
              { gp: "GP-#2951", id: "HCCG", name: "Fleet Alert Aggregator" },
              { gp: "GP-#2952", id: "HCCH", name: "Remote Recertify" },
              { gp: "GP-#2953", id: "HCCI", name: "Fleet Health Score" },
              { gp: "GP-#2954", id: "HCCJ", name: "Cluster Audit Chain" },
            ].map(({ gp, id, name }) => (
              <div key={id} className="bg-gray-900 border border-gray-800 rounded-lg p-2.5">
                <div className="text-indigo-400 font-mono font-bold">{id}</div>
                <div className="text-gray-500 text-[10px]">{gp}</div>
                <div className="text-gray-300 mt-0.5">{name}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}
