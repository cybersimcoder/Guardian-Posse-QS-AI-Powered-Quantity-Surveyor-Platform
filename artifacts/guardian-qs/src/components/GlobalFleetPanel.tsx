import { useCallback, useEffect, useRef, useState } from "react";
import { Globe2, RefreshCw, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";

type Status = "online" | "stale" | "enrolled";
type FleetNode = {
  nodeId: string; keyId: string; role: string | null; ownerId: string | null;
  ownership: "legacy-unscoped" | "scoped"; status: Status;
  lastVerifiedAt: string | null; lastReceivedAt: string | null; lastIssuedAt: string | null;
  receiptHash: string | null; epochSeq: number | null; payload: Record<string, unknown> | null;
};
type Snapshot = { nodes: FleetNode[]; freshnessSeconds: number; capturedAt: string };
type View =
  | { kind: "idle" } | { kind: "loading" } | { kind: "ready"; identity: string; data: Snapshot }
  | { kind: "signin" } | { kind: "forbidden" } | { kind: "error"; message: string };

const MAX_FRESH = 150;
const POLL_MS = 30_000;
const TIMEOUT_MS = 15_000;

const validTime = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
const nullTime = (v: unknown) => v === null || validTime(v);
const nullStr = (v: unknown) => v === null || typeof v === "string";

function isSnapshot(v: unknown): v is Snapshot {
  if (!v || typeof v !== "object") return false;
  const s = v as Partial<Snapshot>;
  return validTime(s.capturedAt) && typeof s.freshnessSeconds === "number" && Number.isFinite(s.freshnessSeconds) && s.freshnessSeconds > 0 &&
    Array.isArray(s.nodes) && s.nodes.every(n => !!n && typeof n === "object" &&
      typeof n.nodeId === "string" && n.nodeId.length > 0 && typeof n.keyId === "string" && n.keyId.length > 0 &&
      nullStr(n.role) && nullStr(n.ownerId) && nullStr(n.receiptHash) &&
      (n.ownership === "legacy-unscoped" || n.ownership === "scoped") &&
      (n.ownership === "legacy-unscoped" ? n.ownerId === null : typeof n.ownerId === "string" && n.ownerId.length > 0) &&
      (n.status === "online" || n.status === "stale" || n.status === "enrolled") &&
      nullTime(n.lastVerifiedAt) && nullTime(n.lastReceivedAt) && nullTime(n.lastIssuedAt) &&
      (n.epochSeq === null || (typeof n.epochSeq === "number" && Number.isSafeInteger(n.epochSeq))) &&
      (n.payload === null || (typeof n.payload === "object" && !Array.isArray(n.payload))));
}

function recent(v: string | null, limitMs: number, now: number) {
  if (!validTime(v)) return false;
  const age = now - Date.parse(v);
  return age >= 0 && age <= limitMs;
}
function reporting(n: FleetNode, snap: Snapshot, now: number) {
  const limit = Math.min(snap.freshnessSeconds, MAX_FRESH) * 1000;
  return n.status === "online" && !!n.receiptHash && n.epochSeq !== null &&
    [n.lastIssuedAt, n.lastReceivedAt, n.lastVerifiedAt, snap.capturedAt]
    .every(t => recent(t, limit, now));
}
const when = (v: string | null) => (validTime(v) ? new Date(v).toLocaleString() : "Not available");
const ageText = (v: string | null, now: number) => {
  if (!validTime(v)) return "no valid time";
  const s = Math.round((now - Date.parse(v)) / 1000);
  return s < 0 ? "clock ahead of console" : `${s}s ago`;
};

export function GlobalFleetPanel() {
  const auth = useAuth();
  const { isLoaded, isSignedIn, apiSessionStatus, getApiToken, userEmail, userId, authSource } = auth;
  // The token request itself can set the session to loading. Do not cancel that
  // request or restart the poll loop because of a same-account token renewal.
  const identity = `${authSource ?? ""}|${userId ?? ""}|${userEmail ?? ""}`;
  const [readyIdentity, setReadyIdentity] = useState<string | null>(null);
  const verified = isLoaded && isSignedIn && apiSessionStatus === "ready";
  useEffect(() => {
    if (verified) setReadyIdentity(identity);
    else if (!isLoaded || !isSignedIn || apiSessionStatus === "error") setReadyIdentity(null);
  }, [verified, identity, isLoaded, isSignedIn, apiSessionStatus]);
  const enabled = !!getApiToken && isLoaded && isSignedIn &&
    (verified || (apiSessionStatus === "loading" && readyIdentity === identity));
  const [view, setView] = useState<View>({ kind: "idle" });
  const [now, setNow] = useState(() => Date.now());
  const seq = useRef(0);
  const ctl = useRef<AbortController | null>(null);
  const tokenFn = useRef(getApiToken);
  tokenFn.current = getApiToken;
  const session = useRef<string | null>(null);
  session.current = enabled ? identity : null;

  const load = useCallback(async () => {
    const account = session.current;
    if (account === null) return;
    ctl.current?.abort();
    const id = ++seq.current;
    const ac = new AbortController();
    ctl.current = ac;
    const live = () => id === seq.current && session.current === account && !ac.signal.aborted;
    const timer = setTimeout(() => {
      if (live()) setView({ kind: "error", message: "Fleet request timed out" });
      ac.abort();
    }, TIMEOUT_MS);
    try {
      const token = await tokenFn.current?.();
      if (!live()) return;
      if (!token) { setView({ kind: "signin" }); return; }
      const res = await fetch(`${getApiBase()}/api/telemetry/signed-fleet/global`, {
        method: "GET", cache: "no-store", credentials: "include", signal: ac.signal,
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!live()) return;
      if (res.status === 401) { setView({ kind: "signin" }); return; }
      if (res.status === 403) { setView({ kind: "forbidden" }); return; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: unknown = await res.json();
      if (!live()) return;
      if (!isSnapshot(data)) throw new Error("Malformed fleet response");
      setNow(Date.now());
      setView({ kind: "ready", identity: account, data });
    } catch (e) {
      if (!live()) return;
      setView({ kind: "error", message: e instanceof Error ? e.message : "Request failed" });
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    seq.current++;
    ctl.current?.abort();
    setView(enabled ? { kind: "loading" } : { kind: "idle" });
    if (!enabled) return;
    void load();
    const poll = setInterval(() => void load(), POLL_MS);
    return () => { clearInterval(poll); seq.current++; ctl.current?.abort(); };
  }, [enabled, identity, load]);

  useEffect(() => {
    if (view.kind !== "ready") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [view.kind]);

  const shown: View = !enabled ? { kind: "idle" }
    : view.kind === "ready" && view.identity !== identity ? { kind: "loading" } : view;

  return (
    <section data-testid="global-fleet-panel" className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 space-y-3">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Globe2 className="h-4 w-4" /> Global fleet
          </h3>
          <p className="text-xs text-amber-300">Super-admin only: cross-owner operator inventory</p>
          <p className="text-xs text-slate-400">Signed fleet telemetry, separate from customer-owned evidence.</p>
        </div>
        <button type="button" data-testid="button-refresh-global-fleet" disabled={!enabled}
          onClick={() => void load()}
          className="inline-flex items-center gap-1 rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-200 disabled:opacity-40">
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </header>

      {shown.kind === "idle" && <p data-testid="global-fleet-idle" className="text-xs text-slate-400">Waiting for a verified session.</p>}
      {shown.kind === "loading" && <div data-testid="global-fleet-loading" aria-label="Loading global fleet" className="h-12 rounded-lg bg-slate-700/40" />}
      {shown.kind === "signin" && <p data-testid="global-fleet-signin" role="alert" className="text-xs text-slate-300">Sign-in needed to view the global fleet.</p>}
      {shown.kind === "forbidden" && <p data-testid="global-fleet-forbidden" role="alert" className="text-xs text-slate-300"><ShieldAlert className="mr-1 inline h-3 w-3" />Super-admin required for global fleet inventory.</p>}
      {shown.kind === "error" && (
        <div data-testid="global-fleet-error" role="alert" className="text-xs text-red-300">
          Global fleet status unknown: {shown.message}.{" "}
          <button type="button" data-testid="button-retry-global-fleet" className="underline" onClick={() => void load()}>Retry</button>
        </div>
      )}
      {shown.kind === "ready" && (shown.data.nodes.length === 0 ? (
        <p data-testid="global-fleet-empty" className="text-xs text-slate-400">No enrolled fleet nodes in the inventory.</p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            Snapshot {when(shown.data.capturedAt)} ({ageText(shown.data.capturedAt, now)}); freshness window {Math.min(shown.data.freshnessSeconds, MAX_FRESH)}s.
            Stale does not prove hardware is powered off.
          </p>
          <ul className="space-y-2">
            {shown.data.nodes.map(n => {
              const ok = reporting(n, shown.data, now);
               const label = ok ? "Reporting" : n.status === "enrolled" ? "Enrolled, no signed receipt" : n.status === "online" ? "Unknown (freshness or receipt check failed)" : "Stale";
              return (
                <li key={`${n.keyId}:${n.nodeId}`} data-testid={`global-fleet-node-${n.nodeId}`} className="rounded-lg border border-slate-700/50 p-3 text-xs text-slate-300 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-slate-100">{n.nodeId}</span>
                    <span data-testid={`global-fleet-status-${n.nodeId}`}>{label}</span>
                  </div>
                  <div data-testid={`global-fleet-ownership-${n.nodeId}`} className={n.ownership === "legacy-unscoped" ? "text-amber-300" : "text-slate-400"}>
                    {n.ownership === "legacy-unscoped"
                      ? "Legacy-unscoped: unassigned, not owned by current viewer"
                      : `Scoped to owner ${n.ownerId ?? "unknown"}`}
                  </div>
                  <div>Role: {n.role ?? "Not available"} · Key ID: <span className="font-mono">{n.keyId}</span></div>
                  <div>Receipt hash: <span className="font-mono break-all">{n.receiptHash ?? "Not available"}</span></div>
                  <div>Sequence: {n.epochSeq ?? "Not available"}</div>
                  <div>Verified: {when(n.lastVerifiedAt)} ({ageText(n.lastVerifiedAt, now)})</div>
                  <div>Issued: {when(n.lastIssuedAt)} ({ageText(n.lastIssuedAt, now)})</div>
                  <div>Received: {when(n.lastReceivedAt)} ({ageText(n.lastReceivedAt, now)})</div>
                </li>
              );
            })}
          </ul>
        </>
      ))}
    </section>
  );
}

export default GlobalFleetPanel;
