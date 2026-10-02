/**
 * SovereignPi Fleet Dashboard
 * Separates owner-scoped legacy shared-bearer presence from Ed25519 signed receipts.
 * GP-#1847–#1853 · FPEH-CR / GHUB-CR / MNTX-CR / PTEX-CR / PCMS-CR / PQPI-CR / CCPI-CR
 */

import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import { Cpu, RefreshCw, AlertTriangle, WifiOff, Clock, Hash, Wifi } from "lucide-react";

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

type SignedFleetNode = {
  nodeId: string;
  keyId: string;
  role: string | null;
  status: "online" | "stale" | "enrolled";
  lastVerifiedAt: string | null;
  lastReceivedAt: string | null;
  lastIssuedAt: string | null;
  receiptHash: string | null;
  payload: { label?: string; hostname?: string };
};

type SignedFleetResponse = {
  nodes: SignedFleetNode[];
  capturedAt: string;
  freshnessSeconds: number;
};

function fleetIdentitySubject(token: string | null): string | null {
  // Decoded claims only isolate rendered cache state; the API verifies auth.
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload.source === "clerk" && typeof payload.clerkUserId === "string" && /^user_[A-Za-z0-9_-]+$/.test(payload.clerkUserId)) {
      return `clerk:${payload.clerkUserId}`;
    }
    if (payload.source === "platform" && typeof payload.sub === "string" && payload.sub) {
      return `platform:${payload.sub}`;
    }
    return null;
  } catch {
    return null;
  }
}

function useFleetAuthToken() {
  return useSyncExternalStore((onChange) => {
    window.addEventListener("storage", onChange);
    window.addEventListener("focus", onChange);
    const timer = window.setInterval(onChange, 500);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener("focus", onChange);
      window.clearInterval(timer);
    };
  }, () => localStorage.getItem("gp_token"), () => null);
}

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

  const Icon = status === "live" ? Wifi : status === "stale" ? AlertTriangle : WifiOff;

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
          {status === "live" ? "BEACON LIVE" : status === "stale" ? "BEACON STALE" : "NEVER SEEN"}
        </div>
      </div>

      {/* Legacy configured receipt label */}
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
            <span className="font-mono text-[10px] break-all text-slate-500">Legacy chain hash, not node signature: {node.crtaHash}</span>
          </div>
        )}
      </div>

      {/* Stale warning */}
      {node.stale && !node.neverSeen && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-800/40 px-3 py-2 text-xs text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          No heartbeat in more than 150 seconds — node may be offline
        </div>
      )}
    </div>
  );
}

