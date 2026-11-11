import { useCallback, useEffect, useRef, useState } from "react";
import {
  listObserverBindingRequests, createObserverBindingRequest, attestObserverBindingRequest, reviewObserverBindingRequest, withdrawObserverBindingRequest,
  type ObserverBindingRequest,
} from "@workspace/api-client-react";
import { ObserverPossessionPanel } from "./ObserverPossessionPanel";
import { LOCAL_HUB_MODE } from "../lib/api";

interface Props {
  getToken: () => Promise<string | null>;
  enabled: boolean;
  ownerSubject: string | null;
}

const NODE_RE = /^[A-Za-z0-9._:-]{2,128}$/;
const HEX_RE = /^[a-f0-9]{64}$/;
const REVIEWER_RE = /^clerk:[A-Za-z0-9_-]{1,128}$/;
const HOSTREF_RE = /^[A-Za-z0-9._:-]{2,80}$/;
const POLL_MS = 30_000;
const MAX_POLLS = 20;

type Phase = "idle" | "loading" | "ready" | "denied" | "unavailable" | "error" | "mismatch";
const EMPTY = { nodeId: "", spki: "", reviewer: "", hostRef: "", policy: "", seconds: "3600", attest: false, possession: false };

const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;

export function ObserverBindingRequestsPanel({ getToken, enabled, ownerSubject }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [viewer, setViewer] = useState<string | null>(null);
  const [requests, setRequests] = useState<ObserverBindingRequest[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [touched, setTouched] = useState(false);
  const [ownerAtt, setOwnerAtt] = useState<Record<string, string>>({});
  const [indep, setIndep] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [pollingPaused, setPollingPaused] = useState(false);
  const [openPos, setOpenPos] = useState<string | null>(null);

  const loadGen = useRef(0);
  const ctxGen = useRef(0);
  const loadAbort = useRef<AbortController | null>(null);
  const mutAbort = useRef<AbortController | null>(null);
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
      if (!token) { setRequests([]); setViewer(null); setPhase("denied"); return; }
      const out = await listObserverBindingRequests({ headers: { Authorization: `Bearer ${token}` }, credentials: "include", signal: ac.signal });
      if (!current()) return;
      if (out.viewerSubject !== `clerk:${owner}` ||
        out.requests.some(r => r.ownerSubject !== out.viewerSubject && r.reviewerSubject !== out.viewerSubject)) {
        setRequests([]); setViewer(null); setPhase("mismatch"); return;
      }
      setViewer(out.viewerSubject);
      setRequests(out.requests.slice(0, 100));
      setHasMore(out.hasMore || out.requests.length > 100);
      setStale(false);
      setPhase("ready");
    } catch (err) {
      if (!current()) return;
      const s = statusOf(err);
      if (s === 401 || s === 403) { setRequests([]); setViewer(null); setPhase("denied"); }
      else if (s === 503) { setRequests([]); setPhase("unavailable"); }
      else if (silent) setStale(true);
      else { setRequests([]); setPhase("error"); }
    } finally {
      if (my === loadGen.current) loadingRef.current = false;
    }
  }, []);

  // Owner/auth change: wipe everything, cancel everything.
  useEffect(() => {
    ctxGen.current += 1; loadGen.current += 1;
    loadAbort.current?.abort(); mutAbort.current?.abort();
    loadAbort.current = null; mutAbort.current = null;
    loadingRef.current = false; busyRef.current = false;
    setPhase("idle"); setViewer(null); setRequests([]); setHasMore(false); setForm(EMPTY); setTouched(false);
    setIndep({}); setOwnerAtt({}); setBusy(false); setNotice(null); setActionError(null); setStale(false); setPollingPaused(false); setOpenPos(null);
    if (enabled && ownerSubject && !LOCAL_HUB_MODE) void load(false);
  }, [ownerSubject, enabled, load]);

  useEffect(() => () => {
    ctxGen.current += 1; loadGen.current += 1;
    loadAbort.current?.abort(); mutAbort.current?.abort();
  }, []);

  // Finite polling + focus refresh; never touches form state.
  useEffect(() => {
    if (!active) return;
    let n = 0;
    const tick = () => { if (!loadingRef.current && !busyRef.current) void load(true); };
    const id = setInterval(() => {
      if (++n > MAX_POLLS) { clearInterval(id); setPollingPaused(true); return; }
      tick();
    }, POLL_MS);
    const onFocus = () => tick();
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, [active, ownerSubject, load]);

  const secs = Number(form.seconds);
  const errs = {
    nodeId: !NODE_RE.test(form.nodeId),
    spki: !HEX_RE.test(form.spki),
    reviewer: !REVIEWER_RE.test(form.reviewer) || form.reviewer === viewer,
    hostRef: !HOSTREF_RE.test(form.hostRef),
    policy: !HEX_RE.test(form.policy),
    seconds: !/^\d+$/.test(form.seconds) || secs < 900 || secs > 86400,
    attest: !form.attest,
  };
  const formValid = !Object.values(errs).some(Boolean);
  const set = (k: keyof typeof EMPTY, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  async function mutate(fn: (token: string, signal: AbortSignal) => Promise<unknown>, onOk: () => void, okMsg: string) {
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
      if (!token) { setPhase("denied"); setRequests([]); return; }
      await fn(token, ac.signal);
      if (!current()) return;
      onOk();
      setNotice(okMsg);
      busyRef.current = false; setBusy(false);
      await load(true);
    } catch (err) {
      if (!current()) return;
      const s = statusOf(err);
      if (s === 401 || s === 403) { setRequests([]); setViewer(null); setPhase("denied"); }
      else if (s === 409) { setActionError("Conflict: the request changed or the digest no longer matches. Nothing was assumed. Refreshed from the server; review the current state."); void load(true); }
      else if (s === 503) setActionError("Storage is unavailable. The write may or may not have been recorded; refresh to see the authoritative state.");
      else setActionError("The action could not be confirmed. It may still have been recorded; refresh to see the authoritative state.");
    } finally {
      if (current()) { busyRef.current = false; setBusy(false); }
    }
  }

  function create(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!formValid) return;
    const input = {
      sourceNodeId: form.nodeId, expectedSpkiSha256: form.spki, reviewerSubject: form.reviewer,
      localHostRef: form.hostRef, custodyPolicySha256: form.policy, expiresInSeconds: secs, ownerAttestation: true as const,
      ...(form.possession ? { localPossessionConsent: true as const } : {}),
    };
    void mutate((t, signal) => createObserverBindingRequest(input, { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }),
      () => { setForm(EMPTY); setTouched(false); }, "Review request recorded as a durable authenticated attestation. It is not a device binding.");
  }
  function attest(r: ObserverBindingRequest) {
    if (ownerAtt[r.id] !== r.scopeDigest) return;
    void mutate((t, signal) => attestObserverBindingRequest(r.id, { expectedDigest: r.scopeDigest, ownerAttestation: true },
      { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }),
      () => setOwnerAtt((s) => ({ ...s, [r.id]: "" })), "Owner exact-digest attestation recorded. The request is now open to the designated reviewer. Still not a device binding.");
  }
  function review(r: ObserverBindingRequest, decision: "APPROVE" | "REJECT") {
    if (indep[r.id] !== r.scopeDigest) return;
    void mutate((t, signal) => reviewObserverBindingRequest(r.id, { expectedDigest: r.scopeDigest, decision, independenceAttestation: true },
      { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }),
      () => setIndep((s) => ({ ...s, [r.id]: "" })), decision === "APPROVE" ? "Approval recorded. Unsigned database attestation; admission remains BLOCKED." : "Rejection recorded.");
  }
  function withdraw(r: ObserverBindingRequest) {
    void mutate((t, signal) => withdrawObserverBindingRequest(r.id, { expectedDigest: r.scopeDigest }, { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }),
      () => undefined, "Withdrawal recorded. History is retained.");
  }

  const inputCls = "rounded-lg border border-border/40 bg-background px-3 py-2 font-mono text-xs";
  const field = (key: keyof typeof EMPTY, label: string, hint: string, bad: boolean) => (
    <label className="flex flex-col gap-1 text-xs font-semibold">
      {label}
      <input aria-label={label} aria-invalid={touched && bad} value={form[key] as string} autoComplete="off" spellCheck={false}
        onChange={(e) => set(key, e.target.value.trim())} className={inputCls} />
      {touched && bad && <span role="alert" className="font-normal text-red-400">{hint}</span>}
    </label>
  );

  return (
    <section data-testid="observer-binding-requests" aria-labelledby="obr-title" className="rounded-2xl border border-border/30 bg-muted/10 p-5">
      <h2 id="obr-title" className="text-base font-bold">Observer binding human review</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Prospective owner and reviewer requests. Approvals are durable, authenticated database attestations. They are unsigned and are not an actual device binding, not independently verified evidence of device possession or human independence. They cannot assign legacy ownership, rotate keys, activate capture or connect Zo. Admission stays BLOCKED and receipt verification is NOT_PERFORMED. Nothing here is stored in the browser.
      </p>

      {LOCAL_HUB_MODE ? (
        <p role="alert" data-testid="obr-local-hub" className="mt-3 rounded-lg border border-amber-400/30 p-3 text-xs">Local Hub mode: cloud review requests are refused. Local sessions are never used.</p>
      ) : !active ? (
        <p data-testid="obr-signed-out" className="mt-3 text-xs text-muted-foreground">Sign in to view or create review requests.</p>
      ) : (
        <>
          <div aria-live="polite" className="mt-3 flex flex-col gap-2 text-xs">
            {phase === "loading" && <div className="h-16 animate-pulse rounded-lg bg-muted/20" data-testid="obr-loading" />}
            {phase === "denied" && <p role="alert" data-testid="obr-denied" className="font-semibold">Not authorised. Sign in again. No requests are shown.</p>}
            {phase === "mismatch" && <p role="alert" data-testid="obr-mismatch" className="font-semibold">The server identity does not match your signed-in account. Nothing is shown.</p>}
            {phase === "unavailable" && <p role="alert" data-testid="obr-unavailable" className="font-semibold">Review storage is unavailable. This is not an empty list; try again later.</p>}
            {phase === "error" && <p role="alert" data-testid="obr-error" className="font-semibold">Requests could not be loaded. Try again.</p>}
            {stale && phase === "ready" && <p role="status" data-testid="obr-stale" className="text-amber-300">Last refresh failed; the list may be out of date.</p>}
            {pollingPaused && <p role="status" className="text-amber-300">Automatic refresh has paused. Use Refresh before making a decision.</p>}
            {notice && <p role="status" data-testid="obr-notice">{notice}</p>}
            {actionError && <p role="alert" data-testid="obr-action-error" className="text-red-400">{actionError}</p>}
            <button type="button" onClick={() => void load(false)} disabled={busy || phase === "loading"} className="self-start rounded-lg border border-border/40 px-3 py-1 text-xs font-bold disabled:opacity-50">Refresh</button>
          </div>

          {phase === "ready" && viewer === `clerk:${ownerSubject}` && (
            <div className="mt-3 flex flex-col gap-5">
              <div className="rounded-lg border border-border/30 p-3 text-xs">
                <span className="text-muted-foreground">Your immutable subject (server reported). Share it with an owner out of band so they can designate you as reviewer:</span>
                <code data-testid="obr-viewer" className="mt-1 block break-all font-mono font-bold">{viewer}</code>
              </div>

              <form onSubmit={create} noValidate className="flex flex-col gap-3" data-testid="obr-form">
                <h3 className="text-sm font-bold">New prospective review request (owner)</h3>
                {field("nodeId", "Source node ID", "2 to 128 characters: letters, digits, . _ : -", errs.nodeId)}
                {field("spki", "Expected SPKI SHA-256", "64 lowercase hex characters.", errs.spki)}
                {field("reviewer", "Reviewer subject", "Use the reviewer's immutable subject, clerk:<id>, not an email, and not your own.", errs.reviewer)}
                {field("hostRef", "Local host public label", "2 to 80 characters: letters, digits, . _ : -. Public label only.", errs.hostRef)}
                {field("policy", "Custody policy SHA-256", "64 lowercase hex characters of the actual approved local custody policy. Do not hash arbitrary text.", errs.policy)}
                <p className="text-[11px] text-muted-foreground">Reference only: no document is uploaded. If no approved custody policy exists, do not create a request.</p>
                {field("seconds", "Expires in seconds", "Whole number from 900 to 86400.", errs.seconds)}
                <label className="flex items-start gap-2 text-xs">
                  <input type="checkbox" aria-label="Owner attestation" checked={form.attest} onChange={(e) => set("attest", e.target.checked)} className="mt-0.5" />
                  <span>I attest that I have authority to request review of exactly this prospective scope. This is not a claim of historical ownership, device proof or activation.</span>
                </label>
                <label className="flex items-start gap-2 text-xs">
                  <input type="checkbox" aria-label="Local key possession consent" checked={form.possession} onChange={(e) => set("possession", e.target.checked)} className="mt-0.5" />
                  <span>Optional: also request review of a manual, purpose-separated possession test of an existing key. It grants no ownership, rotation, telemetry signing, capture or Zo access.</span>
                </label>
                {touched && errs.attest && <span role="alert" className="text-xs text-red-400">The owner attestation is required.</span>}
                <button type="submit" disabled={busy} className="self-start rounded-lg border border-border/40 px-3 py-2 text-xs font-bold disabled:opacity-50">
                  {busy ? "Working" : "Submit review request"}
                </button>
              </form>

              <div className="flex items-center gap-3">
                <h3 className="text-sm font-bold">Requests</h3>
              </div>
              {hasMore && <p role="alert" data-testid="obr-has-more" className="text-xs text-amber-300">More than 100 requests exist. Only the first 100 are shown.</p>}
              {requests.length === 0 && <p data-testid="obr-empty" className="text-xs text-muted-foreground">No requests where you are owner or designated reviewer.</p>}
              <ul className="flex flex-col gap-3">
                {requests.map((r) => {
                  const isOwner = r.ownerSubject === viewer;
                  const isReviewer = r.reviewerSubject === viewer;
                  const pending = r.status === "PENDING_REVIEW";
                  const awaitingOwner = r.status === "PENDING_OWNER_ATTESTATION";
                  return (
                    <li key={r.id} data-testid={`obr-request-${r.id}`} className="rounded-lg border border-border/30 p-3 text-xs">
                      <p className="font-bold">{r.status} <span className="font-normal text-muted-foreground">as {[isOwner && "owner", isReviewer && "reviewer"].filter(Boolean).join(" and ") || "unknown"}</span></p>
                      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 font-mono [&_dd]:min-w-0 [&_dd]:break-all">
                        <dt>Node</dt><dd>{r.sourceNodeId}</dd>
                        <dt>Owner</dt><dd>{r.ownerSubject}</dd>
                        <dt>Reviewer</dt><dd>{r.reviewerSubject}</dd>
                        <dt>Created</dt><dd>{r.createdAt}</dd>
                        <dt>Expires</dt><dd>{r.expiresAt}</dd>
                        <dt>Owner attested</dt><dd>{r.ownerAttestedAt ?? "not attested"}</dd>
                        <dt>Reviewed</dt><dd>{r.reviewedAt ?? "not reviewed"}</dd>
                        <dt>Withdrawn</dt><dd>{r.withdrawnAt ?? "not withdrawn"}</dd>
                        <dt>Admission</dt><dd>{r.admission}</dd>
                        <dt>Receipt verification</dt><dd>{r.underlyingReceiptVerification}</dd>
                        <dt>Scope digest</dt><dd data-testid={`obr-digest-${r.id}`}>{r.scopeDigest}</dd>
                      </dl>
                      <p className="mt-2 font-semibold">Canonical scope (exact string)</p>
                      <pre data-testid={`obr-scope-${r.id}`} className="mt-1 whitespace-pre-wrap break-all rounded bg-background p-2 font-mono">{r.canonicalScope}</pre>
                      <p className="mt-2 font-semibold">Qualification gates still open</p>
                      <ul className="list-disc pl-5">{r.qualificationGates.map((g) => <li key={g}>{g}</li>)}</ul>
                      {isOwner && awaitingOwner && (
                        <div className="mt-3 flex flex-col gap-2">
                          <label className="flex items-start gap-2">
                             <input type="checkbox" aria-label={`Exact digest attestation ${r.id}`} checked={ownerAtt[r.id] === r.scopeDigest} onChange={(e) => setOwnerAtt((s) => ({ ...s, [r.id]: e.target.checked ? r.scopeDigest : "" }))} className="mt-0.5" />
                            <span>I have read the canonical scope above and attest to exactly digest {r.scopeDigest}. This does not claim historical ownership, device proof or activation.</span>
                          </label>
                           <button type="button" disabled={busy || ownerAtt[r.id] !== r.scopeDigest} onClick={() => attest(r)} className="self-start rounded-lg border border-border/40 px-3 py-1 font-bold disabled:opacity-50">Attest exact digest</button>
                          <p className="text-muted-foreground">The reviewer cannot act until you attest.</p>
                        </div>
                      )}
                      {isReviewer && pending && (
                        <div className="mt-3 flex flex-col gap-2">
                          <label className="flex items-start gap-2">
                             <input type="checkbox" aria-label={`Independence attestation ${r.id}`} checked={indep[r.id] === r.scopeDigest} onChange={(e) => setIndep((s) => ({ ...s, [r.id]: e.target.checked ? r.scopeDigest : "" }))} className="mt-0.5" />
                            <span>I attest that I am independent of the owner and have examined this exact scope and digest. This is attested, not proven.</span>
                          </label>
                          <div className="flex gap-2">
                             <button type="button" disabled={busy || indep[r.id] !== r.scopeDigest} onClick={() => review(r, "APPROVE")} className="rounded-lg border border-border/40 px-3 py-1 font-bold disabled:opacity-50">Approve scope</button>
                             <button type="button" disabled={busy || indep[r.id] !== r.scopeDigest} onClick={() => review(r, "REJECT")} className="rounded-lg border border-border/40 px-3 py-1 font-bold disabled:opacity-50">Reject scope</button>
                          </div>
                        </div>
                      )}
                      {r.policyVersion === "gp-observer-local-possession-v1" && (
                        <div className="mt-3">
                          <button type="button" data-testid={`obr-pos-toggle-${r.id}`} aria-expanded={openPos === r.id} onClick={() => setOpenPos((o) => (o === r.id ? null : r.id))} className="rounded-lg border border-border/40 px-3 py-1 font-bold">
                            {openPos === r.id ? "Close possession stage" : "Open possession stage"}
                          </button>
                          {openPos === r.id && viewer && ownerSubject && (
                            <ObserverPossessionPanel request={r} viewerSubject={viewer} ownerSubject={ownerSubject} enabled={active} getToken={getToken} />
                          )}
                        </div>
                      )}
                      {isOwner && (pending || awaitingOwner || r.status === "APPROVED_PENDING_QUALIFICATION") && (
                        <button type="button" disabled={busy} onClick={() => withdraw(r)} className="mt-3 rounded-lg border border-border/40 px-3 py-1 font-bold disabled:opacity-50">Withdraw scope</button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default ObserverBindingRequestsPanel;
