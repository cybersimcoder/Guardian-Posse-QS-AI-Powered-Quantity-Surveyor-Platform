import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Activity, AlertTriangle, ArrowUpRight, Clock3, Copy, KeyRound, Radio, RefreshCw, ShieldCheck } from "lucide-react";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { getHubToken, hubFetch } from "@/lib/hubToken";
import { HostedEdgeCompanionSetup } from "./HostedEdgeCompanionSetup";

type EdgeNode = { nodeId: string; label: string; lastSeen: string | null; status: string };
type Snapshot = { nodes: EdgeNode[]; capturedAt: number; authKey: string };
type PairingCredential = { authKey: string; value: string; expiresAt: number };
type ScopedMessage = { authKey: string; value: string };
type Presence = "present" | "stale" | "absent";
export const EDGE_FRESHNESS_MS = 150_000;

/** Only Hub-recorded edge rows count. A hub-server row, installer receipt or
 * physical link is not a heartbeat. This endpoint does not expose a separate
 * cryptographic attestation of each beacon. */
export function parseEdgeNodes(value: unknown): EdgeNode[] {
  if (!value || typeof value !== "object" || !Array.isArray((value as { nodes?: unknown }).nodes)) {
    throw new Error("Unexpected telemetry response: nodes array missing");
  }
  return (value as { nodes: unknown[] }).nodes.flatMap((row): EdgeNode[] => {
    if (!row || typeof row !== "object") return [];
    const n = row as Record<string, unknown>;
    if (n.role !== "edge" || typeof n.node_id !== "string" ||
      !/^[A-Za-z0-9._:-]{2,128}$/.test(n.node_id)) return [];
    return [{
      nodeId: n.node_id,
      label: typeof n.label === "string" ? n.label.slice(0, 100) : "Edge node",
      lastSeen: typeof n.last_seen === "string" ? n.last_seen : null,
      status: typeof n.status === "string" ? n.status : "unknown",
    }];
  });
}

export function edgePresence(node: EdgeNode, now: number): "present" | "stale" {
  const seen = node.lastSeen ? Date.parse(node.lastSeen) : NaN;
  return node.status === "online" && Number.isFinite(seen) &&
    seen <= now && now - seen <= EDGE_FRESHNESS_MS ? "present" : "stale";
}