export default function SovereignPiFleet() {
  const [legacyResult, setLegacyResult] = useState<{
    token: string | null;
    fleet: FleetResponse | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const authToken = useFleetAuthToken();
  const authSubject = fleetIdentitySubject(authToken);
  const data = legacyResult?.token === authToken ? legacyResult.fleet : null;
  const [signedResult, setSignedResult] = useState<{
    token: string | null;
    fleet: SignedFleetResponse | null;
    error: string | null;
  } | null>(null);
  const signedFleet = signedResult?.token === authToken ? signedResult.fleet : null;
  const signedError = signedResult?.token === authToken ? signedResult.error : null;

  const load = useCallback(async () => {
    const token = authToken;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/pi-telemetry/sovereignpi-fleet`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json() as FleetResponse;
      if (localStorage.getItem("gp_token") === token) {
        setLegacyResult({ token, fleet: json });
        setLastRefresh(new Date());
      }
    } catch (err) {
      if (localStorage.getItem("gp_token") === token) {
        setError(err instanceof Error ? err.message : "Fetch failed");
      }
    } finally {
      if (localStorage.getItem("gp_token") === token) setLoading(false);
    }
  }, [authToken]);

  const loadSignedFleet = useCallback(async () => {
    const token = authToken;
    if (!token || !fleetIdentitySubject(token)) {
      setSignedResult({ token, fleet: null, error: "Sign in with the enrolled Pi fleet owner account to view signed receipts." });
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/telemetry/signed-fleet/mine`, {
        credentials: "include",
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json() as SignedFleetResponse;
      if (!Array.isArray(json.nodes) || typeof json.freshnessSeconds !== "number") {
        throw new Error("Invalid owner-bound signed-fleet response");
      }
      if (localStorage.getItem("gp_token") === token) {
        setSignedResult({ token, fleet: json, error: null });
      }
    } catch (err) {
      if (localStorage.getItem("gp_token") === token) {
        setSignedResult({ token, fleet: null, error: err instanceof Error ? err.message : "Signed fleet fetch failed" });
      }
    }
  }, [authToken]);

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 30_000); // auto-refresh every 30s
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    setSignedResult(null);
    void loadSignedFleet();
    const interval = setInterval(() => void loadSignedFleet(), 30_000);
    return () => clearInterval(interval);
  }, [loadSignedFleet]);

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <Cpu className="w-6 h-6 text-amber-500" />
            SovereignPi Operational Presence
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Owner-scoped legacy shared-bearer heartbeats across 7 configured SovereignPi receipt labels — GP-#1847–#1853.
            These beacons are not node-signed identity or attestation evidence.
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
            <div className="text-xs text-emerald-600 uppercase tracking-wide font-semibold mt-1">Recent beacons</div>
          </div>
          <div className="rounded-xl border border-amber-800/50 bg-amber-950/20 p-4 text-center">
            <div className="text-2xl font-bold text-amber-400">{data.summary?.stale ?? 0}</div>
            <div className="text-xs text-amber-600 uppercase tracking-wide font-semibold mt-1">Stale (&gt;150 sec)</div>
          </div>
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-4 text-center">
            <div className="text-2xl font-bold text-slate-400">{data.summary?.unseen ?? 0}</div>
            <div className="text-xs text-slate-500 uppercase tracking-wide font-semibold mt-1">Never Seen</div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-indigo-800/50 bg-indigo-950/15 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-indigo-200">Owner-bound signed telemetry</h2>
            <p className="text-xs text-slate-400 mt-1">
              Ed25519 receipt freshness uses both signed issue time and server receipt time. This is separate from the
              legacy shared-bearer beacons shown on this page.
            </p>
          </div>
          <button
            onClick={() => void loadSignedFleet()}
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-indigo-800/60 bg-indigo-950/30 hover:bg-indigo-950/60 transition-colors text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry signed receipts
          </button>
        </div>
        {signedFleet && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-2 py-1 rounded border border-slate-700 text-slate-300">Owner-bound keys: {signedFleet.nodes.length}</span>
            <span className="px-2 py-1 rounded border border-emerald-800 text-emerald-300">Fresh: {signedFleet.nodes.filter((node) => node.status === "online").length}</span>
            <span className="px-2 py-1 rounded border border-amber-800 text-amber-300">Stale / freshness gap: {signedFleet.nodes.filter((node) => node.status === "stale").length}</span>
            <span className="px-2 py-1 rounded border border-slate-700 text-slate-300">Enrolled, no verified receipt: {signedFleet.nodes.filter((node) => node.status === "enrolled").length}</span>
            <span className="self-center text-slate-500">Window: {signedFleet.freshnessSeconds}s · captured {new Date(signedFleet.capturedAt).toLocaleTimeString()}</span>
          </div>
        )}
        {!signedFleet && (
          <div role="alert" className="text-xs text-rose-300">
            {signedError ?? (!authSubject ? "Sign in with the enrolled Pi fleet owner account to view signed receipts." : "Loading owner-scoped receipts…")}
          </div>
        )}
        {signedFleet && signedFleet.nodes.length > 0 && (
          <div className="divide-y divide-slate-800 rounded-lg border border-slate-800">
            {signedFleet.nodes.map((node) => (
              <div key={`${node.nodeId}:${node.keyId}`} className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-200">{node.payload?.label || node.payload?.hostname || node.nodeId}</div>
                  <div className="font-mono text-[10px] text-slate-500">
                    {node.nodeId} · key {node.keyId} · {node.role ?? "role not reported"}
                    {node.receiptHash ? ` · receipt ${node.receiptHash.slice(0, 16)}…` : ""}
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-mono text-slate-400">
                  <span>issued {node.lastIssuedAt ? new Date(node.lastIssuedAt).toLocaleString() : "never"}</span>
                  <span>received {node.lastReceivedAt ? new Date(node.lastReceivedAt).toLocaleString() : "never"}</span>
                  <span>verified {node.lastVerifiedAt ? new Date(node.lastVerifiedAt).toLocaleString() : "never"}</span>
                  <span className={node.status === "online" ? "text-emerald-300" : node.status === "stale" ? "text-amber-300" : "text-slate-400"}>
                    {node.status === "online" ? "Fresh signed receipt" : node.status === "stale" ? "Stale receipt / freshness gap" : "Enrolled; no verified receipt"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
        {signedFleet && signedFleet.nodes.length === 0 && (
          <div className="text-xs text-slate-400">No owner-bound Ed25519 receipt keys are enrolled for this account.</div>
        )}
      </div>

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
        <div>Legacy beacons stale after 150 s silence · auto-refresh every 30 s</div>
        {lastRefresh && (
          <div>Last refreshed: {lastRefresh.toLocaleTimeString()}</div>
        )}
      </div>
    </div>
  );
}
