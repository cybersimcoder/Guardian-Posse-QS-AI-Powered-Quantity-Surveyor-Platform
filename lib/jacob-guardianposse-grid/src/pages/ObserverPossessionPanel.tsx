import { useCallback, useEffect, useRef, useState } from "react";
import {
  getObserverPossession, issueObserverPossessionChallenge, submitObserverPossessionProof,
  type ObserverBindingRequest, type ObserverPossessionState, type ObserverPossessionProofInput,
} from "@workspace/api-client-react";

interface Props {
  request: ObserverBindingRequest;
  viewerSubject: string;
  ownerSubject: string;
  enabled: boolean;
  getToken: () => Promise<string | null>;
}

type Phase = "loading" | "ready" | "denied" | "unavailable" | "error" | "mismatch" | "missing";
const MAX_PROOF_BYTES = 4096;
const POLL_MS = 30_000;
const MAX_POLLS = 10;
const HEX = /^[a-f0-9]{64}$/;
const SIG = /^[A-Za-z0-9_-]{86}$/;
const PROOF_KEYS = ["challengeId", "expectedChallengeSha256", "publicKeySpkiDerBase64", "signatureBase64url"];
const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;
const isAbort = (e: unknown) => (e as { name?: string } | null)?.name === "AbortError";

export function parseProof(text: string, challengeId: string, challengeSha: string): { proof?: ObserverPossessionProofInput; error?: string } {
  if (new TextEncoder().encode(text).length > MAX_PROOF_BYTES) return { error: "Proof is larger than 4096 bytes. Nothing was sent." };
  if (/PRIVATE KEY|BEGIN [A-Z ]*KEY/i.test(text)) return { error: "This looks like private key material. Never paste it. Nothing was sent." };
  let v: unknown;
  try { v = JSON.parse(text); } catch { return { error: "Proof is not valid JSON." }; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return { error: "Proof must be a JSON object." };
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  const priv = keys.find((k) => /priv|pem|secret|seed/i.test(k));
  if (priv) return { error: `Field "${priv}" is not accepted. Only public proof fields are allowed; no private key material.` };
  if (keys.length !== 4 || !PROOF_KEYS.every((k) => typeof o[k] === "string" && keys.includes(k))) return { error: "Proof must contain exactly: challengeId, expectedChallengeSha256, publicKeySpkiDerBase64, signatureBase64url." };
  const p = o as unknown as ObserverPossessionProofInput;
  if (p.challengeId !== challengeId || p.expectedChallengeSha256 !== challengeSha) return { error: "Proof is for a different challenge than the current one." };
  if (!HEX.test(p.expectedChallengeSha256) || p.publicKeySpkiDerBase64.length !== 60 || !SIG.test(p.signatureBase64url)) return { error: "Proof field formats are invalid." };
  return { proof: { challengeId: p.challengeId, expectedChallengeSha256: p.expectedChallengeSha256, publicKeySpkiDerBase64: p.publicKeySpkiDerBase64, signatureBase64url: p.signatureBase64url } };
}

function useKeyed<T>(init: T, key: string, keyRef: { current: string }) {
  const [b, setB] = useState<{ k: string; v: T }>({ k: key, v: init });
  const val = b.k === key ? b.v : init;
  const set = useCallback((v: T) => setB({ k: keyRef.current, v }), [keyRef]);
  return [val, set] as const;
}

const STATES = ["NO_CHALLENGE", "AWAITING_PROOF", "KEY_POSSESSION_VERIFIED", "EXPIRED", "BLOCKED_BY_REVIEW"];

export function ObserverPossessionPanel({ request, viewerSubject, ownerSubject, enabled, getToken }: Props) {
  const key = `${request.id}|${request.scopeDigest}|${viewerSubject}|${ownerSubject}|${enabled}`;
  const keyRef = useRef(key);
  keyRef.current = key;
  const [phase, setPhase] = useKeyed<Phase>("loading", key, keyRef);
  const [data, setData] = useKeyed<ObserverPossessionState | null>(null, key, keyRef);
  const [consent, setConsent] = useKeyed(false, key, keyRef);
  const [proofText, setProofText] = useKeyed("", key, keyRef);
  const [busy, setBusy] = useKeyed(false, key, keyRef);
  const [notice, setNotice] = useKeyed<string | null>(null, key, keyRef);
  const [error, setError] = useKeyed<string | null>(null, key, keyRef);
  const [stale, setStale] = useKeyed(false, key, keyRef);
  const [paused, setPaused] = useKeyed(false, key, keyRef);

  const gen = useRef(0);
  const readGen = useRef(0);
  const readAbort = useRef<AbortController | null>(null);
  const writeAbort = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const reqRef = useRef(request);
  reqRef.current = request;
  const isOwner = viewerSubject === `clerk:${ownerSubject}` && request.ownerSubject === viewerSubject;
  const isReviewer = viewerSubject === `clerk:${ownerSubject}` && request.reviewerSubject === viewerSubject;
  const eligible = enabled && request.policyVersion === "gp-observer-local-possession-v1" && (isOwner || isReviewer);

  const validate = (s: ObserverPossessionState): boolean => {
    const r = reqRef.current;
    if (!s || s.admission !== "BLOCKED" || s.physicalHostWitness !== "NOT_PERFORMED" || s.underlyingReceiptVerification !== "NOT_PERFORMED" ||
      s.clockBasis !== "DATABASE_WALL_CLOCK_NOT_QUALIFIED" || !STATES.includes(s.state) || s.requestId !== r.id || !Array.isArray(s.attempts) || s.attempts.length > 3) return false;
    return s.attempts.every((a) => {
      const c = a?.challenge;
      return !!c && c.bindingRequestId === r.id && c.bindingScopeDigest === r.scopeDigest && c.sourceNodeId === r.sourceNodeId &&
        c.expectedSpkiSha256 === r.expectedSpkiSha256 && c.localHostRef === r.localHostRef && c.custodyPolicySha256 === r.custodyPolicySha256;
    });
  };

  const load = useCallback(async (silent: boolean) => {
    if (!eligible) return;
    const g = gen.current;
    const k0 = keyRef.current;
    const my = ++readGen.current;
    readAbort.current?.abort();
    const ac = new AbortController();
    readAbort.current = ac;
    const current = () => g === gen.current && my === readGen.current && k0 === keyRef.current;
    if (!silent) setPhase("loading");
    try {
      const token = await tokenRef.current();
      if (!current()) return;
      if (!token) { setData(null); setPhase("denied"); return; }
      const out = await getObserverPossession(reqRef.current.id, { headers: { Authorization: `Bearer ${token}` }, credentials: "include", signal: ac.signal });
      if (!current()) return;
      if (!validate(out)) { setData(null); setPhase("mismatch"); return; }
      setData(out); setStale(false); setPhase("ready");
    } catch (err) {
      if (!current()) return;
      const s = statusOf(err);
      if (s === 401 || s === 403) { setData(null); setPhase("denied"); }
      else if (s === 404) { setData(null); setPhase("missing"); }
      else if (s === 503) { setData(null); setPhase("unavailable"); }
      else if (silent) setStale(true);
      else { setData(null); setPhase("error"); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligible]);

  useEffect(() => {
    gen.current += 1; readGen.current += 1;
    readAbort.current?.abort(); writeAbort.current?.abort();
    busyRef.current = false;
    setData(null); setPhase("loading"); setConsent(false); setProofText(""); setBusy(false);
    setNotice(null); setError(null); setStale(false); setPaused(false);
    void load(false);
    return () => { gen.current += 1; readGen.current += 1; readAbort.current?.abort(); writeAbort.current?.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, load]);

  useEffect(() => {
    if (!eligible) return;
    let n = 0;
    const id = setInterval(() => {
      if (++n > MAX_POLLS) { clearInterval(id); setPaused(true); return; }
      if (!busyRef.current) void load(true);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [key, eligible, load]);

  const attempts = data?.attempts ?? [];
  const last = attempts.length ? attempts[attempts.length - 1] : null;
  const approved = request.status === "APPROVED_PENDING_QUALIFICATION";
  const canIssue = isOwner && approved && !!data && (data.state === "NO_CHALLENGE" || data.state === "EXPIRED") && attempts.length < 3;
  const canSubmit = isOwner && approved && !!data && data.state === "AWAITING_PROOF" && !!last;

  async function write(fn: (t: string, s: AbortSignal) => Promise<ObserverPossessionState>, okMsg: string, onOk: () => void) {
    if (busyRef.current || phase !== "ready") return;
    const g = gen.current;
    const k0 = keyRef.current;
    const current = () => g === gen.current && k0 === keyRef.current;
    const ac = new AbortController();
    writeAbort.current = ac;
    busyRef.current = true; setBusy(true); setNotice(null); setError(null);
    let sent = false;
    try {
      const token = await tokenRef.current();
      if (!current()) return;
      if (!token) { setData(null); setPhase("denied"); return; }
      sent = true;
      const out = await fn(token, ac.signal);
      if (!current()) return;
      if (!validate(out)) { setData(null); setPhase("mismatch"); return; }
      onOk(); setNotice(okMsg);
      busyRef.current = false; setBusy(false);
      await load(true);
    } catch (err) {
      if (!current()) return;
      const s = statusOf(err);
      if (isAbort(err) && sent) setError("The request was aborted and its outcome is unknown. Refresh to see the authoritative state.");
      else if (s === 401 || s === 403) { setData(null); setPhase("denied"); }
      else if (s === 404) setError("Possession state is unavailable for this request.");
      else if (s === 409) { setError("Conflict: the challenge expired, the request was withdrawn, or the scope no longer matches. Refreshed from the server; review the current state."); void load(true); }
      else if (s === 429) setError("Quota reached: too many challenge attempts. Wait before retrying.");
      else if (s === 503) setError("Service unavailable. The write may or may not have been recorded; refresh to see the authoritative state.");
      else setError("The action could not be confirmed. It may still have been recorded; refresh to see the authoritative state.");
    } finally {
      if (current()) { busyRef.current = false; setBusy(false); }
    }
  }

  function issue() {
    if (!canIssue || !consent) return;
    void write((t, signal) => issueObserverPossessionChallenge(request.id, { expectedDigest: request.scopeDigest, localKeyUseAttestation: true },
      { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }), "Challenge issued. It is unsigned server metadata, not an activation credential.", () => setConsent(false));
  }
  function submit() {
    if (!canSubmit || !last) return;
    const p = parseProof(proofText, last.challenge.id, last.challengeSha256);
    if (!p.proof) { setError(p.error ?? "Invalid proof."); return; }
    const proof = p.proof;
    void write((t, signal) => submitObserverPossessionProof(request.id, proof, { headers: { Authorization: `Bearer ${t}` }, credentials: "include", signal }),
      "Proof submitted and reloaded. Key possession is not device authority.", () => setProofText(""));
  }
  async function copy() {
    if (!last) return;
    try { await navigator.clipboard.writeText(JSON.stringify(last.challenge, null, 2)); setNotice("Public challenge metadata copied to clipboard."); }
    catch { setError("Clipboard unavailable. Select the text above manually."); }
  }

  if (request.policyVersion !== "gp-observer-local-possession-v1") return null;
  const btn = "rounded-lg border border-border/40 px-3 py-1 font-bold disabled:opacity-50";
  const pending: Partial<Record<Phase, string>> = {
    denied: "Not authorised. No possession state is shown.",
    mismatch: "The server response does not match this request, scope, source or pin. Nothing is shown.",
    unavailable: "Possession storage is unavailable. This is not an empty history.",
    error: "Possession state could not be loaded.",
    missing: "Possession state is unavailable for this request.",
  };

  return (
    <div data-testid={`pos-panel-${request.id}`} className="mt-3 rounded-lg border border-border/30 bg-background/40 p-3 text-xs">
      <h4 className="font-bold">Local key possession (manual, existing key only)</h4>
      <p className="mt-1 text-muted-foreground">
        Scope digest <code data-testid="pos-scope-digest" className="break-all font-mono">{request.scopeDigest}</code>. Independently supplied expected DER SPKI SHA-256{" "}
        <code data-testid="pos-expected-spki" className="break-all font-mono">{request.expectedSpkiSha256}</code>. Compare against your own pin, not this page.
      </p>
      <p className="mt-1 text-muted-foreground">
        The policy permits only a manually run, purpose-separated possession test of an existing key. It grants no historical ownership, rotation, future telemetry signing authority, capture, source enrollment or Zo access. The challenge is unsigned server metadata, not an activation credential. Key possession is not proven physical Pi1 identity, installed or runtime qualification, full receipt verification, production activation or permission for Zo. Proofs come from operator-run local scripts, never this browser.
      </p>
      {!eligible ? <p data-testid="pos-ineligible" className="mt-2">Only the owner or designated reviewer may view possession state.</p> : (
        <div className="mt-2 flex flex-col gap-2" aria-live="polite">
          {phase === "loading" && <div data-testid="pos-loading" className="h-12 animate-pulse rounded bg-muted/20" />}
          {pending[phase] && <p role="alert" data-testid={`pos-${phase}`} className="font-semibold">{pending[phase]}</p>}
          {stale && <p role="status" data-testid="pos-stale" className="text-amber-300">Last refresh failed; state may be out of date.</p>}
          {paused && <p role="status" data-testid="pos-paused" className="text-amber-300">Automatic refresh has paused. Use Refresh.</p>}
          {notice && <p role="status" data-testid="pos-notice">{notice}</p>}
          {error && <p role="alert" data-testid="pos-error" className="text-red-400">{error}</p>}
          <button type="button" className={`${btn} self-start`} disabled={busy || phase === "loading"} onClick={() => void load(false)}>Refresh possession</button>

          {phase === "ready" && data && (
            <>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 font-mono [&_dd]:min-w-0 [&_dd]:break-all">
                <dt>State</dt><dd data-testid="pos-state">{data.state}</dd>
                <dt>Admission</dt><dd data-testid="pos-admission">{data.admission}</dd>
                <dt>Physical host witness</dt><dd data-testid="pos-witness">{data.physicalHostWitness}</dd>
                <dt>Receipt verification</dt><dd data-testid="pos-receipt">{data.underlyingReceiptVerification}</dd>
                <dt>Clock basis</dt><dd data-testid="pos-clock">{data.clockBasis}</dd>
                <dt>Attempts</dt><dd>{attempts.length} of 3</dd>
              </dl>
              {attempts.length === 0 && <p data-testid="pos-no-attempts" className="text-muted-foreground">No challenge has been issued.</p>}
              <ol className="flex flex-col gap-2">
                {attempts.map((a, i) => (
                  <li key={a.challenge.id} data-testid={`pos-attempt-${i}`} className="rounded border border-border/30 p-2 font-mono [&_dd]:break-all">
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
                      <dt>Challenge</dt><dd>{a.challenge.id}</dd>
                      <dt>Challenge SHA-256</dt><dd>{a.challengeSha256}</dd>
                      <dt>Issued</dt><dd>{a.challenge.issuedAt}</dd>
                      <dt>Challenge expiry</dt><dd>{a.challenge.expiresAt}</dd>
                      <dt>Historical key possession verified at</dt><dd data-testid={`pos-verified-${i}`}>{a.keyPossessionVerifiedAt ?? "not verified"}</dd>
                      <dt>Proof digest</dt><dd>{a.proofDigest ?? "none"}</dd>
                    </dl>
                  </li>
                ))}
              </ol>

              {last && (
                <div>
                  <p className="font-semibold">Current challenge (read-only public metadata)</p>
                  <textarea readOnly aria-label="Challenge JSON" data-testid="pos-challenge-json" rows={8} value={JSON.stringify(last.challenge, null, 2)} className="mt-1 w-full rounded bg-background p-2 font-mono" />
                  <button type="button" data-testid="pos-copy" className={`${btn} mt-1`} onClick={() => void copy()}>Copy public challenge JSON</button>
                </div>
              )}

              {isReviewer && !isOwner && <p data-testid="pos-reviewer-note" className="text-muted-foreground">Reviewer view is read-only. Only the owner can issue challenges or submit proofs.</p>}
              {isOwner && !approved && <p data-testid="pos-not-approved" className="text-muted-foreground">Challenges are available only after both owner attestation and reviewer approval (status APPROVED_PENDING_QUALIFICATION). Current status: {request.status}.</p>}
              {isOwner && (
                <div className="flex flex-col gap-2">
                  <label className="flex items-start gap-2">
                    <input type="checkbox" aria-label="Authorize local key use" disabled={!canIssue} checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
                    <span>I authorize this one manual local use of the existing key for a possession test. This is not rotation, automation or telemetry signing authority.</span>
                  </label>
                  <button type="button" data-testid="pos-issue" className={`${btn} self-start`} disabled={busy || !canIssue || !consent} onClick={issue}>Issue possession challenge</button>
                  <label className="flex flex-col gap-1 font-semibold">
                    Proof JSON (public fields only, 4096 bytes max)
                    <textarea aria-label="Proof JSON" data-testid="pos-proof" disabled={!canSubmit} rows={5} value={proofText} spellCheck={false} autoComplete="off"
                      onChange={(e) => setProofText(e.target.value)} className="rounded bg-background p-2 font-mono font-normal" />
                  </label>
                  <button type="button" data-testid="pos-submit" className={`${btn} self-start`} disabled={busy || !canSubmit || proofText.trim() === ""} onClick={submit}>Submit proof</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default ObserverPossessionPanel;
