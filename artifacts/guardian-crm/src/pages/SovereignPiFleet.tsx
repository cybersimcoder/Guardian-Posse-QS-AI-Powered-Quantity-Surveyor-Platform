/**
 * SovereignPi Fleet Dashboard
 * Shows live CRTA attestation receipts for all 7 SovereignPi hardware nodes.
 * GP-#1847–#1853 · FPEH-CR / GHUB-CR / MNTX-CR / PTEX-CR / PCMS-CR / PQPI-CR / CCPI-CR
 */

import { useEffect, useState, useCallback } from "react";
import { Cpu, RefreshCw, ShieldCheck, AlertTriangle, WifiOff, Clock, Hash, Wifi } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE ?? "/api-server";

type FleetNode = {
  receiptType: string;
  label: string;
  gpRef: string;
  nodeId: string | null;
  crtaHash: string | null;
  lastSeen: string | null;
  ipAddress: string | null;
  stale: boolean;
  neverSeen: boolean;
  ageMs?: number;
};

type FleetResponse = {
  ok: boolean;
  fleet: FleetNode[];
  summary: { total: number; live: number; stale: number; unseen: number };
  generatedAt: string;
};

function formatAge(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s ago`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m ago`;
  return `${Math.round(ms / 3_600_000)}h ago`;
}

function NodeCard({ node }: { node: FleetNode }) {
  const status = node.neverSeen ? "unseen" : node.stale ? "stale" : "live";

  const styles = {
    live:   { border: "border-emerald-800/60", bg: "bg-emerald-950/20", dot: "bg-emerald-400", text: "text-emerald-300", badge: "bg-emerald-900/50 text-emerald-300 border-emerald-700/40" },
    stale:  { border: "border-amber-700/60",   bg: "bg-amber-950/20",   dot: "bg-amber-400",   text: "text-amber-300",   badge: "bg-amber-900/40 text-amber-300 border-amber-700/40" },
    unseen: { border: "border-slate-700/50",   bg: "bg-slate-900/30",   dot: "bg-slate-600",   text: "text-slate-400",   badge: "bg-slate-800/40 text-slate-400 border-slate-700/40" },
  };
  const s = styles[status];

  const Icon = status === "live" ? ShieldCheck : status === "stale" ? AlertTriangle : WifiOff;

  return (
    <div className={`rounded-xl border ${s.border} ${s.bg} p-5 flex flex-col gap-3`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`inline-block w-2.5 h-2.5 rounded-full flex-shrink-0 ${s.dot} ${status === "live" ? "animate-pulse" : ""}`} />
          <div>
            <div className={`font-bold text-sm ${s.text}`}>{node.label}</div>
            <div className="text-xs text-slate-500 font-mono">{node.gpRef}</div>
          </div>
        </div>
        <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-bold font-mono ${s.badge}`}>
          <Icon className="w-3 h-3" />
          {status === "live" ? "LIVE" : status === "stale" ? "STALE" : "NEVER SEEN"}
        </div>
      </div>

      {/* Receipt type */}
      <div className="flex items-center gap-1.5">
        <span className="px-2 py-0.5 rounded bg-slate-800/70 border border-slate-700/40 text-xs font-mono text-slate-300">
          {node.receiptType}
        </span>
      </div>

      {/* Node details */}
      <div className="space-y-2 text-xs">
        {node.nodeId && (
          <div className="flex items-center gap-2 text-slate-400">
            <Cpu className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
            <span className="font-mono truncate">{node.nodeId}</span>
          </div>
        )}
        {node.ipAddress && (
          <div className="flex items-center gap-2 text-slate-400">
            <Wifi className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
            <span className="font-mono">{node.ipAddress}</span>
          </div>
        )}
        {node.lastSeen && node.ageMs !== undefined && (
          <div className="flex items-center gap-2 text-slate-400">
            <Clock className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
            <span>{formatAge(node.ageMs)} — {new Date(node.lastSeen).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
          </div>
        )}
        {node.neverSeen && (
          <div className="flex items-center gap-2 text-slate-500">
            <Clock className="w-3.5 h-3.5 flex-shrink-0" />
            <span>No heartbeat received yet</span>
          </div>
        )}
        {node.crtaHash && (
          <div className="flex items-start gap-2 text-slate-400">
            <Hash className="w-3.5 h-3.5 flex-shrink-0 text-slate-500 mt-px" />
            <span className="font-mono text-[10px] break-all text-slate-500">{node.crtaHash}</span>
          </div>
        )}
      </div>

      {/* Stale warning */}
      {node.stale && !node.neverSeen && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-800/40 px-3 py-2 text-xs text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          No heartbeat in &gt;5 minutes — node may be offline
        </div>
      )}
    </div>
  );
}

export default function SovereignPiFleet() {
  const [data, setData] = useState<FleetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/pi-telemetry/sovereignpi-fleet`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json() as FleetResponse;
      setData(json);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fetch failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 30_000); // auto-refresh every 30s
    return () => clearInterval(interval);
  }, [load]);

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <Cpu className="w-6 h-6 text-amber-500" />
            SovereignPi Fleet
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Live CRTA attestation receipts for all 7 SovereignPi hardware nodes — GP-#1847–#1853
          </p>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          className="flex items-center justify-center w-full sm:w-auto gap-2 px-4 py-2 rounded-lg border border-border bg-background hover:bg-muted transition-colors text-sm font-medium disabled:opacity-50 h-11 sm:h-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Summary bar */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-4 text-center">
            <div className="text-2xl font-bold text-emerald-400">{data.summary?.live ?? 0}</div>
            <div className="text-xs text-emerald-600 uppercase tracking-wide font-semibold mt-1">Live</div>
          </div>
          <div className="rounded-xl border border-amber-800/50 bg-amber-950/20 p-4 text-center">
            <div className="text-2xl font-bold text-amber-400">{data.summary?.stale ?? 0}</div>
            <div className="text-xs text-amber-600 uppercase tracking-wide font-semibold mt-1">Stale (&gt;5 min)</div>
          </div>
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-4 text-center">
            <div className="text-2xl font-bold text-slate-400">{data.summary?.unseen ?? 0}</div>
            <div className="text-xs text-slate-500 uppercase tracking-wide font-semibold mt-1">Never Seen</div>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="rounded-xl border border-rose-800/50 bg-rose-950/20 p-5 flex items-center gap-3 text-rose-300 text-sm">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <div>
            <div className="font-semibold">Failed to fetch fleet status</div>
            <div className="text-rose-400 text-xs mt-1 font-mono">{error}</div>
          </div>
        </div>
      )}

      {/* Fleet grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-slate-700/40 bg-slate-900/30 p-5 h-48 animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {data.fleet.map(node => (
            <NodeCard key={node.receiptType} node={node} />
          ))}
        </div>
      ) : null}

      {/* Footer */}
      <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
        <div>Nodes stale after 5 min silence · auto-refresh every 30 s</div>
        {lastRefresh && (
          <div>Last refreshed: {lastRefresh.toLocaleTimeString()}</div>
        )}
      </div>
    </div>
  );
}
