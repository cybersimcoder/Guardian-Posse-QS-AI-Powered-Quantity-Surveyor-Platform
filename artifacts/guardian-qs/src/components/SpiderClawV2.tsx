import { useCallback, useEffect, useRef, useState } from "react";
import { apiHeaders, getApiBase, getStoredToken } from "@/lib/api";
import { ShieldCheck, RefreshCw, Square, FileCheck2 } from "lucide-react";
import { RelayRecoveryPanel } from "./RelayRecoveryPanel";
import { SpiderClawPiInventory } from "./SpiderClawPiInventory";

type Artifact = { id: string; path: string; digest: string };
type Manifest = { id: string; version: number; manifestDigest: string; artifacts: Artifact[]; approvedAt: string; expiresAt: string };
type Preview = Pick<Manifest, "id" | "manifestDigest" | "artifacts" | "expiresAt">;
type Finding = { artifactId: string; path: string; expectedDigest: string; actualDigest: string | null; status: string; sourceRef: string };
type Job = { id: string; baselineId: string; operation: string; status: string; reason: string; findings: Finding[]; updatedAt: string; receipt: Record<string, unknown>; receiptHistory?: Record<string, unknown>[]; handoff?: Record<string, unknown> };
type Snapshot = { artifacts: { id: string; label: string; path: string }[]; baselines: Manifest[]; jobs: Job[]; gaps: string[]; capabilities?: { relay?: string } };
const PATH = "/api/vgs/spiderclaw-v2";
const control = "rounded-lg border border-cyan-800 bg-cyan-950/40 px-3 py-2 text-sm text-cyan-100 transition-colors hover:bg-cyan-900/60 disabled:cursor-not-allowed disabled:opacity-40";

