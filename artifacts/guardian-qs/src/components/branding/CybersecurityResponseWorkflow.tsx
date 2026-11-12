import { useEffect, useRef, useState } from "react";
import type { CybersecurityResponseRecord, CybersecurityResponseTransition } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";

const ACTIONS = ["access_revoked", "credential_rotated", "boundary_rule_updated", "workload_isolated", "recovery_validated"] as const;
const words = (value: string) => value.replaceAll("_", " ");
const inputClass = "w-full rounded border border-slate-600 bg-slate-900 p-2 text-xs text-white";
const buttonClass = "rounded border border-cyan-400/40 px-3 py-2 text-xs text-cyan-100 disabled:opacity-40";
const utc = (value: string) => value ? new Date(value).toISOString() : undefined;

/** Private actor-scoped workflow. Nothing is executed by these human attestations. */
export function CybersecurityResponseWorkflow({ observationId }: { observationId?: string }) {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [records, setRecords] = useState<CybersecurityResponseRecord[]>([]);
  const [recordScope, setRecordScope] = useState("");
  const sessionScope = auth.isSignedIn ? auth.userEmail : "";
  const currentScope = useRef(sessionScope);
  currentScope.current = sessionScope;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewerEmail, setReviewer] = useState("");
  const [action, setAction] = useState<(typeof ACTIONS)[number]>(ACTIONS[0]);
  const [consent, setConsent] = useState(false);
  async function request(path: string, body?: unknown) {
    const token = await auth.getApiToken?.();
    if (!token) throw new Error("A verified API session is required.");
    const response = await fetch(`${getApiBase()}/api/cybersecurity-responses${path}`, {
      method: body ? "POST" : "GET", cache: "no-store", credentials: "omit",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Response workflow unavailable.");
    return data;
  }
  useEffect(() => {
    let active = true;
    setRecords([]); setError(""); setReviewer(""); setConsent(false);
    if (!open || !auth.isSignedIn) return;
    const load = async () => {
      try { const data = await request(""); if (active) { setRecords(data); setRecordScope(sessionScope); setError(""); } }
      catch (e) { if (active) { setRecords([]); setError((e as Error).message); } }
    };
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => { active = false; clearInterval(timer); };
  }, [open, auth.isSignedIn, auth.userEmail]);
  async function mutate(path: string, body: unknown) {
    const scope = sessionScope;
    setBusy(true); setError("");
    try {
      await request(path, body);
      const next = await request("");
      if (currentScope.current !== scope) return;
      setRecords(next); setRecordScope(scope);
      setReviewer(""); setConsent(false);
    } catch (e) { if (currentScope.current === scope) setError((e as Error).message); }
    finally { setBusy(false); }
  }
  if (!auth.isSignedIn) return null;
  const scoped = recordScope === sessionScope ? records : [];
  const visible = observationId ? scoped.filter(r => r.observationId === observationId) : scoped;
  return <details className="mt-3 border-t border-slate-600 pt-3 text-slate-200" open={open}
    onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer text-xs text-cyan-200">Private response approval &amp; review</summary>
    <p className="my-2 text-xs">Platform administrators may propose responses to platform observations. Only the owner and nominated independent reviewer can see these records. This workflow records human evidence; it does not run commands or close incidents.</p>
    {error && <p role="alert" className="my-2 text-xs text-amber-200">{error}</p>}
    {observationId && !visible.length && <form className="space-y-2" onSubmit={e => {
      e.preventDefault();
      void mutate("", { observationId, reviewerEmail, action, publishApprovedMetadata: consent });
    }}>
      <label className="block text-xs">Proposed action<select className={inputClass} value={action}
        onChange={e => setAction(e.target.value as typeof action)}>{ACTIONS.map(a => <option key={a} value={a}>{words(a)}</option>)}</select></label>
      <label className="block text-xs">Independent reviewer email<input required type="email" className={inputClass}
        value={reviewerEmail} onChange={e => setReviewer(e.target.value)} /></label>
      <label className="block text-xs"><input required type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> Publish only approved action, timing and evidence-reference metadata after reviewer approval.</label>
      <button className={buttonClass} disabled={busy || !consent}>Propose response</button>
    </form>}
    {visible.map(r => <ResponseReview key={r.id} record={r} actor={auth.userEmail.toLowerCase()} busy={busy}
      transition={input => mutate(`/${r.id}/transition`, input)} />)}
    {!observationId && !visible.length && <p className="my-2 text-xs">No response records in your scope. Inspect an observation to propose a response.</p>}
  </details>;
}

function ResponseReview({ record: r, actor, busy, transition }: { record: CybersecurityResponseRecord; actor: string;
  busy: boolean; transition: (input: CybersecurityResponseTransition) => Promise<void> }) {
  const [actionAt, setActionAt] = useState("");
  const [evidenceId, setEvidenceId] = useState("");
  const [sha256, setSha256] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [mitigationAt, setMitigationAt] = useState("");
  const [attestation, setAttestation] = useState(false);
  useEffect(() => {
    // Action approval never carries consent forward to a later evidence review.
    setAttestation(false);
  }, [r.state, r.evidenceId, r.evidenceSha256]);
  const reviewer = actor === r.reviewerEmail;
  return <section className="my-3 space-y-2 rounded border border-slate-600 p-3 text-xs">
    <p className="font-semibold">{words(r.action)} · {words(r.state)}</p>
    <p className="break-all">Response {r.id}<br />Observation {r.observationId}</p>
    <p>Owner: {r.ownerEmail}<br />Reviewer: {r.reviewerEmail}</p>
    {r.actionAt && <p>Actual action: {r.actionAt}<br />Evidence: {r.evidenceId}<br />
      SHA-256: <span className="break-all">{r.evidenceSha256}</span><br />Valid until: {r.validUntil}</p>}
    {r.reviewedAt && <p>Reviewed: {r.reviewedAt}</p>}
    {r.mitigationAt && <p>Recorded mitigation: {r.mitigationAt}</p>}
    {reviewer && ["unverified", "evidence_pending_review"].includes(r.state) && <>
      <label className="block"><input type="checkbox" checked={attestation} onChange={e => setAttestation(e.target.checked)} /> I independently reviewed this exact action and, where present, the referenced evidence and its digest. I approve disclosure of these bounded metadata fields only.</label>
      {r.state === "unverified" ? <button disabled={busy || !attestation} className={buttonClass}
        onClick={() => void transition({ action: "approve_action", attestation })}>Approve action metadata</button> : <>
        <label className="block">Actual mitigation time<input type="datetime-local" step="0.001" className={inputClass} value={mitigationAt}
          onChange={e => setMitigationAt(e.target.value)} /></label>
        <button className={buttonClass} disabled={busy || !attestation || !mitigationAt}
          onClick={() => void transition({ action: "verify_mitigated", attestation, mitigationAt: utc(mitigationAt) })}>Verify mitigation evidence</button>
        <button className={buttonClass} disabled={busy || !attestation}
          onClick={() => void transition({ action: "verify_not_mitigated", attestation })}>Verify not mitigated</button>
      </>}
      <button className={buttonClass} disabled={busy || !attestation}
        onClick={() => void transition({ action: "reject", attestation })}>Reject evidence</button>
    </>}
    {!reviewer && r.state === "action_approved" && <form className="space-y-2" onSubmit={e => {
      e.preventDefault();
      void transition({ action: "record_evidence", actionAt: utc(actionAt), evidenceId,
        evidenceSha256: sha256, validUntil: utc(validUntil) });
    }}>
      <label className="block">Actual action time<input required type="datetime-local" step="0.001" className={inputClass} value={actionAt} onChange={e => setActionAt(e.target.value)} /></label>
      <label className="block">Evidence reference UUID<input required className={inputClass} value={evidenceId} onChange={e => setEvidenceId(e.target.value)} /></label>
      <label className="block">Evidence SHA-256<input required pattern="[a-f0-9]{64}" className={inputClass} value={sha256} onChange={e => setSha256(e.target.value)} /></label>
      <label className="block">Evidence valid until<input required type="datetime-local" step="0.001" className={inputClass} value={validUntil} onChange={e => setValidUntil(e.target.value)} /></label>
      <p>Use an existing evidence reference. Keep evidence bytes in their approved custody. Validity is limited to 24 hours from submission.</p>
      <button className={buttonClass} disabled={busy}>Record performed action &amp; evidence</button>
    </form>}
    {r.state !== "revoked" && <button className={buttonClass} disabled={busy}
      onClick={() => void transition({ action: "revoke" })}>Revoke response evidence</button>}
  </section>;
}
