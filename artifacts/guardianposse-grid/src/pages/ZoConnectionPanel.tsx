import { useCallback, useEffect, useRef, useState } from "react";
import {
  listZoConnections, getZoConnection, approveZoConnection, revokeZoConnection,
  type ZoConnection,
} from "@workspace/api-client-react";
import runnerSource from "../lib/zo-cloud-connect.py?raw";
import { LOCAL_HUB_MODE } from "../lib/api";

interface Props {
  getToken: () => Promise<string | null>;
  enabled: boolean;
  ownerSubject: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POLL_MS = 30_000;
const MAX_POLLS = 20;
const SCOPE = "zo:synthetic-connection-check:read";
const START_CMD = "python3 zo-cloud-connect.py --start";
const CHECK_CMD = "python3 zo-cloud-connect.py --check";

type Phase = "idle" | "loading" | "ready" | "denied" | "unavailable" | "error" | "mismatch";
const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;

export function parseZoConnectionId(input: string): string | null {
  const t = input.trim();
  if (UUID_RE.test(t)) return t.toLowerCase();
  try {
    const q = t.includes("?") ? t.slice(t.indexOf("?")) : "";
    const v = new URLSearchParams(q).get("zoConnection");
    return v && UUID_RE.test(v) ? v.toLowerCase() : null;
  } catch { return null; }
}

function initialId(): string {
  try { return new URLSearchParams(window.location.search).get("zoConnection") ?? ""; } catch { return ""; }
}

export function ZoConnectionPanel({ getToken, enabled, ownerSubject }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [viewer, setViewer] = useState<string | null>(null);
  const [items, setItems] = useState<ZoConnection[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [idInput, setIdInput] = useState(initialId);
  const [idError, setIdError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [pending, setPending] = useState<ZoConnection | null>(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [paused, setPaused] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement | null>(null);
  const loadGen = useRef(0);
  const ctxGen = useRef(0);
  const loadAbort = useRef<AbortController | null>(null);
  const mutAbort = useRef<AbortController | null>(null);
  const lookAbort = useRef<AbortController | null>(null);
  const loadingRef = useRef(false);
  const busyRef = useRef(false);
  const ctx = useRef({ ownerSubject, enabled });
  ctx.current = { ownerSubject, enabled };
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const active = enabled && !!ownerSubject && !LOCAL_HUB_MODE;

  const load = useCallback(async (silent: boolean) => {
    const c = ctx.current;
    if (LOCAL_HUB_MODE || !c.enabled || !c.ownerSubject) return;
    const owner = c.ownerSubject;
    const cg = ctxGen.current;
    const my = ++loadGen.current;
    loadAbort.current?.abort();
    const ac = new AbortController();
    loadAbort.current = ac;
    loadingRef.current = true;
    const current = () => my === loadGen.current && cg === ctxGen.current && ctx.current.enabled && ctx.current.ownerSubject === owner;
    if (!silent) setPhase("loading");
    try {
      const token = await getTokenRef.current();
      if (!current()) return;
      if (!token) { setItems([]); setViewer(null); setPhase("denied"); return; }
      const out = await listZoConnections({ headers: { Authorization: `Bearer ${token}` }, credentials: "include", signal: ac.signal });
      if (!current()) return;
      if (out.viewerSubject !== `clerk:${owner}`) { setItems([]); setViewer(null); setPhase("mismatch"); return; }
      setViewer(out.viewerSubject);
      setItems(out.connections.slice(0, 100));
      setHasMore(out.hasMore || out.connections.length > 100);
      setStale(false);
      setPhase("ready");
    } catch (err) {
      if (!current()) return;
      const s = statusOf(err);
      if (s === 401 || s === 403) { setItems([]); setViewer(null); setPhase("denied"); }
      else if (s === 503) { setItems([]); setPhase("unavailable"); }
      else if (silent) setStale(true);
      else { setItems([]); setPhase("error"); }
    } finally {
      if (my === loadGen.current) loadingRef.current = false;
    }
  }, []);

  // Account change / sign-out: wipe everything and cancel everything.
  useEffect(() => {
    ctxGen.current += 1; loadGen.current += 1;
    loadAbort.current?.abort(); mutAbort.current?.abort(); lookAbort.current?.abort();
    loadAbort.current = null; mutAbort.current = null; lookAbort.current = null;
    loadingRef.current = false; busyRef.current = false;
    setPhase("idle"); setViewer(null); setItems([]); setHasMore(false); setPending(null); setAck(false);
    setBusy(false); setLooking(false); setNotice(null); setActionError(null); setIdError(null);
    setStale(false); setPaused(false);
    if (enabled && ownerSubject && !LOCAL_HUB_MODE) void load(false);
  }, [ownerSubject, enabled, load]);

  useEffect(() => () => {
    ctxGen.current += 1; loadGen.current += 1;
    loadAbort.current?.abort(); mutAbort.current?.abort(); lookAbort.current?.abort();
  }, []);

  // Deep link: bring panel into view only; never looks up or approves.
  useEffect(() => {
    if (initialId() && typeof rootRef.current?.scrollIntoView === "function") {
      rootRef.current.scrollIntoView({ block: "start" });
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    let n = 0;
    const tick = () => { if (!loadingRef.current && !busyRef.current) void load(true); };
    const id = setInterval(() => {
      if (++n > MAX_POLLS) { clearInterval(id); setPaused(true); return; }
      tick();
    }, POLL_MS);
    window.addEventListener("focus", tick);
    return () => { clearInterval(id); window.removeEventListener("focus", tick); };
  }, [active, ownerSubject, load]);

  async function lookup() {
    setIdError(null); setNotice(null); setActionError(null); setPending(null); setAck(false);
    const id = parseZoConnectionId(idInput);
    if (!id) { setIdError("Enter the connection UUID or the verification URL printed by the runner."); return; }
    if (!active || phase !== "ready") return;
    const owner = ownerSubject;
    const cg = ctxGen.current;
    const current = () => cg === ctxGen.current && ctx.current.enabled && ctx.current.ownerSubject === owner;
    lookAbort.current?.abort();
    const ac = new AbortController();
    lookAbort.current = ac;
    setLooking(true);
    try {
      const token = await getTokenRef.current();
      if (!current()) return;
      if (!token) { setPhase("denied"); setItems([]); return; }
      const c = await getZoConnection(id, { headers: { Authorization: `Bearer ${token}` }, credentials: "include", signal: ac.signal });
      if (!current()) return;
      if (c.id !== id) { setIdError("The server returned a different connection. Nothing is shown."); return; }
      if (c.status !== "PENDING_APPROVAL") { setIdError(`This connection is ${c.status}, not awaiting approval.`); return; }
      setPending(c);
    } catch (err) {
      if (!current()) return;
      const s = statusOf(err);
      if (s === 401 || s === 403) { setItems([]); setViewer(null); setPhase("denied"); }
      else if (s === 404) setIdError("No pending connection with this ID. It may have expired or the ID is wrong.");
      else setIdError("The request could not be looked up. Try again.");
    } finally {
      if (current()) setLooking(false);
    }
  }

  async function mutate(fn: (token: string, signal: AbortSignal) => Promise<unknown>, okMsg: string, onOk?: () => void) {
    if (!active || busyRef.current || phase !== "ready" || viewer !== `clerk:${ownerSubject}`) return;
    const owner = ownerSubject;
    const cg = ctxGen.current;
    const current = () => cg === ctxGen.current && ctx.current.enabled && ctx.current.ownerSubject === owner;
    const ac = new AbortController();
    mutAbort.current = ac;
    busyRef.current = true; setBusy(true); setNotice(null); setActionError(null);
    try {
      const token = await getTokenRef.current();
      if (!current()) return;
      if (!token) { setPhase("denied"); setItems([]); return; }
      await fn(token, ac.signal);
      if (!current()) return;
      onOk?.();
      setNotice(okMsg);
      busyRef.current = false; setBusy(false);
      await load(true);
    } catch (err) {
      if (!current()) return;
      const s = statusOf(err);
      if (s === 401 || s === 403) { setItems([]); setViewer(null); setPhase("denied"); }
      else if (s === 404 || s === 409 || s === 410) { setActionError("The connection changed or expired. Nothing was assumed. Refreshed from the server."); setPending(null); setAck(false); void load(true); }
      else if (s === 503) setActionError("Storage is unavailable. The change may or may not have been recorded; refresh to see the authoritative state.");
      else setActionError("The action could not be confirmed. It may still have been recorded; refresh to see the authoritative state.");
    } finally {
      if (current()) { busyRef.current = false; setBusy(false); }
    }
  }

  function approve() {
    if (!pending || !ack) return;
    const id = pending.id;
    void mutate((t, signal) => approveZoConnection(id, { syntheticOnlyAcknowledged: true }, { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }),
      "Approval recorded for the synthetic scope only. Run the check on Zo to see the status change.",
      () => { setPending(null); setAck(false); setIdInput(""); });
  }
  function revoke(c: ZoConnection) {
    void mutate((t, signal) => revokeZoConnection(c.id, { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }),
      "Revocation recorded.");
  }
  async function copy(key: string, text: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setCopied(key); setTimeout(() => setCopied(null), 2000);
    } catch {
      setActionError("Copy failed. Download the runner instead, or select and copy the displayed instructions.");
    }
  }
  function download() {
    const href = URL.createObjectURL(new Blob([runnerSource], { type: "text/x-python" }));
    const a = document.createElement("a");
    a.href = href; a.download = "zo-cloud-connect.py"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  const btn = "rounded-lg border border-border/40 px-3 py-1 text-xs font-bold disabled:opacity-50";
  const live = (c: ZoConnection) => c.status === "PENDING_APPROVAL" || c.status === "APPROVED_AWAITING_CHECK" || c.status === "AUTHENTICATED_SYNTHETIC_READ";

  return (
    <section ref={rootRef} id="zo-connection" data-testid="zo-connection-panel" aria-labelledby="zoc-title" className="rounded-2xl border border-border/30 bg-muted/10 p-5">
      <h2 id="zoc-title" className="text-base font-bold">Zo synthetic connection check</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Approve a bounded, read-only synthetic check for scope <code className="font-mono">{SCOPE}</code>. The status AUTHENTICATED_SYNTHETIC_READ means only that a bearer holder fetched a synthetic response. It is not a provider-authenticated Zo identity, not live evidence, not compliance and not an air-gap connection. Pairing requests last 10 minutes; approvals last 15 minutes. Nothing is stored in the browser and no secret is ever shown here.
      </p>

      <details className="mt-3 rounded-lg border border-border/30 p-3 text-xs" data-testid="zoc-instructions">
        <summary className="cursor-pointer font-bold">Runner and instructions</summary>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li><strong>Prerequisite:</strong> publish the production deployment first. The runner targets https://kojieai.com, which does not serve these endpoints until you publish.</li>
          <li>Download the runner and place it on Zo.</li>
          <li>Start: <code className="font-mono">{START_CMD}</code>. It generates a secret privately on Zo and prints a public verification URL containing ?zoConnection=UUID.</li>
          <li>Open that URL here, or paste the UUID below, and compare the public ID with the runner output before approving.</li>
          <li>After approval, run <code className="font-mono">{CHECK_CMD}</code> followed by the exact <code>privateStateFile</code> path printed by start. Keep that file on Zo; never display or upload its contents.</li>
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" data-testid="zoc-download" onClick={download} className={btn}>Download runner</button>
          <button type="button" data-testid="zoc-copy-script" onClick={() => copy("script", runnerSource)} className={btn}>{copied === "script" ? "Copied" : "Copy script"}</button>
          <button type="button" data-testid="zoc-copy-instructions" onClick={() => copy("ins", `Run on Zo only, after publishing this GP feature. Never display or upload the private state file.\nStart: ${START_CMD}\nOpen the public verificationUrl yourself, sign in to GP, compare the request ID and explicitly approve synthetic-only access.\nThen run ${CHECK_CMD} followed by the exact privateStateFile path returned by start.\nDo not claim provider identity, live evidence access, compliance, device authority or air-gap connectivity from this check.`)} className={btn}>{copied === "ins" ? "Copied" : "Copy instructions"}</button>
        </div>
      </details>

      {LOCAL_HUB_MODE ? (
        <p role="alert" data-testid="zoc-local-hub" className="mt-3 rounded-lg border border-amber-400/30 p-3 text-xs">Local Hub mode: cloud Zo connections are refused. Local sessions are never used.</p>
      ) : !active ? (
        <p data-testid="zoc-signed-out" className="mt-3 text-xs text-muted-foreground">Sign in to approve or review Zo connections.</p>
      ) : (
        <>
          <div aria-live="polite" className="mt-3 flex flex-col gap-2 text-xs">
            {phase === "loading" && <div className="h-16 animate-pulse rounded-lg bg-muted/20" data-testid="zoc-loading" />}
            {phase === "denied" && <p role="alert" data-testid="zoc-denied" className="font-semibold">Not authorised. Sign in again. Nothing is shown.</p>}
            {phase === "mismatch" && <p role="alert" data-testid="zoc-mismatch" className="font-semibold">The server identity does not match your signed-in account. Nothing is shown.</p>}
            {phase === "unavailable" && <p role="alert" data-testid="zoc-unavailable" className="font-semibold">Connection storage is unavailable. This is not an empty list; try again later.</p>}
            {phase === "error" && <p role="alert" data-testid="zoc-error" className="font-semibold">Connections could not be loaded. Try again.</p>}
            {stale && phase === "ready" && <p role="status" data-testid="zoc-stale" className="text-amber-300">Last refresh failed; the list may be out of date.</p>}
            {paused && <p role="status" className="text-amber-300">Automatic refresh has paused. Use Refresh before acting.</p>}
            {notice && <p role="status" data-testid="zoc-notice">{notice}</p>}
            {actionError && <p role="alert" data-testid="zoc-action-error" className="text-red-400">{actionError}</p>}
            <button type="button" data-testid="zoc-refresh" onClick={() => void load(false)} disabled={busy || phase === "loading"} className={`self-start ${btn}`}>Refresh</button>
          </div>

          {phase === "ready" && viewer === `clerk:${ownerSubject}` && (
            <div className="mt-3 flex flex-col gap-5">
              <div className="flex flex-col gap-2 text-xs">
                <h3 className="text-sm font-bold">Approve a pending request</h3>
                <label className="flex flex-col gap-1 font-semibold">
                  Connection ID or verification URL
                  <input aria-label="Connection ID" data-testid="zoc-id-input" value={idInput} autoComplete="off" spellCheck={false}
                    onChange={(e) => { setIdInput(e.target.value.trim()); setPending(null); setAck(false); setIdError(null); }}
                    className="rounded-lg border border-border/40 bg-background px-3 py-2 font-mono text-xs" />
                </label>
                {idError && <span role="alert" data-testid="zoc-id-error" className="text-red-400">{idError}</span>}
                <button type="button" data-testid="zoc-lookup" onClick={() => void lookup()} disabled={busy || looking || !idInput} className={`self-start ${btn}`}>{looking ? "Looking up" : "Look up request"}</button>
                {pending && (
                  <div data-testid="zoc-pending" className="rounded-lg border border-border/30 p-3">
                    <p>Public ID (compare with the runner output):</p>
                    <code data-testid="zoc-pending-id" className="block break-all font-mono font-bold">{pending.id}</code>
                    <p className="mt-1">Scope: <code className="font-mono">{pending.scope}</code></p>
                    <p>Expires: <span className="font-mono">{pending.expiresAt}</span></p>
                    <label className="mt-2 flex items-start gap-2">
                      <input type="checkbox" aria-label="Synthetic only acknowledgement" data-testid="zoc-ack" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5" />
                      <span>I understand this approves a synthetic response only. It does not verify Zo identity, grant evidence or device access, or establish compliance or an air-gap connection.</span>
                    </label>
                    <button type="button" data-testid="zoc-approve" onClick={approve} disabled={busy || !ack} className={`mt-2 ${btn}`}>Approve synthetic check</button>
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-bold">Connections</h3>
                {hasMore && <p role="alert" data-testid="zoc-has-more" className="mt-1 text-xs text-amber-300">More than 100 connections exist. Only the first 100 are shown.</p>}
                {items.length === 0 && <p data-testid="zoc-empty" className="mt-1 text-xs text-muted-foreground">No Zo connections for your account.</p>}
                <ul className="mt-2 flex flex-col gap-3">
                  {items.map((c) => (
                    <li key={c.id} data-testid={`zoc-item-${c.id}`} className="rounded-lg border border-border/30 p-3 text-xs">
                      <p className="font-bold">{c.status}</p>
                      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 font-mono [&_dd]:min-w-0 [&_dd]:break-all">
                        <dt>ID</dt><dd>{c.id}</dd>
                        <dt>Scope</dt><dd>{c.scope}</dd>
                        <dt>Created</dt><dd>{c.createdAt}</dd>
                        <dt>Expires</dt><dd>{c.expiresAt}</dd>
                        <dt>Approved</dt><dd>{c.approvedAt ?? "not approved"}</dd>
                        <dt>Revoked</dt><dd>{c.revokedAt ?? "not revoked"}</dd>
                        <dt>Last checked</dt><dd data-testid={`zoc-last-${c.id}`}>{c.lastCheckedAt ?? "never"}</dd>
                        <dt>Check count</dt><dd data-testid={`zoc-count-${c.id}`}>{c.checkCount}</dd>
                      </dl>
                      <p className="mt-2 text-muted-foreground">Live evidence access: no. Provider identity verified: no. Production ready: no.</p>
                      {live(c) && (
                        <button type="button" data-testid={`zoc-revoke-${c.id}`} onClick={() => revoke(c)} disabled={busy} className={`mt-3 ${btn}`}>Revoke</button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default ZoConnectionPanel;