export function SpiderClawV2() {
  const [token, setToken] = useState(getStoredToken);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [baselineId, setBaselineId] = useState("");
  const [approved, setApproved] = useState(false);
  const [operation, setOperation] = useState("verify-baseline");
  const [handoffApproval, setHandoffApproval] = useState<string | null>(null);
  const [recipientKey, setRecipientKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRead, setLastRead] = useState<string | null>(null);
  const mounted = useRef(true);
  const generation = useRef(0);
  useEffect(() => {
    mounted.current = true;
    const check = () => setToken(getStoredToken());
    const timer = setInterval(check, 500);
    window.addEventListener("storage", check); window.addEventListener("focus", check);
    return () => { mounted.current = false; clearInterval(timer); window.removeEventListener("storage", check); window.removeEventListener("focus", check); };
  }, []);
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!token) return;
    const current = generation.current;
    const response = await fetch(`${getApiBase()}${PATH}`, { credentials: "include", headers: apiHeaders(), signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Integrity service unavailable.");
    if (!Array.isArray(data.artifacts) || !Array.isArray(data.baselines) || !Array.isArray(data.jobs) || !Array.isArray(data.gaps)) throw new Error("Invalid integrity service response; results withheld.");
    if (mounted.current && generation.current === current && getStoredToken() === token) { setSnapshot(data); setLastRead(new Date().toISOString()); setError(null); }
  }, [token]);
  useEffect(() => {
    generation.current++;
    setOperation("verify-baseline");
    setRecipientKey("");
    setSnapshot(null); setPreview(null); setSelected([]); setBaselineId(""); setApproved(false); setHandoffApproval(null); setError(null); setLastRead(null); setBusy(false);
    if (!token) return;
    const abort = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending) return; pending = true;
      try { await load(abort.signal); }
      catch (e) { if (!abort.signal.aborted && getStoredToken() === token) setError(e instanceof Error ? e.message : "Refresh failed."); }
      finally { pending = false; }
    };
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 4000);
    return () => { abort.abort(); clearInterval(timer); };
  }, [token, load]);
  const mutate = async (suffix: string, body: unknown, onSuccess?: (data: Record<string, unknown>) => void) => {
    const current = generation.current;
    setBusy(true); setError(null);
    try {
      const response = await fetch(`${getApiBase()}${PATH}${suffix}`, { method: "POST", credentials: "include", headers: apiHeaders(), body: JSON.stringify(body) });
      const data = await response.json();
      if (!mounted.current || generation.current !== current || getStoredToken() !== token) return;
      // Denials/unavailable operations are real persisted jobs, not transport
      // successes. Refresh them before displaying the explicit failure.
      if (data.job) await load();
      if (!mounted.current || generation.current !== current || getStoredToken() !== token) return;
      if (!response.ok) throw new Error(data.error ?? data.job?.reason ?? "Operation not authorized.");
      onSuccess?.(data);
      await load();
    } catch (e) { if (mounted.current && generation.current === current && getStoredToken() === token) setError(e instanceof Error ? e.message : "Operation failed."); }
    finally { if (mounted.current && generation.current === current) setBusy(false); }
  };
  const visible = getStoredToken() === token ? snapshot : null;
  return (
    <section aria-labelledby="spiderclaw-v2-title" data-testid="spiderclaw-v2" className="mx-auto my-6 max-w-5xl rounded-2xl border border-cyan-900 bg-slate-950 p-4 text-slate-100 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-cyan-400">SpiderClaw V2 · VCG Supercharge</p>
          <h2 id="spiderclaw-v2-title" className="mt-1 flex items-center gap-2 text-xl font-bold"><ShieldCheck className="h-5 w-5 text-emerald-400" /> Governed code integrity</h2>
        </div>
        <span data-testid="status-spiderclaw-capability" className="rounded-full border border-amber-800 px-3 py-1 text-xs text-amber-200">Native activation separate · relay reads {snapshot?.capabilities?.relay === "signed-manifest-read-supported" ? "supported" : "unavailable"}</span>
      </div>
      <p className="mt-3 text-sm text-slate-400">Preserves v1 Networking Agent, Mac Hub and Pi roles. Verify explicitly approved code without uploading source. This is not capital-growth or trading execution, certification, or prevention of copying by a privileged user.</p>
      {!token && <p className="mt-4 rounded-lg bg-amber-950/40 p-3 text-sm text-amber-200" data-testid="status-spiderclaw-signed-out">Sign in to inspect owner-scoped jobs. Administrator authorization is required for operations.</p>}
      <RelayRecoveryPanel token={token} />
      {token && <SpiderClawPiInventory key={token} token={token} />}
      <div role="status" aria-live="polite" className="mt-3 text-xs text-slate-400" data-testid="status-spiderclaw-freshness">{lastRead ? `Last refreshed ${lastRead} · polls every 4 seconds${error ? " · stale / refresh failed" : ""}` : token ? "Awaiting authenticated integrity service…" : "No owner data loaded."}</div>
      {error && <p role="alert" data-testid="error-spiderclaw" className="mt-3 break-words rounded-lg border border-red-900 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
      {token && <button data-testid="button-spiderclaw-refresh" className={`${control} mt-3`} disabled={busy} onClick={() => {
        const current = generation.current;
        void load().catch(e => {
          if (mounted.current && generation.current === current && getStoredToken() === token) setError(e.message);
        });
      }}><RefreshCw className="mr-2 inline h-4 w-4" />Refresh owner state</button>}
      {visible && <>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-cyan-200">1. Review an exact manifest</h3>
            <p className="mt-1 text-xs text-slate-400">Only server-allowlisted artifacts. Preview digests expire after 15 minutes; approved baselines expire after 24 hours.</p>
            <div className="my-3 space-y-2">
              {visible.artifacts.map(a => <label key={a.id} className="flex items-start gap-2 rounded-lg border border-slate-800 p-3 text-sm">
                <input type="checkbox" data-testid={`input-artifact-${a.id}`} className="mt-1 accent-cyan-400" checked={selected.includes(a.id)} disabled={busy} onChange={e => { setSelected(s => e.target.checked ? [...s, a.id] : s.filter(id => id !== a.id)); setPreview(null); }} />
                <span className="min-w-0">{a.label}<span className="mt-1 block break-all font-mono text-[11px] text-slate-500">{a.path}</span></span>
              </label>)}
            </div>
            <button className={control} data-testid="button-preview-manifest" disabled={busy || !selected.length} onClick={() => { void mutate("/baselines/preview", { artifactIds: selected }, d => setPreview(d.preview as Preview)); }}><FileCheck2 className="mr-2 inline h-4 w-4" />Preview selected artifacts</button>
            {preview && <div className="mt-3 space-y-2 rounded-lg border border-emerald-900 p-3 text-xs" data-testid="text-manifest-preview">
              <p className="font-semibold text-emerald-300">Review these exact SHA-256 digests</p>
              {preview.artifacts.map(a => <p key={a.id} className="break-all font-mono text-slate-400">{a.path}<br /><span className="text-emerald-200">{a.digest}</span></p>)}
              <p className="break-all">Manifest: {preview.manifestDigest}</p><p>Expires: {preview.expiresAt}</p>
              <button className={control} data-testid="button-approve-baseline" disabled={busy} onClick={() => { void mutate("/baselines", { previewId: preview.id, approved: true, policy: "integrity-readonly-v2" }, d => { setBaselineId((d.baseline as Manifest).id); setPreview(null); }); }}>Approve this exact versioned baseline</button>
            </div>}
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-cyan-200">2. Authorize a read-only job</h3>
            <label className="mt-3 block text-sm">Approved baseline
              <select data-testid="select-spiderclaw-baseline" value={baselineId} onChange={e => { setBaselineId(e.target.value); setApproved(false); }} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm">
                <option value="">Select an approved version</option>
                {visible.baselines.map(b => <option key={b.id} value={b.id}>Version {b.version} · {b.approvedAt}</option>)}
              </select>
            </label>
            {visible.baselines.filter(b => b.id === baselineId).map(b => <p key={b.id} className="mt-2 break-all font-mono text-[11px] text-slate-400" data-testid="text-approved-manifest">Manifest {b.manifestDigest}<br />Fresh until {b.expiresAt}</p>)}
            <label className="my-4 flex items-start gap-2 text-sm text-slate-300"><input data-testid="input-authorize-spiderclaw" type="checkbox" className="mt-1 accent-cyan-400" checked={approved} onChange={e => setApproved(e.target.checked)} />{operation === "relay-readonly" ? "I authorize baseline verification followed by one signed HTTPS manifest read from gpcybersecurity.com. No project data, source upload or device changes." : "I authorize one local read-only verification of the selected baseline under integrity-readonly-v2. No device changes or source transfer."}</label>
            <label className="mb-3 block text-sm text-slate-300">Authorized operation
              <select aria-label="Authorized operation" value={operation} onChange={e => { setOperation(e.target.value); setApproved(false); }} className="mt-1 block w-full rounded bg-slate-900 p-2">
                <option value="verify-baseline">Verify approved source baseline</option>
                <option value="relay-readonly" disabled={snapshot?.capabilities?.relay !== "signed-manifest-read-supported"}>Verify baseline, then read signed GP manifest</option>
              </select>
            </label>
            <button className={control} data-testid="button-start-spiderclaw" disabled={busy || !baselineId || !approved} onClick={() => { void mutate("/jobs", { baselineId, operation, requestId: crypto.randomUUID(), approved }, () => setApproved(false)); }}>{operation === "relay-readonly" ? "Run approved signed relay read" : "Start integrity verification"}</button>
            <p className="mt-4 rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-xs leading-relaxed text-amber-200" data-testid="status-relay-unavailable">Signed manifest reads send no source or project data. Receiver-side evidence writes require separate qualification. Native installation and release qualification require separate target-specific approval. No automatic rollout.</p>
          </div>
        </div>
        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="font-semibold text-cyan-200">Owner job ledger</h3>
          {!visible.jobs.length && <p className="mt-2 text-sm text-slate-400" data-testid="text-spiderclaw-empty">No jobs recorded. Select artifacts and approve a manifest first.</p>}
          <div className="mt-3 space-y-3">
            {[...visible.jobs].reverse().map(job => <article key={job.id} className="min-w-0 rounded-xl border border-slate-800 p-3 sm:p-4" data-testid={`card-spiderclaw-job-${job.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><span className={`rounded px-2 py-1 text-xs font-bold uppercase ${job.status === "completed" ? "bg-emerald-950 text-emerald-300" : job.status === "running" ? "bg-cyan-950 text-cyan-300" : "bg-amber-950 text-amber-200"}`} data-testid={`status-spiderclaw-${job.id}`}>{job.status}</span>
                {job.status === "running" && <button data-testid={`button-stop-${job.id}`} className={control} disabled={busy} onClick={() => { void mutate(`/jobs/${job.id}/stop`, {}); }}><Square className="mr-1 inline h-3 w-3" />Stop job</button>}</div>
              <p className="mt-2 text-sm">{job.reason}</p><p className="mt-1 break-all font-mono text-[11px] text-slate-500">{job.id} · {job.operation}<br />Observed: {job.updatedAt}</p>
              {job.findings.map(f => <div key={f.artifactId} className="mt-2 rounded border border-slate-800 p-2 font-mono text-[11px]" data-testid={`finding-${job.id}-${f.artifactId}`}><p className="text-cyan-200">{f.status} · {f.artifactId}</p><p className="break-all text-slate-400">Expected: {f.expectedDigest}<br />Observed: {f.actualDigest ?? "unavailable"}<br />Source: {f.sourceRef}</p></div>)}
              <details className="mt-3 text-xs text-slate-400"><summary className="cursor-pointer text-cyan-300" data-testid={`button-inspect-receipt-${job.id}`}>Inspect policy-bound custody receipt</summary><pre className="mt-2 whitespace-pre-wrap break-all rounded bg-slate-900 p-2" data-testid={`text-receipt-${job.id}`}>{JSON.stringify({ current: job.receipt, history: job.receiptHistory ?? [] }, null, 2)}</pre><p className="mt-1">Keyed local custody, not external witnessing. Public chain digests are not secret keys.</p></details>
              {job.findings.length > 0 && !job.handoff && ["completed", "denied"].includes(job.status) && <div className="mt-3">
                <label className="flex items-start gap-2 text-xs text-slate-300"><input data-testid={`input-jacob-approval-${job.id}`} type="checkbox" checked={handoffApproval === job.id} onChange={e => setHandoffApproval(e.target.checked ? job.id : null)} />Approve only these sanitized findings, exact digests, source references, scope and freshness for local Jacob (LSOA) preparation. No raw source or automatic delivery.</label>
                <button data-testid={`button-jacob-${job.id}`} className={`${control} mt-2`} disabled={busy || handoffApproval !== job.id} onClick={() => { void mutate(`/jobs/${job.id}/jacob`, { approved: true }, () => setHandoffApproval(null)); }}>Prepare approved Jacob handoff</button>
              </div>}
              {job.handoff && <details className="mt-3 text-xs text-amber-200" open><summary data-testid={`text-jacob-status-${job.id}`}>Jacob: {job.handoff.status === "recipient-acknowledged" ? "recipient acknowledged; local deterministic review returned" : "prepared locally, not delivered"} · advisory only</summary><pre className="mt-2 whitespace-pre-wrap break-all text-slate-400">{JSON.stringify(job.handoff, null, 2)}</pre>
                {!job.handoff.connection && <div className="mt-3 space-y-2">
                  <label>Jacob session public key (PEM). Compare the complete public key with the intended local LSOA session before approval.
                    <textarea value={recipientKey} onChange={e => setRecipientKey(e.target.value)} className="mt-2 w-full rounded bg-slate-900 p-2" aria-label="Jacob recipient public key" />
                  </label>
                  <button className={control} disabled={busy || !recipientKey.trim()} onClick={() => { void mutate(`/jobs/${job.id}/jacob/recipient`, { approved: true, publicKey: recipientKey.trim() }, () => setRecipientKey("")); }}>Approve this Jacob recipient for this handoff</button>
                  <p>Copy the handoff approvalId shown above into Jacob. This does not enroll a device or grant execution authority.</p>
                </div>}
                {!!job.handoff.connection && <button className={`${control} mt-2`} disabled={busy} onClick={() => { void mutate(`/jobs/${job.id}/jacob/revoke`, { approved: true }); }}>Revoke Jacob recipient approval</button>}
              </details>}
            </article>)}
          </div>
        </div>
        <aside className="mt-5 border-t border-slate-800 pt-4 text-xs text-slate-400"><h3 className="font-semibold text-amber-200">Evidence gaps & pending human actions</h3><ul className="mt-2 list-inside list-disc space-y-1">{visible.gaps.map(g => <li key={g}>{g}</li>)}</ul></aside>
      </>}
    </section>
  );
}
