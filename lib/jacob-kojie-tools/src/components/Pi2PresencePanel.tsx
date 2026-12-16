import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Radio, RefreshCw } from "lucide-react";
import { HubToolLink } from "@workspace/brand-tokens/hub-navigation";
import {
  isFreshPiReport, parseSignedFleetSnapshot,
  type FleetScope, type PiFleetSession, type SignedFleetSnapshot,
} from "../lib/piFleetPresence";

function storedToken() {
  try { return localStorage.getItem("gp_token"); } catch { return null; }
}
function subscribeStoredSession(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("focus", notify);
  const poll = window.setInterval(notify, 1000);
  return () => { window.removeEventListener("storage", notify); window.removeEventListener("focus", notify); window.clearInterval(poll); };
}
type View = { scope: FleetScope; identity: string; apiBase: string; loading: boolean; error: string | null; data: SignedFleetSnapshot | null };

export default function Pi2PresencePanel({ apiBase, session }: { apiBase: string; session?: PiFleetSession }) {
  // The hosted Hub injects its verified session. Standalone tools retain their
  // existing API-session/cookie transport without treating a stored role as authority.
  const token = useSyncExternalStore(subscribeStoredSession, storedToken, () => null);
  const stored = useRef({ token, revision: 0 });
  if (stored.current.token !== token) stored.current = { token, revision: stored.current.revision + 1 };
  const identity = session?.identity ?? `stored-session:${stored.current.revision}`;
  const ready = session?.ready ?? true;
  const [selection, setSelection] = useState<{ identity: string; scope: FleetScope }>({ identity, scope: "mine" });
  const scope = selection.identity === identity ? selection.scope : "mine";
  const [view, setView] = useState<View | null>(null);
  const [now, setNow] = useState(Date.now);
  const request = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const current = useRef({ identity, scope, ready, apiBase, token, session });
  current.current = { identity, scope, ready, apiBase, token, session };

  const refresh = useCallback(async () => {
    request.current?.abort();
    const selected = current.current, id = ++sequence.current;
    if (!selected.ready) { setView(null); return; }
    const controller = new AbortController();
    request.current = controller;
    const live = () => !controller.signal.aborted && sequence.current === id &&
      current.current.identity === selected.identity && current.current.scope === selected.scope &&
      current.current.ready && current.current.apiBase === selected.apiBase &&
      (selected.session !== undefined || storedToken() === selected.token);
    setView({ scope: selected.scope, identity: selected.identity, apiBase: selected.apiBase, loading: true, error: null, data: null });
    const timer = window.setTimeout(() => {
      if (live()) setView({ scope: selected.scope, identity: selected.identity, apiBase: selected.apiBase, loading: false,
        error: "Signed fleet request timed out. Presence is unknown.", data: null });
      controller.abort();
    }, 15_000);
    try {
      const bearer = selected.session ? await selected.session.getToken() : selected.token;
      if (!live()) return;
      if (selected.session && !bearer) throw new Error("Sign in to your fleet account to view scoped verified presence.");
      const response = await fetch(`${selected.apiBase}/api/telemetry/signed-fleet/${selected.scope}`, {
        method: "GET", credentials: "include", cache: "no-store", signal: controller.signal,
        headers: { Accept: "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
      });
      if (!live()) return;
      if (!response.ok) {
        throw new Error(selected.scope === "global" && response.status === 403
          ? "Global operator inventory requires server-verified super-admin access. Your account fleet remains separate."
          : response.status === 401 || response.status === 403
            ? "Sign in to your fleet account to view scoped verified presence."
            : `Signed fleet status is unavailable (HTTP ${response.status}).`);
      }
      const body: unknown = await response.json();
      if (!live()) return;
      const data = parseSignedFleetSnapshot(body, Date.now(), selected.scope);
      setNow(Date.now());
      setView({ scope: selected.scope, identity: selected.identity, apiBase: selected.apiBase, loading: false, error: null, data });
    } catch (error) {
      if (!live()) return;
      const message = error instanceof Error ? error.message : "";
      setView({ scope: selected.scope, identity: selected.identity, apiBase: selected.apiBase, loading: false, data: null,
        error: message === "invalid_signed_fleet_snapshot"
          ? "Signed fleet response is malformed, stale, or future-dated. Pi2 presence is unknown."
          : /^(Sign in|Global operator|Signed fleet status)/.test(message) ? message
            : "Signed fleet status could not be reached or decoded. Pi2 presence is unknown." });
    } finally { window.clearTimeout(timer); }
  }, []);

  useEffect(() => {
    void refresh();
    const poll = window.setInterval(() => void refresh(), 30_000);
    return () => { window.clearInterval(poll); sequence.current++; request.current?.abort(); };
  }, [scope, identity, ready, apiBase, refresh]);
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  // Never display a previous scope/account even for the render before effects.
  const shown = ready && view?.identity === identity && view.scope === scope && view.apiBase === apiBase ? view : null;
  const loading = ready && (!shown || shown.loading);
  const error = ready ? shown?.error : "Sign in to your fleet account to view scoped verified presence.";
  const data = shown?.data ?? null;
  const reporting = data?.nodes.filter(node => isFreshPiReport(node, data, now)).length ?? 0;
  const enrolled = data?.nodes.some(node => node.role === "pentest" && node.status === "enrolled") ?? false;
  const empty = data?.nodes.length === 0;
  const status = loading ? "Checking signed Pi2 heartbeat…"
    : error ? "Verified Pi2 presence unknown"
      : reporting ? "Pen Testing Pi2 connected"
        : empty ? scope === "mine" ? "No pentesting Pi visible to this account" : "No pentesting Pi visible in global inventory"
          : enrolled ? "Pen Testing Pi2 enrolled; no verified receipt yet"
            : data?.nodes.every(node => node.role === null) ? "Enrolled identities; pentest role not yet verified"
              : "Pentesting Pi reporting is stale";
  const color = reporting ? "text-green-400" : "text-amber-400";

  return <section aria-label="Pentesting Pi signed presence" className="rounded-xl border border-border/50 bg-card/40 p-5 space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <Radio className="h-4 w-4" /> Pen Testing Pi2 presence
          <span className={`rounded-full border px-2 py-0.5 text-xs ${color}`}>{status}</span>
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {scope === "mine" ? "Your scoped server-verified signed-fleet receipt" : "Super-admin global operator inventory — cross-owner read only"}
        </p>
      </div>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        <button type="button" onClick={() => void refresh()} disabled={loading || !ready} aria-label="Refresh Pi2 presence"
          className="inline-flex items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs text-muted-foreground disabled:opacity-50">
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
        <HubToolLink href="/pcap-analyzer" className="rounded-lg border border-border/60 px-3 py-1.5 text-xs text-muted-foreground">PCAP Analyzer (local file)</HubToolLink>
      </div>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Fleet visibility scope">
      {(["mine", "global"] as const).map(value => <button key={value} type="button" aria-pressed={scope === value}
        onClick={() => setSelection({ identity, scope: value })} className={`rounded-lg border px-3 py-1.5 text-xs ${scope === value ? "border-primary text-primary" : "border-border/60 text-muted-foreground"}`}>
        {value === "mine" ? "My fleet" : "Global operator inventory"}
      </button>)}
    </div>
    {scope === "global" && <p className="text-xs text-amber-300">Requires super-admin authorization from the server. Viewing an owner-unassigned record does not assign it to your account.</p>}
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {empty && !error && <p className="text-xs text-muted-foreground">
      No matching signed pentest record is visible in this scope. This does not establish that the Pi is disconnected. Do not reinstall or re-enroll to populate this page.
    </p>}
    {data && <ul className="space-y-2" aria-label="Authorized fleet records and unclassified enrollments">
      {data.nodes.map((node, index) => <li key={`${node.nodeId}:${node.keyId}:${index}`} className="rounded-lg border border-border/50 p-3 text-xs">
        <div className="flex flex-wrap gap-2"><strong className="break-all">{node.nodeId}</strong>
          <span>{node.ownership === "legacy-unscoped" ? "Owner-unassigned" : node.ownership === "scoped" ? "Owner-bound record" : "Account-scoped record"}</span>
          <span>{isFreshPiReport(node, data, now) ? "Fresh signed reporting" : node.status === "enrolled"
            ? "Enrolled; no verified receipt" : "Stale signed reporting; device connectivity unknown"}</span>
        </div>
        {node.keyId && <p className="mt-1 break-all">Public key ID: {node.keyId}</p>}
        {node.role === null && <p>Role not yet established by a signed receipt. This enrollment is not identified as a pentesting Pi.</p>}
        {node.lastReceivedAt && <p className="mt-1">Last receipt received: {new Date(node.lastReceivedAt).toLocaleString()}
          {node.lastVerifiedAt && ` · cryptographically verified: ${new Date(node.lastVerifiedAt).toLocaleString()}`}</p>}
      </li>)}
    </ul>}
    <p className="text-[10px] text-muted-foreground">
      Heartbeat confirms Pi2 fleet reporting only; it does not indicate an active capture, installed analyzer, or authorization to test. Separate enrolled identities are not automatically the same physical device.
    </p>
  </section>;
}