export function EdgePresencePanel({ onOpenEdgeInstall }: { onOpenEdgeInstall?: () => void } = {}) {
  const { isLoaded, isSignedIn, apiSessionStatus, userId, userEmail } = useAuth();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<{ authKey: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const requestRef = useRef(0);
  const pairingRequestRef = useRef(0);
  const pairingAbortRef = useRef<AbortController | null>(null);
  const expiryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pairingNodeId, setPairingNodeId] = useState("");
  const [pairingCredential, setPairingCredential] = useState<PairingCredential | null>(null);
  const [pairingPending, setPairingPending] = useState(false);
  const [pairingMessage, setPairingMessage] = useState<ScopedMessage | null>(null);
  const [pairingError, setPairingError] = useState<ScopedMessage | null>(null);
  const identity = JSON.stringify([userId ?? "", userEmail ?? ""]);
  const token = getHubToken();
  const lastAuthRef = useRef<{ identity: string; token: string | null } | null>(null);
  const pendingOldTokenRef = useRef<string | null>(null);
  if (lastAuthRef.current && lastAuthRef.current.identity !== identity &&
      token && token === lastAuthRef.current.token) {
    // A Clerk account switched before its replacement platform JWT arrived.
    // Do not query with the previous owner's still-stored gp_token.
    pendingOldTokenRef.current = token;
  }
  if (pendingOldTokenRef.current && token !== pendingOldTokenRef.current)
    pendingOldTokenRef.current = null;
  lastAuthRef.current = { identity, token };
  const ready = isLoaded && isSignedIn && apiSessionStatus === "ready" && !pendingOldTokenRef.current;
  // Bind each observation to the active identity AND platform token. A Clerk
  // account change or local Hub token replacement must not display old rows.
  const authKey = ready ? JSON.stringify([identity, token ?? ""]) : null;
  const authKeyRef = useRef(authKey);
  authKeyRef.current = authKey;

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!ready || !authKey) return;
    const requestId = ++requestRef.current;
    const requestToken = getHubToken();
    setLoading(true);
    setError(null);
    try {
      // hubFetch attaches gp_token when present and retains Clerk cookies.
      // Do not pass a user ID for automatic token exchange: an in-flight
      // exchange could persist a previous account's token after a switch.
      const response = await hubFetch(`${getApiBase()}/api/telemetry/nodes`, {
        credentials: "include", cache: "no-store", signal,
      });
      if (!response.ok) throw new Error(`Telemetry nodes HTTP ${response.status}`);
      const nodes = parseEdgeNodes(await response.json());
      if (signal?.aborted || requestId !== requestRef.current ||
          authKeyRef.current !== authKey || getHubToken() !== requestToken) return;
      const capturedAt = Date.now();
      setSnapshot({ nodes, capturedAt, authKey });
      setNow(capturedAt);
    } catch (cause) {
      if (signal?.aborted || requestId !== requestRef.current ||
          authKeyRef.current !== authKey || getHubToken() !== requestToken) return;
      setSnapshot(null); // old success must never masquerade as live after failure
      setPairingCredential(null); // error: do not continue showing a sensitive ticket
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
      setError({ authKey, message: cause instanceof Error ? cause.message : "Could not read telemetry nodes" });
    } finally {
      if (!signal?.aborted && requestId === requestRef.current && authKeyRef.current === authKey)
        setLoading(false);
    }
  }, [ready, authKey]);

  useEffect(() => {
    setSnapshot(null);
    setError(null);
    setLoading(true);
    if (!ready) return;
    const controller = new AbortController();
    void refresh(controller.signal);
    const poll = window.setInterval(() => void refresh(controller.signal), 30_000);
    const clock = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => { ++requestRef.current; controller.abort(); window.clearInterval(poll); window.clearInterval(clock); };
  }, [ready, refresh]);

  useEffect(() => {
    setPairingCredential(null);
    setPairingNodeId("");
    setPairingPending(false);
    setPairingMessage(null);
    setPairingError(null);
    // Clear secrets and cancel issuance on owner/token changes and unmount.
    return () => {
      ++pairingRequestRef.current;
      pairingAbortRef.current?.abort();
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
      setPairingCredential(null);
    };
  }, [authKey]);

  const currentCredential = pairingCredential?.authKey === authKey &&
    pairingCredential.expiresAt > now && ready ? pairingCredential : null;
  const currentPairingError = ready && pairingError?.authKey === authKey ? pairingError.value : null;
  const currentPairingMessage = ready && pairingMessage?.authKey === authKey ? pairingMessage.value : null;
  const validNodeId = /^[A-Za-z0-9._:-]{2,128}$/.test(pairingNodeId);

  async function createPairingCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !authKey || !validNodeId || pairingPending || currentCredential) return;
    const requestId = ++pairingRequestRef.current;
    const requestToken = getHubToken();
    const controller = new AbortController();
    pairingAbortRef.current = controller;
    setPairingCredential(null);
    setPairingError(null);
    setPairingMessage(null);
    setPairingPending(true);
    try {
      const response = await hubFetch(`${getApiBase()}/api/telemetry/edge/pairing-tickets`, {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId: pairingNodeId }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(
        response.status === 401 || response.status === 403
          ? `Pairing denied (HTTP ${response.status}). Verify Hub authorization and the exact Edge node ID.`
          : `Pairing request failed (HTTP ${response.status}). Check Hub access and retry.`,
      );
      const body: unknown = await response.json();
      const result = body as { pairingCredential?: unknown; expiresAt?: unknown } | null;
      const expiry = typeof result?.expiresAt === "string" ? Date.parse(result.expiresAt) : NaN;
      if (typeof result?.pairingCredential !== "string" || !result.pairingCredential ||
          !Number.isFinite(expiry) || expiry <= Date.now()) {
        throw new Error("Hub returned an invalid or expired pairing ticket. No credential can be shown.");
      }
      if (controller.signal.aborted || requestId !== pairingRequestRef.current ||
          authKeyRef.current !== authKey || getHubToken() !== requestToken) return;
      const issuedAt = Date.now();
      const expiresAt = Math.min(expiry, issuedAt + 5 * 60_000);
      if (expiresAt <= issuedAt) throw new Error("Hub pairing ticket has already expired.");
      setNow(issuedAt);
      setPairingCredential({ authKey, value: result.pairingCredential, expiresAt });
      expiryTimerRef.current = setTimeout(() => {
        setPairingCredential(null);
        setPairingMessage({ authKey, value: "The pairing credential expired. Run the pairing step again if needed." });
      }, expiresAt - issuedAt);
    } catch (cause) {
      if (controller.signal.aborted || requestId !== pairingRequestRef.current ||
          authKeyRef.current !== authKey || getHubToken() !== requestToken) return;
      setPairingCredential(null);
      // Never include response bodies or secret material in error text.
      setPairingError({ authKey, value: cause instanceof Error ? cause.message : "Pairing request failed." });
    } finally {
      if (requestId === pairingRequestRef.current && authKeyRef.current === authKey) setPairingPending(false);
    }
  }

  async function copyAndHide() {
    if (!currentCredential) return;
    try {
      await navigator.clipboard.writeText(currentCredential.value);
      if (authKeyRef.current !== currentCredential.authKey) return;
      setPairingCredential(null);
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
      setPairingMessage({ authKey: currentCredential.authKey, value: "Credential copied and hidden. Paste it into the Mac Mini prompt before it expires." });
    } catch {
      if (authKeyRef.current === currentCredential.authKey)
        setPairingError({ authKey: currentCredential.authKey, value: "Clipboard unavailable. Select the credential manually, then hide it." });
    }
  }

  const currentSnapshot = snapshot?.authKey === authKey ? snapshot : null;
  const currentError = error?.authKey === authKey ? error.message : null;
  const nodes = currentSnapshot?.nodes ?? [];
  const presence: Presence = nodes.some(node => edgePresence(node, now) === "present")
    ? "present" : nodes.length ? "stale" : "absent";
  const state = !ready || currentError ? "error" : !currentSnapshot ? "loading" : presence;
  const styles: Record<Presence, string> = {
    present: "border-emerald-500/40 bg-emerald-950/25 text-emerald-300",
    stale: "border-amber-500/40 bg-amber-950/25 text-amber-300",
    absent: "border-slate-600 bg-slate-900/60 text-slate-300",
  };

  return (
    <section aria-label="Mac Mini Edge presence" className="overflow-hidden rounded-2xl border border-sky-800/50 bg-[#0c1924] text-slate-200">
      <div className="flex flex-col gap-4 border-b border-sky-900/50 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.22em] text-sky-400">01 / Hub-recorded signal</p>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-100"><Radio className="h-5 w-5 text-sky-300" /> Mac Mini Edge C2 presence</h2>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-400">
            Read-only view of this authenticated Hub’s telemetry. Only a role=edge row with an online status and a heartbeat received within 150 seconds counts as recently reporting.
            A beacon is not proof that the relay, codec, Pi fleet, or package is ready.
          </p>
        </div>
        <button data-testid="button-refresh-edge" type="button" disabled={!ready || loading} onClick={() => void refresh()}
          className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-sky-600/50 bg-sky-950/40 px-3 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-900/50 disabled:opacity-50">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh signal
        </button>
      </div>

      <div className="p-5 sm:p-6">
        {state === "loading" && <div data-testid="status-edge-loading" className="space-y-3" aria-label="Checking Edge presence"><div className="h-6 w-40 animate-pulse rounded bg-slate-700/60" /><div className="h-16 w-full animate-pulse rounded-lg bg-slate-800/70" /></div>}
        {state === "error" && <div data-testid="status-edge-error" role="alert" className="rounded-xl border border-rose-700/50 bg-rose-950/20 p-4">
          <p className="flex items-center gap-2 font-semibold text-rose-300"><AlertTriangle className="h-4 w-4" /> Signal unavailable</p>
          <p className="mt-2 text-xs text-slate-300">{currentError ?? "An authenticated API session (and a fresh Hub token after account changes) is required."} No presence claim can be made. Check the signed-in session and the Hub telemetry auth route, then retry.</p>
        </div>}
        {(state === "present" || state === "stale" || state === "absent") && <>
          <div data-testid="status-edge-presence" className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${styles[presence]}`}>
            {presence === "present" ? <Activity className="mt-0.5 h-5 w-5 shrink-0" /> : <Clock3 className="mt-0.5 h-5 w-5 shrink-0" />}
            <div><p className="text-sm font-bold">{presence === "present" ? "Recently reporting" : presence === "stale" ? "No fresh Edge heartbeat" : "Edge absent from this Hub"}</p>
              <p className="mt-1 text-xs opacity-80">{presence === "present" ? "Authenticated Hub telemetry records a recent Edge beacon; service readiness remains unverified." : presence === "stale" ? "An Edge row exists, but its heartbeat is old, missing, invalid, in the future, or not online." : "No role=edge node was returned. Installation or a connected cable does not create presence."}</p>
            </div>
          </div>
          {nodes.length > 0 && <div className="mt-3 grid gap-3 md:grid-cols-2">
            {nodes.map(node => <div key={node.nodeId} data-testid={`edge-node-${node.nodeId}`} className="min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/50 p-4">
              <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-100">{node.label}</p>
                <span className={`text-[10px] font-bold uppercase tracking-wider ${edgePresence(node, now) === "present" ? "text-emerald-300" : "text-amber-300"}`}>{edgePresence(node, now) === "present" ? "Recent" : "Stale"}</span></div>
              <p data-testid={`text-edge-node-id-${node.nodeId}`} className="mt-2 break-all font-mono text-xs text-sky-300">Node ID · {node.nodeId}</p>
              <p data-testid={`text-edge-heartbeat-${node.nodeId}`} className="mt-1 text-xs text-slate-400">Last heartbeat · {node.lastSeen && Number.isFinite(Date.parse(node.lastSeen)) ? new Date(node.lastSeen).toLocaleString() : "not observed"}</p>
            </div>)}
          </div>}
          <p className="mt-3 text-[11px] text-slate-500">Source: GET /api/telemetry/nodes · last successful read {currentSnapshot && new Date(currentSnapshot.capturedAt).toLocaleString()} · server-recorded beacon, not per-beacon cryptographic attestation.</p>
        </>}
      </div>
      <section aria-label="Pair Mac Mini Edge" className="border-t border-sky-900/50 bg-[#0b1b27] px-5 py-5 sm:px-6">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300"><KeyRound className="h-4 w-4" /> Pair this Edge to the Hub</p>
        <ol className="mt-3 grid gap-2 text-xs leading-relaxed text-slate-400 sm:grid-cols-3">
          <li><span className="font-mono text-sky-300">01 / Mac Mini</span><br />Use a Hub URL with a trusted TLS certificate. For an existing working Edge relay, use the separate companion below, not the full installer. For a new full Edge install, run its installer until it prints its Node ID and waits at the hidden pairing prompt. Remote HTTP is refused.</li>
          <li><span className="font-mono text-sky-300">02 / This Hub</span><br />Enter that exact Node ID below. Create a one-time Edge pairing credential for this node; this page does not set the Mac Mini&apos;s Hub URL.</li>
          <li><span className="font-mono text-sky-300">03 / Back on Mac Mini</span><br />Copy the credential once and paste it into the hidden prompt within 5 minutes. It is not an Edge heartbeat or readiness proof.</li>
        </ol>
        <HostedEdgeCompanionSetup key={authKey} ready={ready} />
        <form onSubmit={createPairingCredential} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1 text-xs font-medium text-slate-300" htmlFor="edge-pairing-node-id">
            Node ID printed by installer
            <input id="edge-pairing-node-id" data-testid="input-edge-pairing-node-id" value={pairingNodeId}
              onChange={event => setPairingNodeId(event.target.value)} maxLength={128} autoComplete="off" spellCheck={false}
              placeholder="Enter the exact Node ID"
              className="mt-1.5 w-full rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none" />
          </label>
          <button data-testid="button-create-edge-pairing" type="submit" disabled={!ready || !validNodeId || pairingPending || !!currentCredential}
            className="rounded-lg border border-sky-600 bg-sky-900/60 px-4 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-800/70 disabled:cursor-not-allowed disabled:opacity-50">
            {pairingPending ? "Creating credential…" : "Create one-time Edge pairing credential"}
          </button>
        </form>
        {currentPairingError && <p role="alert" data-testid="status-edge-pairing-error" className="mt-3 text-xs text-rose-300">{currentPairingError}</p>}
        {currentPairingMessage && !currentCredential && <p data-testid="status-edge-pairing-message" className="mt-3 text-xs text-amber-200">{currentPairingMessage}</p>}
        {currentCredential && <div data-testid="status-edge-pairing-credential" className="mt-3 rounded-lg border border-amber-600/50 bg-amber-950/20 p-3">
          <p className="text-xs font-semibold text-amber-200">Shown only in this session. Expires by {new Date(currentCredential.expiresAt).toLocaleTimeString()}.</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code data-testid="text-edge-pairing-credential" className="min-w-0 flex-1 break-all select-all rounded bg-slate-950/80 p-2 font-mono text-xs text-slate-100">{currentCredential.value}</code>
            <button type="button" data-testid="button-copy-edge-pairing" onClick={() => void copyAndHide()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-amber-600">
              <Copy className="h-3.5 w-3.5" /> Copy &amp; hide
            </button>
            <button type="button" data-testid="button-hide-edge-pairing" onClick={() => {
              setPairingCredential(null);
              if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
            }} className="rounded-lg border border-slate-600 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">Hide</button>
          </div>
        </div>}
        <p className="mt-3 text-[11px] text-slate-500">This page does not save the credential, include it in a URL, or retain it after leaving or switching accounts. A pairing ticket alone does not prove the agent is reporting.</p>
      </section>
      <aside data-testid="note-hak5-readiness" aria-label="HaK5 capture readiness" className="border-t border-amber-700/30 bg-amber-950/10 px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">HaK5 capture is a separate check</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              SharkJack plugged into <strong className="text-slate-200">Mac Mini C2 Edge</strong> is not auto-collected by its heartbeat or install.
              LAN Turtle plugged into <strong className="text-slate-200">Pi2</strong> is not auto-captured or uploaded. These are different hosts; neither host&apos;s presence proves the other&apos;s capture.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Manual legacy <code className="text-slate-200">loot-sync.sh</code> disables SCP host verification and saves to local <code className="text-slate-200">/var/gp/loot</code> only if the transfer succeeds;
              its metadata POST does not retain loot bytes. The verified signed Pi2 campaign evidence route is distinct and does not automatically ingest HaK5 loot.
            </p>
            <p className="mt-1.5 text-xs font-medium text-amber-200">Do not mark either host operational-ready without a host-specific capture and byte-retention check.</p>
          </div>
        </div>
      </aside>
      <div className="border-t border-sky-900/50 bg-[#0a1520] px-5 py-5 sm:px-6">
        <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300"><ShieldCheck className="h-4 w-4" /> If the Edge does not appear</p>
        <ol className="grid gap-3 text-xs leading-relaxed text-slate-400 md:grid-cols-3">
          <li><span className="mb-1 block font-mono text-sky-400">01 / Agent</span>On the Mac Mini, inspect the installed Edge LaunchAgent with <code className="text-slate-200">launchctl list | grep guardian</code> and its logs. Restart it if stopped; an installed plist alone is not a running beacon.</li>
          <li><span className="mb-1 block font-mono text-sky-400">02 / Upstream</span>For hosted presence, inspect the companion’s <code className="text-slate-200">status</code> output and HTTPS Hub API base. Leave the existing local relay’s <code className="text-slate-200">UPSTREAM_HUB</code> unchanged. Local and hosted Hubs have separate ownership and history.</li>
          <li><span className="mb-1 block font-mono text-sky-400">03 / Auth route</span>Confirm the Edge beacon reaches the Hub’s authenticated telemetry ingestion route with valid credentials. Inspect Hub auth/ingestion logs for 401, 403 or rejected node IDs; then refresh here.</li>
        </ol>
        <nav aria-label="Edge diagnostics and installation" className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={onOpenEdgeInstall} data-testid="button-edge-install-flow" className="inline-flex items-center gap-1 rounded-lg border border-sky-700/70 bg-sky-950/40 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-900/50">
            Mac Mini Edge install script <ArrowUpRight className="h-3 w-3" />
          </button>
          {[["Pi Fleet telemetry", "/pi-telemetry"], ["Sovereign Package Install", "/sovereign-package-install"], ["Mac Hub readiness", "/mac-hub-readiness"]].map(([label, href]) =>
            <Link key={href} href={href} data-testid={`link-edge-${href.slice(1)}`} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/50 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-600 hover:text-sky-200">
              {label}<ArrowUpRight className="h-3 w-3" />
            </Link>)}
        </nav>
      </div>
    </section>
  );
}